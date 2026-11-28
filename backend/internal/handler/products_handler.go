package handler

import (
	"net/http"

	"Stockflow/internal/config"
	"Stockflow/internal/models"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm/clause"
	"strconv"
	"strings"
	"time"
)

type ProductResponse struct {
	ID             uint       `json:"id"`
	Sku            string     `json:"sku"`
	Name           string     `json:"name"`
	Price          int        `json:"price"`
	Stock          int        `json:"stock"`
	IsActive       bool       `json:"is_active"`
	CreatedAt      time.Time  `json:"created_at"`
	LastMovementAt *time.Time `json:"last_movement_at"`
}

type Productinput struct {
	Sku      string `json:"sku" binding:"required"`
	Name     string `json:"name" binding:"required"`
	Price    *int   `json:"price" binding:"required,gte=0"`
	Stock    *int   `json:"stock" binding:"required,gte=0"`
	IsActive *bool  `json:"is_active"`
}

type ProductUpdateInput struct {
	Sku      *string `json:"sku"`
	Name     *string `json:"name"`
	Price    *int    `json:"price" binding:"omitempty,gte=0"`
	Stock    *int    `json:"stock" binding:"omitempty,gte=0"`
	IsActive *bool   `json:"is_active"`
}

type ProductStockUpdateInput struct {
	Type string `json:"type" binding:"required,oneof=in out"`
	Qty  int    `json:"qty" binding:"required,gt=0"`
	Note string `json:"note"`
}

// lowStockThreshold matches the "Low stock (<= 10)" filter in the UI.
const lowStockThreshold = 10

// ProductSummary backs the summary cards. Every number is aggregated by the
// database over the whole table, never over a single page.
type ProductSummary struct {
	TotalProducts   int64 `json:"total_products"`
	ActiveProducts  int64 `json:"active_products"`
	TotalStockValue int64 `json:"total_stock_value"`
	LowStockCount   int64 `json:"low_stock_count"`
}

func GetProductSummary(c *gin.Context) {
	var summary ProductSummary

	err := config.DB.Model(&models.Products{}).
		Select(`
			COUNT(*) AS total_products,
			COUNT(*) FILTER (WHERE is_active) AS active_products,
			COALESCE(SUM(price * stock), 0) AS total_stock_value,
			COUNT(*) FILTER (WHERE stock <= ?) AS low_stock_count
		`, lowStockThreshold).
		Scan(&summary).Error
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to get product summary",
		})
		return
	}

	c.JSON(http.StatusOK, summary)
}

func GetProduct(c *gin.Context) {
	products := make([]ProductResponse, 0)

	// inisiasi
	query := config.DB.Model(&models.Products{})

	// filter by query
	search := c.Query("search")
	if search != "" {
		query = query.Where("name ILIKE ? OR sku ILIKE ?", "%"+search+"%", "%"+search+"%")
	}

	pagestr := c.DefaultQuery("page", "1")
	limitstr := c.DefaultQuery("limit", "10")

	page, errPage := strconv.Atoi(pagestr)
	if errPage != nil || page < 1 {
		page = 1
	}
	limit, errLimit := strconv.Atoi(limitstr)
	if errLimit != nil || limit < 1 {
		limit = 10
	}

	// pagination
	var totalRows int64
	query.Count(&totalRows)

	offset := (page - 1) * limit

	// data product + subquery last_movement_at
	if err := query.Select(`
		products.*,
		(
			SELECT MAX(sm.created_at)
			FROM stock_movements sm
			WHERE sm.product_id = products.id		
		) AS last_movement_at
	`).Order("products.id ASC").Limit(limit).Offset(offset).Scan(&products).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to get products",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  products,
		"page":  page,
		"limit": limit,
		"total": totalRows,
	})
}

func CreateProduct(c *gin.Context) {
	var input Productinput

	errValidation := c.ShouldBindJSON(&input)
	if errValidation != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "invalid input",
		})
		return
	}

	// check if sku and name are blank
	sku := strings.TrimSpace(input.Sku)
	name := strings.TrimSpace(input.Name)
	if sku == "" || name == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "sku and name cannot be blank",
		})
		return
	}

	// check if sku already exists
	var exist models.Products
	errsku := config.DB.Where("sku = ?", sku).First(&exist).Error
	if errsku == nil {
		c.JSON(http.StatusConflict, gin.H{
			"error": gin.H{
				"code":    "DUPLICATE_SKU",
				"message": "sku already exists",
			},
		})
		return
	}

	// cheack isActive, if nil set to true
	isActive := true
	if input.IsActive != nil {
		isActive = *input.IsActive
	}

	productdata := models.Products{
		Sku:      input.Sku,
		Name:     input.Name,
		Price:    *input.Price,
		Stock:    *input.Stock,
		IsActive: isActive,
	}

	errdata := config.DB.Create(&productdata).Error
	if errdata != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to create product",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"data": productdata,
	})
}

func UpdateProduct(c *gin.Context) {
	var product models.Products
	paramID := c.Param("id")

	// Check if the product exists
	var productdata = config.DB.First(&product, paramID).Error
	if productdata != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "product not found",
		})
		return
	}

	var input ProductUpdateInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}

	// Update only fields that are sent (not nil).
	if input.Sku != nil {
		sku := strings.TrimSpace(*input.Sku)
		if sku == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "sku cannot be blank"})
			return
		}
		// check if the new SKU already exists for another product
		var existing models.Products
		if err := config.DB.Where("sku = ? AND id != ?", sku, product.ID).First(&existing).Error; err == nil {
			c.JSON(http.StatusConflict, gin.H{
				"error": gin.H{"code": "DUPLICATE_SKU", "message": "sku already exists"},
			})
			return
		}
		product.Sku = sku
	}

	// check name if blank
	if input.Name != nil {
		name := strings.TrimSpace(*input.Name)
		if name == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "name cannot be blank"})
			return
		}
		product.Name = name
	}

	if input.Price != nil {
		product.Price = *input.Price
	}

	if input.Stock != nil {
		product.Stock = *input.Stock
	}

	if input.IsActive != nil {
		product.IsActive = *input.IsActive
	}

	// update to database
	errupdate := config.DB.Save(&product).Error
	if errupdate != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to update product",
		})
		return
	}

	c.JSON(http.StatusOK, product)
}

func DeleteProduct(c *gin.Context) {
	paramID := c.Param("id")

	// check if the product exists
	var product models.Products
	errnodata := config.DB.First(&product, paramID).Error
	if errnodata != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "product not found",
		})
		return
	}

	// 2. Check if the product has a history in stock_movements
	var movementCount int64
	errdel := config.DB.Model(&models.StockMovements{}).Where("product_id = ?", product.ID).Count(&movementCount).Error
	if errdel != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to check product history",
		})
		return
	}

	// If the product has a history, return 409 Conflict with error code : PRODUCT_HAS_HISTORY
	if movementCount > 0 {
		c.JSON(http.StatusConflict, gin.H{
			"error": gin.H{
				"code": "PRODUCT_HAS_HISTORY",
			},
		})
		return
	}

	// delete the product if it has no history
	deleteerr := config.DB.Delete(&product).Error
	if deleteerr != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to delete product",
		})
		return
	}

	// return 204
	c.Status(http.StatusNoContent)
}

func AdjustProductStock(c *gin.Context) {
	id := c.Param("id")

	// validate body JSON (type "in" "out", qty > 0)
	var input ProductStockUpdateInput
	valerr := c.ShouldBindJSON(&input)
	if valerr != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "invalid request payload: " + valerr.Error(),
		})
		return
	}

	var updatedProduct models.Products
	var movement models.StockMovements

	// database transaction
	trans := config.DB.Begin()
	if trans.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to start transaction",
		})
		return
	}
	defer func() {
		if r := recover(); r != nil {
			trans.Rollback()
		}
	}()

	// take & lock the product row for update to prevent race conditions
	errlock := trans.Clauses(clause.Locking{Strength: "UPDATE"}).First(&updatedProduct, id).Error
	if errlock != nil {
		trans.Rollback()
		c.JSON(http.StatusNotFound, gin.H{
			"error": "product not found",
		})
		return
	}

	// cheack if stock is enough for "out" type, if not return 409 with error code : INSUFFICIENT_STOCK
	if input.Type == "out" {
		if updatedProduct.Stock < input.Qty {
			trans.Rollback()
			c.JSON(http.StatusConflict, gin.H{
				"error": gin.H{
					"code":      "INSUFFICIENT_STOCK",
					"available": updatedProduct.Stock,
				},
			})
			return
		}
		updatedProduct.Stock -= input.Qty
	} else {
		updatedProduct.Stock += input.Qty
	}

	// update product stock in the database
	errupdate := trans.Save(&updatedProduct).Error
	if errupdate != nil {
		trans.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to update product stock",
		})
		return
	}

	// create stock movement record
	movement = models.StockMovements{
		ProductID: updatedProduct.ID,
		Type:      input.Type,
		Qty:       input.Qty,
		Note:      input.Note,
	}

	errstkm := trans.Create(&movement).Error
	if errstkm != nil {
		trans.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to record stock movement",
		})
		return
	}

	// Commit the transaction both tables (products and stock_movements)
	commiterr := trans.Commit().Error
	if commiterr != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to commit transaction",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"product":  updatedProduct,
		"movement": movement,
	})
}

func GetProductMovements(c *gin.Context) {
	paramID := c.Param("id")

	// check if the product exists
	var product models.Products
	errnodata := config.DB.First(&product, paramID).Error
	if errnodata != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "product not found",
		})
		return
	}

	// get all stock movements for the product, ordered by created_at ascending
	datamov := make([]models.StockMovements, 0)
	datamoverr := config.DB.Where("product_id = ?", product.ID).Order("created_at DESC").Find(&datamov).Error
	if datamoverr != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to get product movements",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data": datamov,
	})

}
