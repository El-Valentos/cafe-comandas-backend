-- Ejecutar esto en tu PostgreSQL primero
CREATE DATABASE cafe_comandas;

\c cafe_comandas;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'waiter',
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tables (
    id SERIAL PRIMARY KEY,
    number INT NOT NULL UNIQUE,
    capacity INT DEFAULT 2,
    status VARCHAR(20) DEFAULT 'free',
    current_order_id UUID,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    price DECIMAL(10,2) NOT NULL,
    category VARCHAR(50) NOT NULL,
    kitchen_station VARCHAR(50) DEFAULT 'bar',
    prep_time_minutes INT DEFAULT 5,
    is_available BOOLEAN DEFAULT true,
    image_url VARCHAR(255),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_id INT REFERENCES tables(id),
    waiter_id INT REFERENCES users(id),
    status VARCHAR(20) DEFAULT 'pending',
    total DECIMAL(10,2) DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
    id SERIAL PRIMARY KEY,
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    product_id INT REFERENCES products(id),
    quantity INT NOT NULL DEFAULT 1,
    modifications JSONB DEFAULT '[]',
    status VARCHAR(20) DEFAULT 'pending',
    kitchen_station VARCHAR(50),
    created_at TIMESTAMP DEFAULT NOW()
);

INSERT INTO tables (number, capacity) VALUES
(1, 2), (2, 2), (3, 4), (4, 4), (5, 6), (6, 2), (7, 4), (8, 2);

INSERT INTO products (name, description, price, category, kitchen_station, prep_time_minutes) VALUES
('Café Americano', 'Café negro tradicional', 45.00, 'bebidas', 'bar', 2),
('Cappuccino', 'Café con leche espumada', 55.00, 'bebidas', 'bar', 3),
('Latte', 'Café con mucha leche', 50.00, 'bebidas', 'bar', 3),
('Croissant', 'Pan francés hojaldrado', 35.00, 'pastelería', 'pastry', 1),
('Muffin de Arándanos', 'Muffin fresco', 40.00, 'pastelería', 'pastry', 1),
('Tostado de Jamón y Queso', 'Pan tostado con jamón y queso', 65.00, 'comidas', 'kitchen', 5),
('Ensalada César', 'Lechuga, pollo, crutones', 85.00, 'comidas', 'kitchen', 7),
('Sándwich de Pollo', 'Pollo a la plancha con vegetales', 75.00, 'comidas', 'kitchen', 6);

CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('cash', 'card', 'transfer')),
    subtotal DECIMAL(10,2) NOT NULL,
    tip DECIMAL(10,2) DEFAULT 0 CHECK (tip >= 0),
    discount DECIMAL(10,2) DEFAULT 0 CHECK (discount >= 0),
    total DECIMAL(10,2) NOT NULL,
    cashier_id INT REFERENCES users(id),
    created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at);

CREATE TABLE IF NOT EXISTS reservations (
    id SERIAL PRIMARY KEY,
    customer_name VARCHAR(100) NOT NULL,
    customer_phone VARCHAR(20),
    customer_email VARCHAR(100),
    table_id INT REFERENCES tables(id),
    party_size INT NOT NULL DEFAULT 2,
    reservation_date DATE NOT NULL,
    reservation_time TIME NOT NULL,
    status VARCHAR(20) DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'seated', 'cancelled', 'no_show')),
    notes TEXT,
    created_by INT REFERENCES users(id),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reservations_date ON reservations(reservation_date);
CREATE INDEX IF NOT EXISTS idx_reservations_status ON reservations(status);

INSERT INTO users (name, email, password, role) VALUES
('Admin', 'admin@cafe.com', '$2b$10$NTILGtsYST4gADUqnRLwbuupb4ZF30Sn7rexa.aHjcZzTlMvSST0m', 'admin'),
('Juan Mesero', 'mesero@cafe.com', '$2b$10$NTILGtsYST4gADUqnRLwbuupb4ZF30Sn7rexa.aHjcZzTlMvSST0m', 'waiter'),
('Maria Cocina', 'cocina@cafe.com', '$2b$10$NTILGtsYST4gADUqnRLwbuupb4ZF30Sn7rexa.aHjcZzTlMvSST0m', 'kitchen'),
('Pedro Cajero', 'cajero@cafe.com', '$2b$10$NTILGtsYST4gADUqnRLwbuupb4ZF30Sn7rexa.aHjcZzTlMvSST0m', 'cashier')
ON CONFLICT (email) DO NOTHING;
