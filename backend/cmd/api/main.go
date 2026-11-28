package main

import (
	"Stockflow/internal/handler"
	"Stockflow/internal/config"
	"Stockflow/internal/middleware"
	"log"
	"github.com/joho/godotenv"
	"github.com/gin-gonic/gin"
	"Stockflow/internal/database"
)

func main() {

	err := godotenv.Load()
	if err != nil {
		log.Fatal("Error loading .env file")
	}

	if err := seed.SeedProducts(config.DB); err != nil {
		log.Fatalf("failed to seed products: %v", err)
	}

	router := gin.Default()
	router.Use(middleware.CorsMiddleware())
	api := router.Group("/api")
	{
		products := api.Group("/products")
		{
			products.GET("", handler.GetProduct)
			products.POST("", handler.CreateProduct)
			products.PUT("/:id", handler.UpdateProduct)
			products.DELETE("/:id", handler.DeleteProduct)
			products.POST("/:id/stock", handler.AdjustProductStock)
			products.GET("/:id/movements", handler.GetProductMovements)
		}

		// orders := api.Group("/orders")
		// {

		// }



	}

	router.Run()
}