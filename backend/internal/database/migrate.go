package database

import (
	"fmt"
	"io/fs"
	"path/filepath"
	"sort"

	"Stockflow/migrations"

	"gorm.io/gorm"
)

// Migrate applies every embedded .sql file in name order. The files are
// idempotent, so running this on every boot is safe.
func Migrate(db *gorm.DB) error {
	entries, err := fs.ReadDir(migrations.FS, ".")
	if err != nil {
		return fmt.Errorf("read migrations: %w", err)
	}

	names := make([]string, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || filepath.Ext(entry.Name()) != ".sql" {
			continue
		}
		names = append(names, entry.Name())
	}
	sort.Strings(names)

	for _, name := range names {
		content, err := fs.ReadFile(migrations.FS, name)
		if err != nil {
			return fmt.Errorf("read %s: %w", name, err)
		}
		if err := db.Exec(string(content)).Error; err != nil {
			return fmt.Errorf("apply %s: %w", name, err)
		}
	}

	return nil
}
