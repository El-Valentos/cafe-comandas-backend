import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import 'dotenv/config';
import cors from 'cors';
import pool from './config/database.js';
import setupOrderSocket from './sockets/orderSocket.js';
import { authenticate, authorize } from './middleware/auth.js';

import authRoutes from './routes/auth.js';
import tableRoutes from './routes/tables.js';
import orderRoutes from './routes/orders.js';
import productRoutes from './routes/products.js';
import userRoutes from './routes/users.js';
import statsRoutes from './routes/stats.js';
import reservationRoutes from './routes/reservations.js';
import printRoutes from './routes/print.js';
import uploadRoutes from './routes/upload.js';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  },
});

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

app.use('/api/auth', authRoutes);

app.use('/api/tables', authenticate, tableRoutes);
app.use('/api/orders', authenticate, orderRoutes);
app.use('/api/products', authenticate, productRoutes);
app.use('/api/users', authenticate, authorize('admin'), userRoutes);
app.use('/api/stats', authenticate, authorize('admin', 'cashier'), statsRoutes);
app.use('/api/reservations', authenticate, reservationRoutes);
app.use('/api/print', authenticate, printRoutes);
app.use('/api/upload', uploadRoutes);

setupOrderSocket(io);

app.set('io', io);

app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
  console.log('WebSockets activos');
});
