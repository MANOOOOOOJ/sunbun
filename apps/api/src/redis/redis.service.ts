import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';

interface MemoryEntry {
  value: string;
  expiresAtMs: number;
}

/**
 * Redis service backing rate limiting, account lockout counters, and ephemeral security tokens.
 * Uses ioredis in production/staging and falls back to a bounded in-memory store in local dev
 * if a local Redis daemon is not yet running.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isConnected = false;
  private readonly memoryStore = new Map<string, MemoryEntry>();

  async onModuleInit(): Promise<void> {
    const redisUrl = process.env.REDIS_URL?.trim();
    const nodeEnv = process.env.NODE_ENV ?? 'development';
    const isStrict = nodeEnv === 'production' || nodeEnv === 'staging';

    if (!redisUrl) {
      if (isStrict) {
        throw new Error(`REDIS_URL is required in ${nodeEnv}`);
      }
      this.logger.warn('REDIS_URL not configured; using in-memory store for development');
      return;
    }

    let hasEverConnected = false;
    const client = new Redis(redisUrl, {
      password: process.env.REDIS_PASSWORD || undefined,
      lazyConnect: true,
      maxRetriesPerRequest: isStrict ? 2 : 1,
      connectTimeout: nodeEnv === 'development' ? 750 : 5000,
      retryStrategy: (times) => {
        if (!isStrict) {
          return null;
        }
        if (!hasEverConnected && times > 2) {
          return null;
        }
        return Math.min(times * 250, 3000);
      },
    });

    client.on('error', (err) => {
      if (this.isConnected) {
        this.logger.warn(`Redis runtime error: ${err.message}`);
      }
      this.isConnected = false;
    });

    client.on('ready', () => {
      hasEverConnected = true;
      this.isConnected = true;
    });

    try {
      await client.connect();
      await client.ping();
      this.client = client;
      this.isConnected = true;
      this.logger.log('Connected to Redis via ioredis');
    } catch (error) {
      await client.quit().catch(() => undefined);
      if (isStrict) {
        throw error;
      }
      this.logger.warn(
        `Redis unavailable in ${nodeEnv}; using in-memory fallback (${
          error instanceof Error ? error.message : 'unknown error'
        })`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
      this.client = null;
    }
    this.memoryStore.clear();
  }

  async getHealthStatus(): Promise<'up' | 'down' | 'memory-fallback'> {
    if (!this.client) {
      return process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging'
        ? 'down'
        : 'memory-fallback';
    }
    try {
      await this.client.ping();
      return 'up';
    } catch {
      return 'down';
    }
  }

  async incrementWithTtl(
    key: string,
    windowSeconds: number,
  ): Promise<{ count: number; ttlSeconds: number }> {
    if (this.client && this.isConnected) {
      const count = await this.client.incr(key);
      if (count === 1) {
        await this.client.expire(key, windowSeconds);
      }
      const ttl = await this.client.ttl(key);
      return { count, ttlSeconds: ttl > 0 ? ttl : windowSeconds };
    }

    this.pruneExpiredMemoryKeys();
    const now = Date.now();
    const existing = this.memoryStore.get(key);
    if (!existing || existing.expiresAtMs <= now) {
      this.memoryStore.set(key, {
        value: '1',
        expiresAtMs: now + windowSeconds * 1000,
      });
      return { count: 1, ttlSeconds: windowSeconds };
    }

    const nextCount = Number(existing.value || '0') + 1;
    this.memoryStore.set(key, {
      value: String(nextCount),
      expiresAtMs: existing.expiresAtMs,
    });
    return {
      count: nextCount,
      ttlSeconds: Math.max(1, Math.ceil((existing.expiresAtMs - now) / 1000)),
    };
  }

  async get(key: string): Promise<string | null> {
    if (this.client && this.isConnected) {
      return this.client.get(key);
    }

    this.pruneExpiredMemoryKeys();
    const entry = this.memoryStore.get(key);
    if (!entry || entry.expiresAtMs <= Date.now()) {
      this.memoryStore.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (this.client && this.isConnected) {
      await this.client.set(key, value, 'EX', ttlSeconds);
      return;
    }

    this.pruneExpiredMemoryKeys();
    this.memoryStore.set(key, {
      value,
      expiresAtMs: Date.now() + ttlSeconds * 1000,
    });
  }

  async del(key: string): Promise<void> {
    if (this.client && this.isConnected) {
      await this.client.del(key);
      return;
    }
    this.memoryStore.delete(key);
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    if (this.client && this.isConnected) {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await this.client.scan(
          cursor,
          'MATCH',
          `${prefix}*`,
          'COUNT',
          100,
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } while (cursor !== '0');
      return;
    }

    for (const key of this.memoryStore.keys()) {
      if (key.startsWith(prefix)) {
        this.memoryStore.delete(key);
      }
    }
  }

  private pruneExpiredMemoryKeys(): void {
    const now = Date.now();
    for (const [key, entry] of this.memoryStore.entries()) {
      if (entry.expiresAtMs <= now) {
        this.memoryStore.delete(key);
      }
    }
  }
}
