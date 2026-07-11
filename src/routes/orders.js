import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

router.get('/active', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT o.*,
             t.number as table_number,
             u.name as waiter_name,
             json_agg(
               json_build_object(
                 'id', oi.id,
                 'product_id', oi.product_id,
                 'product_name', p.name,
                 'quantity', oi.quantity,
                 'price', p.price,
                 'modifications', oi.modifications,
                 'status', oi.status,
                 'kitchen_station', oi.kitchen_station
               )
             ) as items
      FROM orders o
      JOIN tables t ON o.table_id = t.id
      JOIN users u ON o.waiter_id = u.id
      LEFT JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN products p ON oi.product_id = p.id
      WHERE o.status NOT IN ('paid', 'cancelled')
      GROUP BY o.id, t.number, u.name
      ORDER BY o.created_at DESC
    `);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/:id/items', async (req, res) => {
  try {
    const { id } = req.params;
    const { items } = req.body;

    const addedItems = [];

    for (const item of items) {
      const result = await pool.query(
        `INSERT INTO order_items (order_id, product_id, quantity, modifications, kitchen_station)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [id, item.product_id, item.quantity, JSON.stringify(item.modifications || []), item.kitchen_station]
      );
      addedItems.push(result.rows[0]);
    }

    await pool.query(
      `UPDATE orders
       SET total = (
         SELECT COALESCE(SUM(oi.quantity * p.price), 0)
         FROM order_items oi
         JOIN products p ON oi.product_id = p.id
         WHERE oi.order_id = $1
       )
       WHERE id = $1`,
      [id]
    );

    res.json({ items: addedItems });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.patch('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    await pool.query('UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2', [status, id]);

    res.json({ id, status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.patch('/items/:itemId/status', async (req, res) => {
  try {
    const { itemId } = req.params;
    const { status } = req.body;

    await pool.query('UPDATE order_items SET status = $1 WHERE id = $2', [status, itemId]);

    res.json({ itemId, status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id/bill', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(`
      SELECT o.*,
             t.number as table_number,
             json_agg(
               json_build_object(
                 'id', oi.id,
                 'product_name', p.name,
                 'quantity', oi.quantity,
                 'price', p.price,
                 'total', (oi.quantity * p.price),
                 'modifications', oi.modifications
               )
             ) as items
      FROM orders o
      JOIN tables t ON o.table_id = t.id
      LEFT JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN products p ON oi.product_id = p.id
      WHERE o.id = $1
      GROUP BY o.id, t.number
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }

    const order = result.rows[0];
    const subtotal = parseFloat(order.total);
    const suggestedTip = subtotal * 0.15;

    res.json({
      ...order,
      subtotal,
      suggestedTip: suggestedTip.toFixed(2),
      totalWithTip: (subtotal + suggestedTip).toFixed(2)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/:id/checkout', async (req, res) => {
  try {
    const { id } = req.params;
    const { payment_method, tip_amount = 0, discount = 0 } = req.body;

    if (req.user.role !== 'cashier' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Solo el cajero puede procesar pagos' });
    }

    const validMethods = ['cash', 'card', 'transfer'];
    if (!validMethods.includes(payment_method)) {
      return res.status(400).json({ error: 'Método de pago inválido. Use: cash, card o transfer' });
    }

    const orderResult = await pool.query('SELECT * FROM orders WHERE id = $1', [id]);
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }

    const order = orderResult.rows[0];

    if (order.status === 'paid') {
      return res.status(400).json({ error: 'Este pedido ya fue pagado' });
    }

    const subtotal = parseFloat(order.total) || 0;
    const tip = parseFloat(tip_amount) || 0;
    const disc = parseFloat(discount) || 0;
    const total = Math.max(0, subtotal + tip - disc);

    const paymentResult = await pool.query(`
      INSERT INTO payments (order_id, payment_method, subtotal, tip, discount, total, cashier_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [id, payment_method, subtotal, tip, disc, total, req.user.id]);

    await pool.query(
      'UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2',
      ['paid', id]
    );

    await pool.query(
      'UPDATE tables SET status = $1, current_order_id = NULL WHERE id = $2',
      ['free', order.table_id]
    );

    const io = req.app.get('io');
    io.emit('table-freed', { tableId: order.table_id, orderId: id });

    res.json({
      message: 'Cuenta cerrada correctamente',
      orderId: id,
      total: total.toFixed(2),
      payment_method,
      cashier: req.user.name,
      tableFreed: true
    });
  } catch (error) {
    console.error('Error en checkout:', error);
    res.status(500).json({ error: 'Error al procesar el pago: ' + error.message });
  }
});

router.get('/:id/split-items', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT oi.id, oi.product_id, p.name as product_name,
             oi.quantity, p.price, (oi.quantity * p.price) as total,
             oi.modifications, oi.status
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = $1
      ORDER BY oi.id
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }

    res.json({ items: result.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/:id/split-payment', async (req, res) => {
  try {
    const { id } = req.params;
    const { splits } = req.body;

    if (req.user.role !== 'cashier' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Solo el cajero puede dividir cuentas' });
    }

    if (!splits || !Array.isArray(splits) || splits.length === 0) {
      return res.status(400).json({ error: 'Debe proporcionar al menos un grupo de pago' });
    }

    const orderResult = await pool.query('SELECT * FROM orders WHERE id = $1', [id]);
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }

    const order = orderResult.rows[0];
    if (order.status === 'paid') {
      return res.status(400).json({ error: 'Este pedido ya fue pagado' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      let totalSum = 0;
      for (const split of splits) {
        const { items: splitItemIds, payment_method, tip_amount = 0 } = split;
        const validMethods = ['cash', 'card', 'transfer'];
        if (!validMethods.includes(payment_method)) {
          throw { status: 400, message: `Método de pago inválido: ${payment_method}` };
        }

        const itemsResult = await client.query(`
          SELECT oi.id, p.price, oi.quantity
          FROM order_items oi
          JOIN products p ON oi.product_id = p.id
          WHERE oi.id = ANY($1::int[]) AND oi.order_id = $2
        `, [splitItemIds, id]);

        if (itemsResult.rows.length === 0) {
          throw { status: 400, message: 'Items no encontrados para grupo de pago' };
        }

        const subtotal = itemsResult.rows.reduce((sum, item) => sum + parseFloat(item.price) * item.quantity, 0);
        const tip = parseFloat(tip_amount) || 0;
        const splitTotal = subtotal + tip;
        totalSum += splitTotal;

        await client.query(`
          INSERT INTO payments (order_id, payment_method, subtotal, tip, discount, total, cashier_id)
          VALUES ($1, $2, $3, $4, 0, $5, $6)
        `, [id, payment_method, subtotal, tip, splitTotal, req.user.id]);
      }

      if (Math.abs(totalSum - parseFloat(order.total)) > 0.02) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: 'La suma de los pagos no coincide con el total del pedido',
          splitTotal: totalSum.toFixed(2),
          orderTotal: order.total
        });
      }

      await client.query(
        'UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2',
        ['paid', id]
      );

      await client.query(
        'UPDATE tables SET status = $1, current_order_id = NULL WHERE id = $2',
        ['free', order.table_id]
      );

      await client.query('COMMIT');

      const io = req.app.get('io');
      io.emit('table-freed', { tableId: order.table_id });

      res.json({
        message: 'Pago dividido procesado correctamente',
        orderId: id,
        splits: splits.length
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
});

export default router;
