package config

import (
	"log"
	"os"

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

	DB = database
	log.Println("Database connection established")
}

// CurrentDatabaseName returns the name of the database the connection points at.
// The test harness uses it to refuse running against a non-test database.
func CurrentDatabaseName() (string, error) {
	var name string
	err := DB.Raw("SELECT current_database()").Scan(&name).Error
	return name, err
}