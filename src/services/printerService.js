import { createRequire } from 'module';

const require = createRequire(import.meta.url);

let escposMod = null;
let usbMod = null;
let networkMod = null;

function loadModules() {
  if (escposMod !== null) return true;
  try {
    escposMod = require('escpos');
    try { usbMod = require('escpos-usb'); } catch {}
    try { networkMod = require('escpos-network'); } catch {}
    return true;
  } catch {
    console.warn('⚠️  escpos no instalado — impresión desactivada');
    return false;
  }
}

const PRINTER_CONFIG = {
  type: process.env.PRINTER_TYPE || 'network',
  address: process.env.PRINTER_IP || '192.168.1.100',
  port: parseInt(process.env.PRINTER_PORT) || 9100,
  width: 48
};

class PrinterService {
  constructor() {
    this.device = null;
    this.printer = null;
    this.initialized = false;
  }

  async init() {
    if (!loadModules()) return;

    try {
      if (PRINTER_CONFIG.type === 'usb' && usbMod) {
        this.device = new usbMod();
      } else if (networkMod) {
        this.device = new networkMod(PRINTER_CONFIG.address, PRINTER_CONFIG.port);
      } else {
        return;
      }
      this.printer = new escposMod.Printer(this.device);
      this.initialized = true;
      console.log('✅ Impresora configurada');
    } catch (error) {
      console.warn('⚠️ No se pudo conectar impresora:', error.message);
      this.initialized = false;
    }
  }

  async printTicket(data) {
    if (!this.initialized) {
      console.log('📄 Ticket generado (modo simulación):', data);
      return { success: true, simulated: true };
    }

    return new Promise((resolve, reject) => {
      this.device.open(() => {
        this.printer
          .font('a')
          .align('ct')
          .style('bu')
          .size(2, 2)
          .text('CAFÉ COMANDAS')
          .size(1, 1)
          .text('------------------------------')
          .align('lt')
          .text(`Mesa: ${data.tableNumber}`)
          .text(`Fecha: ${new Date().toLocaleString()}`)
          .text(`Mesero: ${data.waiterName}`)
          .text('------------------------------')
          .text('CANT  PRODUCTO           PRECIO')
          .text('------------------------------');

        data.items.forEach(item => {
          const name = item.product_name.padEnd(18).substring(0, 18);
          const qty = item.quantity.toString().padStart(3);
          const price = parseFloat(item.price * item.quantity).toFixed(2).padStart(8);
          this.printer.text(`${qty} ${name} $${price}`);
          if (item.modifications?.length > 0) {
            this.printer.text(`     > ${item.modifications.join(', ')}`);
          }
        });

        this.printer
          .text('------------------------------')
          .text(`SUBTOTAL: ${''.padStart(24)} $${data.subtotal.toFixed(2)}`)
          .text(`PROPINA:  ${''.padStart(24)} $${(data.tip || 0).toFixed(2)}`)
          .text(`DESCUENTO:${''.padStart(24)} $${(data.discount || 0).toFixed(2)}`)
          .text(`TOTAL:    ${''.padStart(24)} $${data.total.toFixed(2)}`)
          .text('------------------------------')
          .align('ct')
          .text('¡Gracias por su visita!')
          .text('------------------------------')
          .cut()
          .close();

        resolve({ success: true, simulated: false });
      });
    });
  }

  async printKitchenTicket(data) {
    if (!this.initialized) {
      console.log('📄 Ticket de cocina (simulación):', data);
      return { success: true, simulated: true };
    }

    return new Promise((resolve) => {
      this.device.open(() => {
        this.printer
          .font('a')
          .align('ct')
          .style('bu')
          .size(2, 2)
          .text('COCINA')
          .size(1, 1)
          .text('==================')
          .align('lt')
          .size(2, 2)
          .text(`MESA: ${data.tableNumber}`)
          .size(1, 1)
          .text(`Hora: ${new Date().toLocaleTimeString()}`)
          .text('==================');

        data.items.forEach(item => {
          this.printer
            .size(2, 2)
            .text(`${item.quantity}x ${item.product_name}`)
            .size(1, 1);
          if (item.modifications?.length > 0) {
            this.printer.text(`NOTA: ${item.modifications.join(', ')}`);
          }
          this.printer.text('------------------');
        });

        this.printer
          .align('ct')
          .barcode(data.orderId?.slice(0, 12), 'CODE39')
          .cut()
          .close();

        resolve({ success: true });
      });
    });
  }
}

export default new PrinterService();