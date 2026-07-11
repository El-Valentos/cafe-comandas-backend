export default function setupOrderSocket(io) {
  io.on('connection', (socket) => {
    console.log('Conectado:', socket.id);

    socket.on('join-role', (role) => {
      socket.join(role);
      console.log(`Socket ${socket.id} unido a rol: ${role}`);
    });

    socket.on('join-table', (tableId) => {
      socket.join(`table-${tableId}`);
    });

    socket.on('new-order', (data) => {
      io.to('kitchen').emit('order-received', {
        ...data,
        timestamp: new Date().toISOString()
      });
      io.to('cashier').emit('order-received', data);
      io.to('admin').emit('order-received', data);
      io.to(`table-${data.tableId}`).emit('order-sent', data);
    });

    socket.on('item-status-update', (data) => {
      io.to('waiter').emit('item-updated', data);
      io.to(`table-${data.tableId}`).emit('item-updated', data);
      io.to('admin').emit('item-updated', data);
      io.to('cashier').emit('item-updated', data);
    });

    socket.on('order-ready', (data) => {
      io.to('waiter').emit('order-ready-notification', {
        ...data,
        message: `Mesa ${data.tableNumber} lista!`
      });
      io.to('cashier').emit('order-ready', data);
      io.to('admin').emit('order-ready', data);
    });

    socket.on('table-freed', (data) => {
      io.to('waiter').emit('table-freed', data);
      io.to('admin').emit('table-freed', data);
      io.to('cashier').emit('table-freed', data);
    });

    socket.on('disconnect', () => {
      console.log('Desconectado:', socket.id);
    });
  });
}
