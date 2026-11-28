package models

import (
	// gorm "gorm.io/gorm"
	"time"
)

type SalesOrders struct {
	// gorm.Model
	ID       		uint `gorm:"primaryKey;autoIncrement" json:"id"`
	Customer 	 	string `gorm:"not null" json:"customer"`
	Status   		string `gorm:"type:text;not null;default 'created'; check:status IN ('created', 'cancelled')" json:"status"`
	Total    	 	int `gorm:"not null; " json:"total"`
	CreatedAt		time.Time `gorm:"type:timestamptz;not null;default:now()" json:"created_at"`
	CancelledAt 	*time.Time `gorm:"type:timestamptz" json:"cancelled_at"`
}