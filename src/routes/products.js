import express from 'express';
import pool from '../config/database.js';
import { QueueService } from '../services/queueService.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const cached = await QueueService.getCachedProducts();
    if (cached) return res.json(cached);

    const result = await pool.query(
      'SELECT id, name, description, price, category, kitchen_station, prep_time_minutes, is_available, image_url FROM products WHERE is_available = true ORDER BY category, name'
    );

    await QueueService.cacheProducts(result.rows);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { name, description, price, category, kitchen_station, prep_time_minutes, image_url } = req.body;

    if (!name || !price || !category) {
      return res.status(400).json({ error: 'Nombre, precio y categoría son requeridos' });
    }

    if (price <= 0) {
      return res.status(400).json({ error: 'El precio debe ser mayor a 0' });
    }

    const result = await pool.query(
      `INSERT INTO products (name, description, price, category, kitchen_station, prep_time_minutes, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [name, description, price, category, kitchen_station || 'bar', prep_time_minutes || 5, image_url || null]
    );

    await QueueService.cacheProducts(null);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, price, category, kitchen_station, prep_time_minutes, is_available, image_url } = req.body;

    const result = await pool.query(
      `UPDATE products
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           price = COALESCE($3, price),
           category = COALESCE($4, category),
           kitchen_station = COALESCE($5, kitchen_station),
           prep_time_minutes = COALESCE($6, prep_time_minutes),
           is_available = COALESCE($7, is_available),
           image_url = COALESCE($8, image_url),
           updated_at = NOW()
       WHERE id = $9 RETURNING *`,
      [name, description, price, category, kitchen_station, prep_time_minutes, is_available, image_url, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    await QueueService.cacheProducts(null);
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    await pool.query('UPDATE products SET is_available = false WHERE id = $1', [req.params.id]);
    await QueueService.cacheProducts(null);
    res.json({ message: 'Producto desactivado' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;