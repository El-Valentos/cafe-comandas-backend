import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT t.*,
             o.id as current_order_id,
             o.status as order_status,
             o.total,
             o.created_at as order_started
      FROM tables t
      LEFT JOIN orders o ON t.id = o.table_id
        AND o.status NOT IN ('paid', 'cancelled')
      ORDER BY t.number
    `);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/:id/occupy', async (req, res) => {
  try {
    const { id } = req.params;
    const { waiter_id } = req.body;

    await pool.query('UPDATE tables SET status = $1 WHERE id = $2', ['occupied', id]);

    const orderResult = await pool.query(
      'INSERT INTO orders (table_id, waiter_id, status) VALUES ($1, $2, $3) RETURNING *',
      [id, waiter_id, 'pending']
    );

    await pool.query('UPDATE tables SET current_order_id = $1 WHERE id = $2', [
      orderResult.rows[0].id,
      id,
    ]);

    res.json({ table: id, order: orderResult.rows[0] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
