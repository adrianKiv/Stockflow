package models

import (
	// gorm "gorm.io/gorm"
	"time"
)

type StockMovements struct {
	// gorm.Model
	ID        uint      `gorm:"primaryKey;autoIncrement" json:"id"`

	ProductID uint      `gorm:"not null" json:"product_id"`
	Product   Products  `gorm:"foreignKey:ProductID;references:ID" json:"products"`
	
	Type      string    `gorm:"type:text;not null;check:type IN ('in', 'out')" json:"type"`
	Qty		  int       `gorm:"not null;check:qty > 0" json:"qty"`
	Note      string    `gorm:"type:text" json:"note"`
	CreatedAt time.Time `gorm:"type:timestamptz;not null;default:now()" json:"created_at"`
}