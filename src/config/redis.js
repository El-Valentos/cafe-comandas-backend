import { createClient } from 'redis';

let client = null;

try {
  client = createClient({
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    socket: {
      reconnectStrategy: false
    }
  });

  client.on('error', () => {});

  await client.connect();
  console.log('Redis conectado');
} catch (err) {
  console.warn('Redis no disponible, se omite caché');
  client = null;
}

export default client;
