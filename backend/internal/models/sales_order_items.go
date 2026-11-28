package models

import (
	// gorm "gorm.io/gorm"
)

type SalesOrderItems struct {
	// gorm.Model
	ID			 uint `gorm:"primaryKey;autoIncrement" json:"id"`

	OrderID      uint `gorm:"not null" json:"order_id"`
	SalesOrder   SalesOrders `gorm:"foreignKey:OrderID;references:ID" json:"sales_orders"`

	ProductSku 	 string `gorm:"column:sku;type:text;not null" json:"sku"`
	Product   	 Products `gorm:"foreignKey:ProductSku;references:Sku" json:"products"`
	
	Qty          int  `gorm:"not null;check:qty > 0" json:"qty"`
	UnitPrice    int  `gorm:"not null;" json:"unit_price"`

}