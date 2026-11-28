-- StockFlow sample data: 20 realistic products and 2 sample orders.
-- Idempotent: does nothing when products already exist, so it is safe both in
-- docker-entrypoint-initdb.d and on every backend boot.
--
-- Stock is consistent with the movement ledger:
--   SKU-001  in 24 - out 2                 = 22
--   SKU-005  in 50 - out 1                 = 49
--   SKU-012  in 12 - out 1 + in 1 (cancel) = 12

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM products) THEN
        RETURN;
    END IF;

    INSERT INTO products (id, sku, name, price, stock, is_active, created_at) VALUES
        (1,  'SKU-001', 'Mechanical Keyboard 75% Wireless',        850000,  22, TRUE,  now() - interval '14 days'),
        (2,  'SKU-002', 'Ergonomic Wireless Mouse',                420000,   8, TRUE,  now() - interval '13 days'),
        (3,  'SKU-003', 'USB-C Hub 7-in-1 Aluminum',               315000,  35, TRUE,  now() - interval '12 days'),
        (4,  'SKU-004', '27-inch IPS Monitor 144Hz',              3250000,   6, TRUE,  now() - interval '11 days'),
        (5,  'SKU-005', 'Desk Mat Extended Waterproof',            125000,  49, TRUE,  now() - interval '10 days'),
        (6,  'SKU-006', 'Webcam Full HD 1080p Auto-Focus',         540000,  10, TRUE,  now() - interval '9 days'),
        (7,  'SKU-007', 'Condenser USB Microphone',                690000,  15, TRUE,  now() - interval '8 days'),
        (8,  'SKU-008', 'Aluminum Laptop Stand Riser',             245000,   4, TRUE,  now() - interval '7 days'),
        (9,  'SKU-009', 'Cat6 Ethernet Patch Cable 5m',             55000, 120, TRUE,  now() - interval '7 days'),
        (10, 'SKU-010', 'Smart Power Strip 4-Outlet Surge',        195000,  19, TRUE,  now() - interval '6 days'),
        (11, 'SKU-011', 'Noise Cancelling Over-Ear Headset',      1150000,   0, FALSE, now() - interval '20 days'),
        (12, 'SKU-012', 'Portable SSD NVMe 1TB USB-C',            1480000,  12, TRUE,  now() - interval '5 days'),
        (13, 'SKU-013', 'Magnetic Cable Organizer Set',             65000,  75, TRUE,  now() - interval '5 days'),
        (14, 'SKU-014', 'LED Monitor Light Bar Asymmetric',        475000,   9, TRUE,  now() - interval '4 days'),
        (15, 'SKU-015', 'Dual Monitor Arm Gas Spring',             620000,   3, FALSE, now() - interval '18 days'),
        (16, 'SKU-016', 'GaN Charger 65W 3-Port Fast Charge',      360000,  28, TRUE,  now() - interval '4 days'),
        (17, 'SKU-017', 'Keycap Puller & Switch Opener Kit',        85000,  40, TRUE,  now() - interval '3 days'),
        (18, 'SKU-018', 'Mini PC Ryzen 5 16GB 512GB',             4850000,   5, TRUE,  now() - interval '2 days'),
        (19, 'SKU-019', 'Silicone Wrist Rest Keyboard Pad',         95000,  10, FALSE, now() - interval '15 days'),
        (20, 'SKU-020', 'UPS Uninterruptible Power Supply 1200VA',  980000,  14, TRUE,  now() - interval '1 days');

    INSERT INTO sales_orders (id, customer, status, total, created_at, cancelled_at) VALUES
        (1, 'Budi Santoso', 'CREATED',   1825000, now() - interval '2 days', NULL),
        (2, 'Siti Rahayu',  'CANCELLED', 1480000, now() - interval '1 day',
                                            now() - interval '1 day' + interval '1 hour');

    INSERT INTO sales_order_items (order_id, sku, qty, unit_price) VALUES
        (1, 'SKU-001', 2,  850000),
        (1, 'SKU-005', 1,  125000),
        (2, 'SKU-012', 1, 1480000);

    INSERT INTO stock_movements (product_id, type, qty, note, created_at) VALUES
        (1,  'in',  24, 'initial stock',   now() - interval '14 days'),
        (5,  'in',  50, 'initial stock',   now() - interval '10 days'),
        (12, 'in',  12, 'initial stock',   now() - interval '5 days'),
        (1,  'out',  2, 'order #1',        now() - interval '2 days'),
        (5,  'out',  1, 'order #1',        now() - interval '2 days'),
        (12, 'out',  1, 'order #2',        now() - interval '1 day'),
        (12, 'in',   1, 'cancel order #2', now() - interval '1 day' + interval '1 hour');

    PERFORM setval('products_id_seq',          (SELECT max(id) FROM products));
    PERFORM setval('sales_orders_id_seq',      (SELECT max(id) FROM sales_orders));
    PERFORM setval('sales_order_items_id_seq', (SELECT max(id) FROM sales_order_items));
    PERFORM setval('stock_movements_id_seq',   (SELECT max(id) FROM stock_movements));
END $$;
