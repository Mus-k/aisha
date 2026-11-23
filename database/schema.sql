-- Hostinger MySQL Schema for Aicha Shop (Turkey Product Orders)
-- Note: The Next.js app also creates/upgrades these tables automatically.

CREATE TABLE IF NOT EXISTS aicha_orders (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  customer_name VARCHAR(255) NOT NULL DEFAULT '',
  customer_phone VARCHAR(64) NOT NULL DEFAULT '',
  notes TEXT NOT NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS aicha_order_items (
  order_id VARCHAR(64) NOT NULL,
  product_id VARCHAR(255) NOT NULL,
  product_name VARCHAR(255) NOT NULL DEFAULT '',
  category VARCHAR(120) NOT NULL DEFAULT '',
  quantity INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id, product_id),
  CONSTRAINT fk_aicha_order
    FOREIGN KEY (order_id) REFERENCES aicha_orders(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
