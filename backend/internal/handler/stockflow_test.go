package handler_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"

	"Stockflow/internal/config"
	"Stockflow/internal/database"
	"Stockflow/internal/handler"
	"Stockflow/internal/models"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
)

// TestMain connects once and refuses to run against a database that is not a
// throwaway *_test database. Without this guard the TRUNCATE in
// setupTestRouter wipes the development database.
func TestMain(m *testing.M) {
	gin.SetMode(gin.TestMode)

	// `go test` runs with the package directory as working directory.
	for _, candidate := range []string{".env.test", "../../.env.test"} {
		if _, err := os.Stat(candidate); err == nil {
			_ = godotenv.Load(candidate)
			break
		}
	}

	config.ConnectDB()

	name, err := config.CurrentDatabaseName()
	if err != nil {
		log.Fatalf("cannot determine connected database: %v", err)
	}
	if !strings.HasSuffix(name, "_test") {
		log.Fatalf("refusing to run tests against database %q: its name must end with _test. "+
			"Point DATABASE_URI at a throwaway database (see backend/.env.test).", name)
	}
	log.Printf("test database: %q", name)

	if err := database.Migrate(config.DB); err != nil {
		log.Fatalf("failed to apply migrations: %v", err)
	}

	os.Exit(m.Run())
}

func setupTestRouter(t *testing.T) *gin.Engine {
	t.Helper()

	// Clear the tables before each test to ensure deterministic results.
	// Safe only because TestMain verified the database name ends with _test.
	config.DB.Exec("TRUNCATE TABLE sales_order_items, sales_orders, stock_movements, products RESTART IDENTITY CASCADE")

	r := gin.New()
	api := r.Group("/api")
	// Register route handlers 
		products := api.Group("/products")
		{
			products.GET("", handler.GetProduct)
			products.POST("", handler.CreateProduct)
			products.PUT("/:id", handler.UpdateProduct)
			products.DELETE("/:id", handler.DeleteProduct)
			products.POST("/:id/stock", handler.AdjustProductStock)
			products.GET("/:id/movements", handler.GetProductMovements)
		}

		orders := api.Group("/orders")
		{
			orders.POST("", handler.CreateOrder)
			orders.POST("/:id/cancel", handler.CancelOrder)
			orders.GET("/:id", handler.GetOrderByID)
		}
	_ = api
	_ = handler.CreateProduct

	return r
}

// (a) Rejected due to insufficient stock & NO data recorded
func TestCreateOrder_InsufficientStock_NothingWritten(t *testing.T) {
	r := setupTestRouter(t)

	prod := models.Products{
		Sku:      "SKU-TEST-01",
		Name:     "Test Keyboard",
		Price:    500000,
		Stock:    3,
		IsActive: true,
	}
	if err := config.DB.Create(&prod).Error; err != nil {
		t.Fatalf("failed seeding product: %v", err)
	}

	payload := map[string]any{
		"customer": "Budi",
		"items": []map[string]any{
			{"sku": "SKU-TEST-01", "qty": 5}, // over stock (3)
		},
	}
	body, _ := json.Marshal(payload)

	req := httptest.NewRequest(http.MethodPost, "/api/orders", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusConflict {
		t.Fatalf("expected status 409 Conflict, got %d (body: %s)", w.Code, w.Body.String())
	}

	// Fixed stock verification 3, orders = 0, stock_movements = 0
	var updated models.Products
	config.DB.First(&updated, prod.ID)
	if updated.Stock != 3 {
		t.Errorf("expected stock unchanged at 3, got %d", updated.Stock)
	}

	var orderCount, movementCount int64
	config.DB.Table("sales_orders").Count(&orderCount)
	config.DB.Table("stock_movements").Count(&movementCount)

	if orderCount != 0 || movementCount != 0 {
		t.Errorf("expected NOTHING written, got orders=%d movements=%d", orderCount, movementCount)
	}
}

// (b) Happy path for recording stock_movement + updating stock
func TestAdjustStock_HappyPath_WritesMovementAndUpdatesStock(t *testing.T) {
	r := setupTestRouter(t)

	prod := models.Products{
		Sku:      "SKU-TEST-02",
		Name:     "Test Mouse",
		Price:    250000,
		Stock:    10,
		IsActive: true,
	}
	config.DB.Create(&prod)

	payload := map[string]any{
		"type": "out",
		"qty":  4,
		"note": "Manual adjustment test",
	}
	body, _ := json.Marshal(payload)

	url := fmt.Sprintf("/api/products/%d/stock", prod.ID)
	req := httptest.NewRequest(http.MethodPost, url, bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK && w.Code != http.StatusCreated {
		t.Fatalf("expected 200/201, got %d (body: %s)", w.Code, w.Body.String())
	}

	var updated models.Products
	config.DB.First(&updated, prod.ID)
	if updated.Stock != 6 {
		t.Errorf("expected stock=6, got %d", updated.Stock)
	}

	var movementCount int64
	config.DB.Table("stock_movements").Where("product_id = ?", prod.ID).Count(&movementCount)
	if movementCount != 1 {
		t.Errorf("expected 1 stock movement written, got %d", movementCount)
	}
}

// Concurrency test to be run with `go test -race ./...`
func TestCreateOrder_Concurrency_NoOversell(t *testing.T) {
	r := setupTestRouter(t)

	prod := models.Products{
		Sku:      "SKU-RACE-01",
		Name:     "Limited GPU",
		Price:    10000000,
		Stock:    1,
		IsActive: true,
	}
	config.DB.Create(&prod)

	const workers = 5
	var wg sync.WaitGroup
	results := make(chan int, workers)

	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			payload := map[string]any{
				"customer": fmt.Sprintf("Buyer-%d", idx),
				"items": []map[string]any{
					{"sku": "SKU-RACE-01", "qty": 1},
				},
			}
			body, _ := json.Marshal(payload)
			req := httptest.NewRequest(http.MethodPost, "/api/orders", bytes.NewReader(body))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			results <- w.Code
		}(i)
	}

	wg.Wait()
	close(results)

	successCount := 0
	conflictCount := 0
	for code := range results {
		switch code {
		case http.StatusCreated, http.StatusOK:
			successCount++
		case http.StatusConflict:
			conflictCount++
		}
	}

	if successCount != 1 || conflictCount != workers-1 {
		t.Errorf("expected 1 success & %d conflicts, got success=%d conflict=%d", workers-1, successCount, conflictCount)
	}

	var updated models.Products
	config.DB.First(&updated, prod.ID)
	if updated.Stock < 0 || updated.Stock != 0 {
		t.Errorf("expected final stock=0 (no negative stock), got %d", updated.Stock)
	}
}