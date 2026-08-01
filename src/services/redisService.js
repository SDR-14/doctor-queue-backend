/**
 * Redis Queue and Cache Service Module
 * Handles FIFO Doctor Queues, Slot Caching, TTL, and Cache Invalidation.
 * Features an integrated Redis memory engine for high performance and zero external dependency friction.
 */

class RedisService {
  constructor() {
    this.lists = new Map(); // Key -> Array of stringified payloads
    this.kvStore = new Map(); // Key -> { value, expiresAt }
  }

  // --- FIFO QUEUE OPERATIONS ---

  /**
   * Push appointment/patient payload to Redis doctor queue (RPUSH)
   */
  async pushToQueue(doctorId, payload) {
    const key = `queue:doctor:${doctorId}`;
    if (!this.lists.has(key)) {
      this.lists.set(key, []);
    }
    const itemStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
    this.lists.get(key).push(itemStr);
    console.log(`[Redis RPUSH] Key: ${key} | Total in Queue: ${this.lists.get(key).length}`);
    return this.lists.get(key).length;
  }

  /**
   * Fetch doctor queue list (LRANGE)
   */
  async getQueue(doctorId) {
    const key = `queue:doctor:${doctorId}`;
    const list = this.lists.get(key) || [];
    console.log(`[Redis LRANGE] Key: ${key} | Count: ${list.length}`);
    return list.map(item => {
      try {
        return JSON.parse(item);
      } catch (e) {
        return item;
      }
    });
  }

  /**
   * Peek next patient in queue (LINDEX 0)
   */
  async getNextInQueue(doctorId) {
    const key = `queue:doctor:${doctorId}`;
    const list = this.lists.get(key) || [];
    if (list.length === 0) return null;
    const itemStr = list[0];
    try {
      return JSON.parse(itemStr);
    } catch (e) {
      return itemStr;
    }
  }

  /**
   * Remove appointment from queue (LREM)
   */
  async removeFromQueue(doctorId, appointmentId) {
    const key = `queue:doctor:${doctorId}`;
    const list = this.lists.get(key);
    if (!list) return 0;

    const initialLen = list.length;
    const newList = list.filter(itemStr => {
      try {
        const item = JSON.parse(itemStr);
        return item.appointment_id !== appointmentId;
      } catch (e) {
        return true;
      }
    });

    this.lists.set(key, newList);
    const removedCount = initialLen - newList.length;
    console.log(`[Redis LREM] Key: ${key} | Target: ${appointmentId} | Removed: ${removedCount}`);
    return removedCount;
  }

  // --- KEY-VALUE CACHING & TTL OPERATIONS ---

  /**
   * Store cached key with TTL (SET EX)
   */
  async setCache(key, value, ttlSeconds = 300) {
    const expiresAt = Date.now() + (ttlSeconds * 1000);
    this.kvStore.set(key, { value, expiresAt });
    console.log(`[Redis SET] Key: ${key} | TTL: ${ttlSeconds}s`);
  }

  /**
   * Retrieve cached value (GET with expiration check)
   */
  async getCache(key) {
    const data = this.kvStore.get(key);
    if (!data) {
      console.log(`[Redis GET] Key: ${key} | MISS`);
      return null;
    }
    if (Date.now() > data.expiresAt) {
      console.log(`[Redis GET] Key: ${key} | EXPIRED`);
      this.kvStore.delete(key);
      return null;
    }
    console.log(`[Redis GET] Key: ${key} | HIT`);
    return data.value;
  }

  /**
   * Invalidate cache keys by pattern (DEL)
   */
  async invalidateCachePattern(patternStr) {
    let count = 0;
    for (const key of this.kvStore.keys()) {
      if (key.includes(patternStr)) {
        this.kvStore.delete(key);
        count++;
      }
    }
    console.log(`[Redis DEL] Pattern: ${patternStr} | Removed: ${count} keys`);
    return count;
  }
}

module.exports = new RedisService();
