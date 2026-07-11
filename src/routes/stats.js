import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

router.get('/today', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const salesResult = await pool.query(`
      SELECT
        COALESCE(SUM(total), 0) as total_sales,
        COALESCE(SUM(tip), 0) as total_tips,
        COUNT(*) as total_payments
      FROM payments
      WHERE created_at >= $1 AND created_at < $2
    `, [today, tomorrow]);

    const ordersResult = await pool.query(`
      SELECT COUNT(*) as total_orders
      FROM orders
      WHERE updated_at >= $1 AND updated_at < $2
        AND status = 'paid'
    `, [today, tomorrow]);

    const timeResult = await pool.query(`
      SELECT AVG(EXTRACT(EPOCH FROM (updated_at - created_at))/60) as avg_time_minutes
      FROM orders
      WHERE updated_at >= $1 AND updated_at < $2
        AND status = 'paid'
        AND created_at IS NOT NULL
    `, [today, tomorrow]);

    const activeResult = await pool.query(`
      SELECT COUNT(*) as active_tables
      FROM tables
      WHERE status = 'occupied'
    `);

    const topProducts = await pool.query(`
      SELECT p.name, SUM(oi.quantity) as total_sold, SUM(oi.quantity * p.price) as total_revenue
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      JOIN orders o ON oi.order_id = o.id
      WHERE o.status = 'paid'
        AND o.updated_at >= $1 AND o.updated_at < $2
      GROUP BY p.id, p.name
      ORDER BY total_sold DESC
      LIMIT 5
    `, [today, tomorrow]);

    const hourlySales = await pool.query(`
      SELECT EXTRACT(HOUR FROM created_at) as hour,
             COALESCE(SUM(total), 0) as sales
      FROM payments
      WHERE created_at >= $1 AND created_at < $2
      GROUP BY EXTRACT(HOUR FROM created_at)
      ORDER BY hour
    `, [today, tomorrow]);

    const paymentMethods = await pool.query(`
      SELECT payment_method, COUNT(*) as count, SUM(total) as total
      FROM payments
      WHERE created_at >= $1 AND created_at < $2
      GROUP BY payment_method
    `, [today, tomorrow]);

    res.json({
      totalSales: parseFloat(salesResult.rows[0].total_sales),
      totalTips: parseFloat(salesResult.rows[0].total_tips),
      totalPayments: parseInt(salesResult.rows[0].total_payments),
      totalOrders: parseInt(ordersResult.rows[0].total_orders),
      avgTime: Math.round(parseFloat(timeResult.rows[0]?.avg_time_minutes) || 0),
      activeTables: parseInt(activeResult.rows[0].active_tables),
      topProducts: topProducts.rows,
      hourlySales: hourlySales.rows,
      paymentMethods: paymentMethods.rows
    });
  } catch (error) {
    console.error('Error en stats:', error);
    res.status(500).json({ error: error.message });
  }
});

router.get('/range', async (req, res) => {
  try {
    const { start, end } = req.query;

    const result = await pool.query(`
      SELECT DATE(p.created_at) as date,
             COALESCE(SUM(p.total), 0) as sales,
             COUNT(*) as payments,
             COUNT(DISTINCT p.order_id) as orders
      FROM payments p
      WHERE p.created_at BETWEEN $1 AND $2
      GROUP BY DATE(p.created_at)
      ORDER BY date
    `, [start, end]);

    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/by-cashier', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const result = await pool.query(`
      SELECT u.name as cashier_name,
             COUNT(*) as total_payments,
             SUM(p.total) as total_sales
      FROM payments p
      JOIN users u ON p.cashier_id = u.id
      WHERE p.created_at >= $1
      GROUP BY u.id, u.name
      ORDER BY total_sales DESC
    `, [today]);

    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;