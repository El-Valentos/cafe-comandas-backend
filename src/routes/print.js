import express from 'express';
import PrinterService from '../services/printerService.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

PrinterService.init();

router.post('/ticket', authenticate, async (req, res) => {
  try {
    const { tableNumber, waiterName, items, subtotal, tip, discount, total } = req.body;

    const result = await PrinterService.printTicket({
      tableNumber,
      waiterName,
      items,
      subtotal: parseFloat(subtotal),
      tip: parseFloat(tip) || 0,
      discount: parseFloat(discount) || 0,
      total: parseFloat(total)
    });

    res.json({
      message: result.simulated ? 'Ticket simulado (sin impresora)' : 'Ticket impreso',
      ...result
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al imprimir: ' + error.message });
  }
});

router.post('/kitchen-ticket', authenticate, async (req, res) => {
  try {
    const { orderId, tableNumber, items } = req.body;

    const result = await PrinterService.printKitchenTicket({
      orderId,
      tableNumber,
      items
    });

    res.json({
      message: result.simulated ? 'Ticket de cocina simulado' : 'Ticket de cocina impreso',
      ...result
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al imprimir: ' + error.message });
  }
});

export default router;