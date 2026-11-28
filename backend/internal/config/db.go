package config

import (
	"log"
	"os"

	"Stockflow/internal/models"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

var DB *gorm.DB

func ConnectDB() {
	dsn := os.Getenv("DATABASE_URI")
	if dsn == "" {
		dsn = "host=localhost user=postgres password=postgres dbname=stockflow port=5431 sslmode=disable TimeZone=Asia/Jakarta"
	}

	database, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		log.Fatal("Failed to connect to database:", err)
	}

	err = database.AutoMigrate(
		&models.SalesOrders{},
		&models.Products{},
		&models.SalesOrderItems{},
		&models.StockMovements{},
	)
	if err != nil {
		log.Fatal("Failed to migrate database:", err)
	}

	DB = database
	log.Println("Database connection established")
}