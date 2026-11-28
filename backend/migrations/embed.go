// Package migrations embeds the SQL files that define the StockFlow schema and
// sample data. The same directory is mounted into docker-entrypoint-initdb.d by
// docker-compose.yml, so compose and the backend apply identical SQL.
package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
