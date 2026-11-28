package models

import (
	// gorm "gorm.io/gorm"
	"time"
)

type Products struct {
	// gorm.Model
	ID        uint `gorm:"primaryKey;autoIncrement" json:"id"`
	Sku       string `gorm:"type:text;not null;unique" json:"sku"`
	Name      string `gorm:"type:text;not null" json:"name"`
	Price     int `gorm:"not null;check:price >= 0" json:"price"`
	Stock     int `gorm:"not null;default:0;check:stock >= 0" json:"stock"`
	IsActive  bool `gorm:"not null;default:true" json:"is_active"`
	CreatedAt time.Time `gorm:"type:timestamptz;not null;default:now()" json:"created_at"`
}