-- Cafe Comandas - Usuarios de demo
-- Todas las contraseñas son: admin123
-- Ejecutar: psql -U postgres -d cafe_comandas -f seed-users.sql

INSERT INTO users (name, email, password, role) VALUES
('Juan Mesero', 'mesero@cafe.com', '$2b$10$NTILGtsYST4gADUqnRLwbuupb4ZF30Sn7rexa.aHjcZzTlMvSST0m', 'waiter'),
('Maria Cocina', 'cocina@cafe.com', '$2b$10$NTILGtsYST4gADUqnRLwbuupb4ZF30Sn7rexa.aHjcZzTlMvSST0m', 'kitchen'),
('Pedro Cajero', 'cajero@cafe.com', '$2b$10$NTILGtsYST4gADUqnRLwbuupb4ZF30Sn7rexa.aHjcZzTlMvSST0m', 'cashier')
ON CONFLICT (email) DO NOTHING;
