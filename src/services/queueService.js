import redis from '../config/redis.js';

const redisAvailable = () => redis !== null;

export const QueueService = {
  async addToKitchenQueue(orderId, items) {
    if (!redisAvailable()) return;
    const queueItem = { orderId, items, timestamp: Date.now(), priority: 1 };
    await redis.lPush('kitchen:queue', JSON.stringify(queueItem));
    await redis.publish('kitchen:new-order', JSON.stringify(queueItem));
  },

  async getKitchenQueue() {
    if (!redisAvailable()) return [];
    const items = await redis.lRange('kitchen:queue', 0, -1);
    return items.map(item => JSON.parse(item));
  },

  async removeFromKitchenQueue(orderId) {
    if (!redisAvailable()) return;
    const items = await redis.lRange('kitchen:queue', 0, -1);
    for (const item of items) {
      const parsed = JSON.parse(item);
      if (parsed.orderId === orderId) {
        await redis.lRem('kitchen:queue', 0, item);
        break;
      }
    }
  },

  async cacheProducts(products) {
    if (!redisAvailable()) return;
    await redis.setEx('cache:products', 300, JSON.stringify(products));
  },

  async getCachedProducts() {
    if (!redisAvailable()) return null;
    const cached = await redis.get('cache:products');
    return cached ? JSON.parse(cached) : null;
  },

  async cacheTables(tables) {
    if (!redisAvailable()) return;
    await redis.setEx('cache:tables', 60, JSON.stringify(tables));
  },

  async getCachedTables() {
    if (!redisAvailable()) return null;
    const cached = await redis.get('cache:tables');
    return cached ? JSON.parse(cached) : null;
  },

  async checkRateLimit(ip, maxRequests = 100, windowSeconds = 60) {
    if (!redisAvailable()) return { allowed: true, remaining: 999, resetTime: 0 };
    const key = `rate_limit:${ip}`;
    const current = await redis.incr(key);
    if (current === 1) {
      await redis.expire(key, windowSeconds);
    }
    return {
      allowed: current <= maxRequests,
      remaining: Math.max(0, maxRequests - current),
      resetTime: await redis.ttl(key)
    };
  },

  async addActiveSession(userId, socketId) {
    if (!redisAvailable()) return;
    await redis.hSet('active:sessions', userId, socketId);
  },

  async removeActiveSession(userId) {
    if (!redisAvailable()) return;
    await redis.hDel('active:sessions', userId);
  },

  async getActiveSessions() {
    if (!redisAvailable()) return {};
    return await redis.hGetAll('active:sessions');
  }
};
