package main

import (
	"Stockflow/internal/handler"
	"Stockflow/internal/config"
	"Stockflow/internal/middleware"
	"log"
	"github.com/joho/godotenv"
	"github.com/gin-gonic/gin"

)

func main() {

	err := godotenv.Load()
	if err != nil {
		log.Fatal("Error loading .env file")
	}

	config.ConnectDB()
	router := gin.Default()
	api := router.Group("/api")
	{
		products := api.Group("/products")
		{

		}

		orders := api.Group("/orders")
		{

		}



	}

	router.Run()
}