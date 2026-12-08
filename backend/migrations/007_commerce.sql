CREATE TABLE product_stock (
    listing_id INTEGER PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
    available INTEGER NOT NULL CHECK (available BETWEEN 0 AND 1000000)
);
CREATE TABLE cart_items (
    buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
    PRIMARY KEY(buyer_id,listing_id)
);
CREATE TABLE saved_listings (
    buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    PRIMARY KEY(buyer_id,listing_id)
);
CREATE TABLE product_orders (
    id TEXT PRIMARY KEY,
    buyer_id INTEGER NOT NULL REFERENCES users(id),
    request_id TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('pending','sandbox_paid','cancelled','expired','refund_pending','sandbox_refunded')),
    subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
    tax INTEGER NOT NULL DEFAULT 0 CHECK (tax >= 0),
    fees INTEGER NOT NULL DEFAULT 0 CHECK (fees >= 0),
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency='INR'),
    mode TEXT NOT NULL CHECK (mode IN ('local_test','razorpay_test')),
    expires_at INTEGER NOT NULL,
    gateway_id TEXT UNIQUE,
    gateway_url TEXT,
    payment_id TEXT UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(buyer_id,request_id)
);
CREATE INDEX product_order_expiry ON product_orders(state, expires_at);
CREATE TABLE product_order_items (
    order_id TEXT NOT NULL REFERENCES product_orders(id),
    listing_id INTEGER NOT NULL,
    seller_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    unit_price INTEGER NOT NULL CHECK(unit_price>=0),
    quantity INTEGER NOT NULL CHECK(quantity>0),
    fulfillment TEXT NOT NULL DEFAULT 'pending' CHECK (fulfillment IN ('pending','completed')),
    PRIMARY KEY(order_id,listing_id)
);
CREATE INDEX product_seller_orders ON product_order_items(seller_id,order_id);
CREATE TABLE payment_events (
    event_id TEXT PRIMARY KEY,
    order_id TEXT REFERENCES product_orders(id),
    event_type TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE product_refunds (
    order_id TEXT PRIMARY KEY REFERENCES product_orders(id),
    amount INTEGER NOT NULL CHECK(amount>0),
    state TEXT NOT NULL CHECK(state IN ('requested','completed')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE product_feedback (
    order_id TEXT NOT NULL,
    listing_id INTEGER NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    PRIMARY KEY(order_id,listing_id),
    FOREIGN KEY(order_id,listing_id) REFERENCES product_order_items(order_id,listing_id)
);
