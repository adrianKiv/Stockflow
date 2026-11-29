# StockFlow — Inventory & Sales (mini ERP module)

[![Architecture diagram of adriankiv/stockflow](https://gitdiagram.com/adriankiv/stockflow/diagram.png)](https://gitdiagram.com/adriankiv/stockflow?utm_source=readme&utm_medium=picture)

[![Architecture diagram](https://gitdiagram.com/diagram-badge.svg)](https://gitdiagram.com/adriankiv/stockflow?utm_source=readme&utm_medium=badge)

A warehouse supervisor uses one small app to manage **products**, adjust **stock**, and record **sales orders** that consume stock. Full vertical slice: PostgreSQL → Go API → React UI, with the UI talking to the real API (no mocks anywhere).

**Stack:** Go 1.27 + Gin + GORM + PostgreSQL 16 · React 19 + TypeScript (strict) + Vite

---

## Requirements

| Tool | Version used |
|---|---|
| Go | 1.27.4 |
| Node.js | 22.15.0 (npm 10.9.2) |
| PostgreSQL | 16 (docker image) or any local 13+ |
| Docker | only for the one-command database |

---

## How to run

### 1. Database

**Option A — docker compose (recommended).** Brings up PostgreSQL with the schema and seed data already applied:

```bash
docker compose up -d
```

`backend/migrations/*.sql` is mounted into `/docker-entrypoint-initdb.d`, which PostgreSQL executes once, when the data directory is empty. Wait for the health check, then confirm:

```bash
docker compose ps          # db should be "healthy"
```

To start over from a clean database: `docker compose down -v && docker compose up -d`

**Option B — your own PostgreSQL.** Create an empty database; the backend applies the migrations itself on boot:

```bash
createdb stockflow
```

### 2. Backend

```bash
cd backend

# Option A (compose database on port 5432):
DATABASE_URI="host=localhost user=stockflow password=stockflow dbname=stockflow port=5432 sslmode=disable TimeZone=Asia/Jakarta" go run ./cmd/api

# Option B (local PostgreSQL on port 5431): just run it, the default DSN matches
go run ./cmd/api
```

`DATABASE_URI` is the only environment variable the backend reads. Copy `backend/.env.example` to `backend/.env` if you prefer a file; `.env` is gitignored and optional.

The service listens on **:8080** and logs `Database connection established`.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. The API base URL defaults to `http://localhost:8080`; override with `VITE_API_BASE_URL` if the backend runs elsewhere.

---

## Schema and seed

| File | Contents |
|---|---|
| `backend/migrations/001_schema.sql` | The four tables, exactly the DDL from the brief: `SERIAL` ids, `INTEGER` money, `CHECK` constraints, `status` defaulting to `'CREATED'` |
| `backend/migrations/002_seed.sql` | 20 realistic products, 2 sample orders (one `CREATED`, one `CANCELLED`), their items and a stock-movement ledger that reconciles with `products.stock` |

Both files are **idempotent**: the schema uses `CREATE TABLE IF NOT EXISTS`, and the seed is wrapped in a guard that does nothing once `products` has rows. That is why the same SQL can be applied by `docker-entrypoint-initdb.d` *and* by the backend on every boot (`go:embed` in `backend/migrations/embed.go`, executed by `internal/database/migrate.go`).

Seeded stock is consistent with the ledger — e.g. `SKU-001`: `in 24 - out 2 = 22`.

---

## API

All responses are JSON. Errors from the conflict paths use a structured envelope: `{"error": {"code": "...", ...}}`.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/products?search=&page=&limit=` | `{data, page, limit, total}`, search matches SKU or name (case-insensitive), each row carries `last_movement_at` |
| GET | `/api/products/summary` | `{total_products, active_products, total_stock_value, low_stock_count}` — aggregated over the whole table |
| POST | `/api/products` | `201`, validates SKU required+unique, name required, price integer ≥ 0 |
| PUT | `/api/products/{id}` | `404` when missing |
| DELETE | `/api/products/{id}` | `204`; `409 PRODUCT_HAS_HISTORY` when the product has movements |
| POST | `/api/products/{id}/stock` | `{"type":"in"\|"out","qty":n,"note":"..."}`; `409 INSUFFICIENT_STOCK` with `available`; movement written in the same transaction |
| GET | `/api/products/{id}/movements` | History, newest first: `{"data": [...]}` |
| POST | `/api/orders` | `201` with server-computed `unit_price` per item and `total` |
| POST | `/api/orders/{id}/cancel` | Restores stock; `409` when already cancelled |
| GET | `/api/orders/{id}` | Order + items + status + total |

### curl examples

List products (search + pagination), with `last_movement_at` derived from the movements table:

```bash
curl -s 'http://localhost:8080/api/products?search=mouse&limit=2'
```
```json
{"data":[{"id":2,"sku":"SKU-002","name":"Ergonomic Wireless Mouse","price":420000,"stock":8,"is_active":true,"created_at":"2026-11-15T20:53:52+07:00","last_movement_at":"2026-11-28T20:54:18+07:00"}],"limit":2,"page":1,"total":1}
```

Summary cards, one aggregate query over the whole table:

```bash
curl -s http://localhost:8080/api/products/summary
```
```json
{"total_products":20,"active_products":17,"total_stock_value":166915000,"low_stock_count":9}
```

Overdraw a stock adjustment — the 409 carries the available quantity:

```bash
curl -s -X POST http://localhost:8080/api/products/2/stock \
  -H 'Content-Type: application/json' \
  -d '{"type":"out","qty":9999,"note":"test"}'
```
```json
{"error":{"available":8,"code":"INSUFFICIENT_STOCK"}}
```

Create an order (prices come from the database, never from the client):

```bash
curl -s -X POST http://localhost:8080/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"customer":"Budi Santoso","items":[{"sku":"SKU-002","qty":2}]}'
```
```json
{"id":3,"customer":"Budi Santoso","status":"CREATED","total":840000,"created_at":"...","items":[{"sku":"SKU-002","qty":2,"unit_price":420000}]}
```

Cancel it — stock is restored and the ledger gets a matching `in` movement:

```bash
curl -s -X POST http://localhost:8080/api/orders/3/cancel
```
```json
{"id":3,"customer":"Budi Santoso","status":"CANCELLED","total":840000,"items":[...]}
```

Cancel it again → `409 {"error":"order already cancelled"}`.

Delete a product that has history:

```bash
curl -s -X DELETE http://localhost:8080/api/products/1
```
```json
{"error":{"code":"PRODUCT_HAS_HISTORY"}}
```

---

## Tests

```bash
cd backend && go test -race ./...
cd frontend && npx vitest run
```

Backend tests (httptest against a real PostgreSQL):

- `TestCreateOrder_InsufficientStock_NothingWritten` — `409` and **nothing** written: stock unchanged, no order, no movement.
- `TestAdjustStock_HappyPath_WritesMovementAndUpdatesStock` — stock decremented and exactly one movement row inserted.
- `TestCreateOrder_Concurrency_NoOversell` — 5 goroutines ordering the last unit; exactly one succeeds, stock ends at 0, run under `-race`.

They need a throwaway database. `TestMain` loads `backend/.env.test` (copy from the values below) and **refuses to run** unless the connected database name ends with `_test`, so a plain `go test` can never truncate your development database:

```
DATABASE_URI=host=localhost user=postgres password=postgres dbname=stockflow_test port=5431 sslmode=disable TimeZone=Asia/Jakarta
```

Frontend tests (`src/utils.test.ts`, Vitest + jsdom, 11 assertions): `formatRupiah`, `formatTimeAgo`, `useDebounce`, `validateStockQty`, `validateOrderDraft` — the pure validation logic behind the modals.

---

## Design decisions

**`last_movement_at` is derived, not stored.** `GET /api/products` selects it with a correlated subquery (`SELECT MAX(sm.created_at) FROM stock_movements WHERE product_id = products.id`). No denormalized column, no trigger, so it can never drift from the ledger. The trade-off is one subquery per returned row — irrelevant at this size, and the fix at scale is an index on `stock_movements(product_id, created_at)`.

**Concurrency is handled with row locks inside one transaction.** `POST /api/orders` opens a transaction, sorts items by SKU (consistent lock order, so two orders touching the same pair of SKUs cannot deadlock), then `SELECT ... FOR UPDATE` on each product before updating. Stock is read *under* the lock, never before it, so two concurrent orders for the last unit cannot both pass the check. Every write for the order — stock updates, the order row, its items, the movements — commits together or not at all; a single failure returns 409 and rolls the whole thing back. The same pattern is used for `POST /api/products/{id}/stock` and `POST /api/orders/{id}/cancel`.

**Money is integer IDR.** `price`, `unit_price` and `total` are `INTEGER`; there is no float anywhere in the money path. The UI formats with `toLocaleString('id-ID')`.

**Order status is `CREATED` / `CANCELLED`,** enforced by a `CHECK` constraint in the schema, not only in Go.

**Migrations are plain SQL, applied twice on purpose.** Compose applies them through `docker-entrypoint-initdb.d`; the backend applies the same embedded files on boot. Keeping one source of truth means a fresh database and a long-lived one converge to the same schema.

**CORS instead of a Vite proxy.** The frontend calls `http://localhost:8080` directly and the API answers `OPTIONS` preflights; one less piece of config to explain. The trade-off: the browser needs the backend running, and the base URL must be configurable — hence `VITE_API_BASE_URL`.

**One API client module.** `src/api/client.ts` owns every `fetch`, builds every URL, and parses the error envelope into a typed `ApiClientError` carrying `status`, `code`, `sku` and `available`. Components never build URLs; the 409 from PostgreSQL surfaces in the adjust-stock modal and as a highlighted row in the order form because the error object keeps those fields.

**Summary cards come from the server.** `GET /api/products/summary` runs one aggregate query (`COUNT(*) FILTER (WHERE ...)`, `SUM(price * stock)`) over the entire table, so the numbers stay correct on page 2 and while a filter is active. The client refetches them together with the product list after every mutation.

---

## What I would improve next

- **Unify the error envelope.** `409` returns `{"error":{"code",...}}` but `400` returns a plain string, so the client has two shapes to parse. Every error should carry `code` + `message` + optional `details`.
- **`PUT /api/products/{id}` should not accept `stock`.** Today it can change stock without writing a movement, which bypasses the ledger. Stock changes belong to `POST /api/products/{id}/stock` only.
- **Implement `Idempotency-Key` on `POST /api/orders`.** The client already sends the header; the server ignores it, so a retried request creates a second order. Needs a key table plus `INSERT ... ON CONFLICT` inside the same transaction.
- **Push the All / Active / Inactive / Low stock filter to the server.** It is currently applied client-side to the loaded page, so with pagination a low-stock product on page 2 stays hidden.
- **An order list endpoint** (`GET /api/orders?limit=`) so the detail screen can be reached without typing an order id.
- **Trim the order-item payload.** The item rows serialize their GORM associations (`sales_orders`, `products`) as zero-valued objects; `json:"-"` on those fields would remove the noise.
- **Index the foreign keys** (`stock_movements.product_id`, `sales_order_items.order_id`) and add `GET /api/reports/daily-sales?date=`.
- **Run everything in compose** (backend + frontend too) and add skeleton loading rows.
- **Make `backend/.env` meaningful.** It ships `DB_HOST`/`DB_PORT`/… keys that the code never reads; either build the DSN from them or delete them and keep only `DATABASE_URI`.

---

## Project layout

```
stockflow/
├── backend/
│   ├── cmd/api/main.go            # router + boot (connect → migrate → serve)
│   ├── internal/
│   │   ├── config/db.go           # connection, database-name helper
│   │   ├── database/migrate.go    # runs the embedded SQL files
│   │   ├── handler/               # products, orders, summary + tests
│   │   ├── middleware/cors.go
│   │   └── models/                # GORM models
│   ├── migrations/                # 001_schema.sql, 002_seed.sql, embed.go
│   ├── .env.example
│   └── .gitignore
├── frontend/
│   └── src/
│       ├── api/                   # client.ts (all fetch), types.ts (shared types)
│       ├── components/            # table, adjust-stock modal, order panel, summary cards
│       ├── utils.ts               # formatting, debounce, validation (+ utils.test.ts)
│       └── App.tsx
├── docker-compose.yml             # PostgreSQL with migrations + seed applied
└── README.md
```

---

## Hours spent

**Hours spent:** [10+] hours
