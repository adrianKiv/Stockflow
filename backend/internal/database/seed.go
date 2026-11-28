package database

import (
	"fmt"
	"time"

	"Stockflow/internal/models"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func SeedProducts(db *gorm.DB) error {
	now := time.Now()

	products := []models.Products{
		{Sku: "Sku-001", Name: "Mechanical Keyboard 75% Wireless", Price: 850000, Stock: 24, IsActive: true, CreatedAt: now.AddDate(0, 0, -14)},
		{Sku: "Sku-002", Name: "Ergonomic Wireless Mouse", Price: 420000, Stock: 8, IsActive: true, CreatedAt: now.AddDate(0, 0, -13)},
		{Sku: "Sku-003", Name: "USB-C Hub 7-in-1 Aluminum", Price: 315000, Stock: 35, IsActive: true, CreatedAt: now.AddDate(0, 0, -12)},
		{Sku: "Sku-004", Name: "27-inch IPS Monitor 144Hz", Price: 3250000, Stock: 6, IsActive: true, CreatedAt: now.AddDate(0, 0, -11)},
		{Sku: "Sku-005", Name: "Desk Mat Extended Waterproof", Price: 125000, Stock: 50, IsActive: true, CreatedAt: now.AddDate(0, 0, -10)},
		{Sku: "Sku-006", Name: "Webcam Full HD 1080p Auto-Focus", Price: 540000, Stock: 10, IsActive: true, CreatedAt: now.AddDate(0, 0, -9)},
		{Sku: "Sku-007", Name: "Condenser USB Microphone", Price: 690000, Stock: 15, IsActive: true, CreatedAt: now.AddDate(0, 0, -8)},
		{Sku: "Sku-008", Name: "Aluminum Laptop Stand Riser", Price: 245000, Stock: 4, IsActive: true, CreatedAt: now.AddDate(0, 0, -7)},
		{Sku: "Sku-009", Name: "Cat6 Ethernet Patch Cable 5m", Price: 55000, Stock: 120, IsActive: true, CreatedAt: now.AddDate(0, 0, -7)},
		{Sku: "Sku-010", Name: "Smart Power Strip 4-Outlet Surge", Price: 195000, Stock: 19, IsActive: true, CreatedAt: now.AddDate(0, 0, -6)},
		{Sku: "Sku-011", Name: "Noise Cancelling Over-Ear Headset", Price: 1150000, Stock: 0, IsActive: false, CreatedAt: now.AddDate(0, 0, -20)},
		{Sku: "Sku-012", Name: "Portable SSD NVMe 1TB USB-C", Price: 1480000, Stock: 12, IsActive: true, CreatedAt: now.AddDate(0, 0, -5)},
		{Sku: "Sku-013", Name: "Magnetic Cable Organizer Set", Price: 65000, Stock: 75, IsActive: true, CreatedAt: now.AddDate(0, 0, -5)},
		{Sku: "Sku-014", Name: "LED Monitor Light Bar Asymmetric", Price: 475000, Stock: 9, IsActive: true, CreatedAt: now.AddDate(0, 0, -4)},
		{Sku: "Sku-015", Name: "Dual Monitor Arm Gas Spring", Price: 620000, Stock: 3, IsActive: false, CreatedAt: now.AddDate(0, 0, -18)},
		{Sku: "Sku-016", Name: "GaN Charger 65W 3-Port Fast Charge", Price: 360000, Stock: 28, IsActive: true, CreatedAt: now.AddDate(0, 0, -4)},
		{Sku: "Sku-017", Name: "Keycap Puller & Switch Opener Kit", Price: 85000, Stock: 40, IsActive: true, CreatedAt: now.AddDate(0, 0, -3)},
		{Sku: "Sku-018", Name: "Mini PC Ryzen 5 16GB 512GB", Price: 4850000, Stock: 5, IsActive: true, CreatedAt: now.AddDate(0, 0, -2)},
		{Sku: "Sku-019", Name: "Silicone Wrist Rest Keyboard Pad", Price: 95000, Stock: 10, IsActive: false, CreatedAt: now.AddDate(0, 0, -15)},
		{Sku: "Sku-020", Name: "UPS Uninterruptible Power Supply 1200VA", Price: 980000, Stock: 14, IsActive: true, CreatedAt: now.AddDate(0, 0, -1)},
	}

	result := db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "sku"}},
		DoNothing: true,
	}).Create(&products)

	if result.Error != nil {
		return fmt.Errorf("failed seeding products: %w", result.Error)
	}

	return nil
}
