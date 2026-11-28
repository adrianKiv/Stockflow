package main

import (
	"Stockflow/internal/handler"
	"Stockflow/internal/config"
	"Stockflow/internal/middleware"
	"Stockflow/internal/database"
	"log"
	"github.com/joho/godotenv"
	"github.com/gin-gonic/gin"

)

func main() {

	// .env is optional: it is gitignored, and the app also runs with
	// DATABASE_URI coming straight from the environment (docker compose, CI).
	if err := godotenv.Load(); err != nil {
		log.Println("no .env file found, using environment variables")
	}

	config.ConnectDB()

	if err := database.Migrate(config.DB); err != nil {
		log.Fatalf("failed to apply migrations: %v", err)
	}

	router := gin.Default()
	router.Use(middleware.CorsMiddleware())
	api := router.Group("/api")
	{
		products := api.Group("/products")
		{
			products.GET("", handler.GetProduct)
			products.GET("/summary", handler.GetProductSummary)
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
	}

	router.Run()
}