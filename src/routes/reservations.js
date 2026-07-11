import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const { date, status, table_id } = req.query;
    let query = `
      SELECT r.*, t.number as table_number, t.capacity, u.name as created_by_name
      FROM reservations r
      LEFT JOIN tables t ON r.table_id = t.id
      LEFT JOIN users u ON r.created_by = u.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 1;

    if (date) {
      query += ` AND r.reservation_date = $${paramCount++}`;
      params.push(date);
    }
    if (status) {
      query += ` AND r.status = $${paramCount++}`;
      params.push(status);
    }
    if (table_id) {
      query += ` AND r.table_id = $${paramCount++}`;
      params.push(table_id);
    }

    query += ' ORDER BY r.reservation_date DESC, r.reservation_time ASC';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/availability', async (req, res) => {
  try {
    const { date, time, party_size } = req.query;

    if (!date || !time || !party_size) {
      return res.status(400).json({ error: 'Fecha, hora y cantidad de personas requeridas' });
    }

    const result = await pool.query(`
      SELECT t.*
      FROM tables t
      WHERE t.capacity >= $1
        AND t.id NOT IN (
          SELECT table_id FROM reservations
          WHERE reservation_date = $2
            AND reservation_time BETWEEN $3::time - interval '2 hours' AND $3::time + interval '2 hours'
            AND status NOT IN ('cancelled', 'no_show')
        )
      ORDER BY t.capacity, t.number
    `, [party_size, date, time]);

    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT r.*, t.number as table_number, t.capacity, u.name as created_by_name
      FROM reservations r
      LEFT JOIN tables t ON r.table_id = t.id
      LEFT JOIN users u ON r.created_by = u.id
      WHERE r.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Reserva no encontrada' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      customer_name, customer_phone, customer_email,
      table_id, party_size, reservation_date, reservation_time, notes
    } = req.body;

    if (!customer_name || !party_size || !reservation_date || !reservation_time) {
      return res.status(400).json({
        error: 'Nombre, cantidad de personas, fecha y hora son requeridos'
      });
    }

    if (party_size < 1 || party_size > 20) {
      return res.status(400).json({ error: 'La cantidad de personas debe ser entre 1 y 20' });
    }

    if (table_id) {
      const tableResult = await pool.query('SELECT * FROM tables WHERE id = $1', [table_id]);
      if (tableResult.rows.length === 0) {
        return res.status(404).json({ error: 'Mesa no encontrada' });
      }
      const table = tableResult.rows[0];
      if (table.capacity < party_size) {
        return res.status(400).json({
          error: `La mesa ${table.number} solo tiene capacidad para ${table.capacity} personas`
        });
      }

      const existingRes = await pool.query(`
        SELECT * FROM reservations
        WHERE table_id = $1
          AND reservation_date = $2
          AND reservation_time BETWEEN $3::time - interval '2 hours' AND $3::time + interval '2 hours'
          AND status NOT IN ('cancelled', 'no_show')
      `, [table_id, reservation_date, reservation_time]);

      if (existingRes.rows.length > 0) {
        return res.status(400).json({
          error: 'Ya existe una reserva para esa mesa en ese horario'
        });
      }
    }

    const result = await pool.query(`
      INSERT INTO reservations (customer_name, customer_phone, customer_email, table_id, party_size, reservation_date, reservation_time, notes, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [
      customer_name, customer_phone || null, customer_email || null,
      table_id || null, party_size, reservation_date, reservation_time,
      notes || null, req.user.id
    ]);

    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const allowedFields = [
      'customer_name', 'customer_phone', 'customer_email',
      'table_id', 'party_size', 'reservation_date',
      'reservation_time', 'status', 'notes'
    ];

    const setClauses = [];
    const values = [];
    let paramCount = 1;

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key) && value !== undefined) {
        setClauses.push(`${key} = $${paramCount++}`);
        values.push(value);
      }
    }

    if (setClauses.length === 0) {
      return res.status(400).json({ error: 'No hay campos válidos para actualizar' });
    }

    values.push(id);
    const result = await pool.query(
      `UPDATE reservations SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${paramCount} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Reserva no encontrada' });
    }

    if (updates.status === 'seated' && result.rows[0].table_id) {
      await pool.query(
        'UPDATE tables SET status = $1 WHERE id = $2',
        ['occupied', result.rows[0].table_id]
      );
    }

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query(
      "UPDATE reservations SET status = 'cancelled', updated_at = NOW() WHERE id = $1",
      [id]
    );
    res.json({ message: 'Reserva cancelada' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;