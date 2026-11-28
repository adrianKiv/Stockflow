package handler

import (
	"fmt"
	"net/http"
	"sort"
	"strings"

	"Stockflow/internal/config"
	"Stockflow/internal/models"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm/clause"
)

type OrderItemInput struct {
	Sku string `json:"sku" binding:"required"`
	Qty int    `json:"qty" binding:"required,gt=0"`
}

type CreateOrderInput struct {
	Customer string           `json:"customer" binding:"required"`
	Items    []OrderItemInput `json:"items" binding:"required,min=1,dive"`
}

//
//  receive Request (order data from the client) -> validate Input (check customer, SKU, and duplicate) -> 
//  start Transaction (database transaction and sort items by SKU) -> check Product Stock (lock product rows, verify SKU, and check stock availability) ->
//  update Stock reduce stock and calculate the order total -> create Order (save sales order and generate order ID) ->
//  save Order Details (create sales order items and stock movements) -> commit Transaction (save return 201 Created)
//
//

func CreateOrder(c *gin.Context) {
	var input CreateOrderInput

	// bind and validate the request JSON
	errValidation := c.ShouldBindJSON(&input)
	if errValidation != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": errValidation.Error()})
		return
	}

	// check for empty customer name
	customer := strings.TrimSpace(input.Customer)
	if customer == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "customer cannot be blank"})
		return
	}

	// check for empty and duplicate SKUs
	seen := make(map[string]bool)
	for i := range input.Items {
		sku := strings.TrimSpace(input.Items[i].Sku)

		if sku == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "sku cannot be blank"})
			return
		}

		if seen[sku] {
			c.JSON(http.StatusBadRequest, gin.H{
				"error": fmt.Sprintf("duplicate sku: %s", sku),
			})
			return
		}

		seen[sku] = true
		input.Items[i].Sku = sku
	}

	// sort items by SKU to reduce the risk of deadlocks
	sort.Slice(input.Items, func(i, j int) bool {
		return input.Items[i].Sku < input.Items[j].Sku
	})

	// start a database transaction
	trans := config.DB.Begin()
	if trans.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to start transaction"})
		return
	}

	// roll back if the transaction is not committed
	defer trans.Rollback()

	var total int
	var products []models.Products
	var items []models.SalesOrderItems

	// lock products and check stock availability
	for _, item := range input.Items {
		var product models.Products

		err := trans.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("sku = ?", item.Sku).
			First(&product).Error

		// return an error if the product is not found
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{
				"error": fmt.Sprintf("unknown sku: %s", item.Sku),
			})
			return
		}

		// check if there is enough stock
		if product.Stock < item.Qty {
			c.JSON(http.StatusConflict, gin.H{
				"error": gin.H{
					"code":      "INSUFFICIENT_STOCK",
					"sku":       product.Sku,
					"available": product.Stock,
				},
			})
			return
		}

		// reduce stock and calculate the order total
		product.Stock -= item.Qty
		total += product.Price * item.Qty

		// store the updated product and order item
		products = append(products, product)
		items = append(items, models.SalesOrderItems{
			ProductSku: product.Sku,
			Qty:        item.Qty,
			UnitPrice:  product.Price,
		})
	}

	// save the updated product stock
	for i := range products {
		errupdate := trans.Save(&products[i]).Error
		if errupdate != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update stock"})
			return
		}
	}

	// create the sales order
	order := models.SalesOrders{
		Customer: customer,
		Status:   "created",
		Total:    total,
	}

	errcreate := trans.Create(&order).Error
	if errcreate != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create order"})
		return
	}

	// save order items and stock movements
	for i := range items {
		// link each item to the new order
		items[i].OrderID = order.ID

		errorder := trans.Create(&items[i]).Error
		if errorder != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create order items"})
			return
		}

		// record the stock movement as an outgoing item
		movement := models.StockMovements{
			ProductID: products[i].ID,
			Type:      "out",
			Qty:       items[i].Qty,
			Note:      fmt.Sprintf("order #%d", order.ID),
		}

		errstock := trans.Create(&movement).Error
		if errstock != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to record stock movement"})
			return
		}
	}

	// save all changes to the database
	errcommit := trans.Commit().Error
	if errcommit != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to commit order"})
		return
	}

	// return the created order
	c.JSON(http.StatusCreated, gin.H{
		"id":         order.ID,
		"customer":   order.Customer,
		"status":     order.Status,
		"total":      order.Total,
		"created_at": order.CreatedAt,
		"items":      items,
	})
}

func CancelOrder(c *gin.Context) {
	// get the order ID
	paramID := c.Param("id")

	// start a database transaction
	trans := config.DB.Begin()
	if trans.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to start transaction"})
		return
	}

	// roll back the transaction if a panic occurs
	defer func() {
		if r := recover(); r != nil {
			trans.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "transaction rolled back due to panic"})
		}
	}()

	// find and lock the order
	var order models.SalesOrders
	errorder := trans.Clauses(clause.Locking{Strength: "UPDATE"}).First(&order, paramID).Error
	if errorder != nil {
		trans.Rollback()
		c.JSON(http.StatusNotFound, gin.H{"error": "order not found"})
		return
	}

	// check if the order is already cancelled
	if order.Status == "cancelled" {
		trans.Rollback()
		c.JSON(http.StatusConflict, gin.H{"error": "order already cancelled"})
		return
	}

	// get all items from the order
	var items []models.SalesOrderItems
	erritems := trans.Where("order_id = ?", order.ID).Order("sku ASC").Find(&items).Error
	if erritems != nil {
		trans.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to retrieve order items"})
		return
	}

	// restore stock for each item
	for _, item := range items {
		var product models.Products

		// find and lock the product
		errreturn := trans.Clauses(clause.Locking{Strength: "UPDATE"}).Where("sku = ?", item.ProductSku).First(&product).Error
		if errreturn != nil {
			trans.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{
				"error": fmt.Sprintf("product not found for sku %s", item.ProductSku),
			})
			return
		}

		// add the item quantity back to stock
		product.Stock += item.Qty
		errrestore := trans.Save(&product).Error
		if errrestore != nil {
			trans.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{
				"error": "failed to restore product stock",
			})
			return
		}

		// record the stock movement
		movement := models.StockMovements{
			ProductID: product.ID,
			Type:      "in",
			Qty:       item.Qty,
			Note:      fmt.Sprintf("cancel order #%d", order.ID),
		}

		errcreate := trans.Create(&movement).Error
		if errcreate != nil {
			trans.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{
				"error": "failed to record stock movement",
			})
			return
		}
	}

	// update the order status
	order.Status = "cancelled"
	errstatus := trans.Save(&order).Error
	if errstatus != nil {
		trans.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to update order status",
		})
		return
	}

	// commit all changes
	errcommit := trans.Commit().Error
	if errcommit != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to commit cancellation transaction",
		})
		return
	}

	// return the cancelled order
	c.JSON(http.StatusOK, gin.H{
		"id":         order.ID,
		"customer":   order.Customer,
		"status":     order.Status,
		"total":      order.Total,
		"created_at": order.CreatedAt,
		"items":      items,
	})
}

func GetOrderByID(c *gin.Context) {
	// get the order ID
	id := c.Param("id")

	// find the order by ID
	var order models.SalesOrders
	errorder := config.DB.First(&order, id).Error
	if errorder != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "order not found",
		})
		return
	}

	// get the items for this order
	var items []models.SalesOrderItems
	erritems := config.DB.Where("order_id = ?", order.ID).Order("id ASC").Find(&items).Error
	if erritems != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "failed to fetch order items",
		})
		return
	}

	// return the order and its items
	c.JSON(http.StatusOK, gin.H{
		"id":         order.ID,
		"customer":   order.Customer,
		"status":     order.Status,
		"total":      order.Total,
		"created_at": order.CreatedAt,
		"items":      items,
	})
}