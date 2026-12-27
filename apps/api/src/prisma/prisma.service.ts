import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import net from 'node:net';
import { LocalSqliteStore } from './local-sqlite-store';
import { normalizePostgresDatabaseUrl } from './postgres-url.util';

export type DatabaseEngineKind = 'postgresql' | 'mysql' | 'sqlite-local' | 'offline';

const DELEGATE_KEYS = [
  'user',
  'session',
  'category',
  'product',
  'variant',
  'cart',
  'cartItem',
  'address',
  'coupon',
  'order',
  'orderItem',
  'payment',
  'review',
  'blogPost',
  'newsletter',
  'contactMessage',
  'auditLog',
] as const;

/**
 * Managed Prisma Client for PostgreSQL.
 *
 * The lightweight local SQLite store is deliberately opt-in and development-only;
 * it is useful for isolated UI work, but it is not a substitute for the relational
 * PostgreSQL database used in hosted environments.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private localStore: LocalSqliteStore | null = null;
  private activeEngine: DatabaseEngineKind = 'offline';

  constructor() {
    const normalizedDbUrl = normalizePostgresDatabaseUrl(process.env.DATABASE_URL);
    if (normalizedDbUrl) {
      process.env.DATABASE_URL = normalizedDbUrl;
    }
    super({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  private detectConfiguredDialect(): 'postgresql' | 'mysql' {
    const url = (process.env.DATABASE_URL ?? '').trim().toLowerCase();
    return url.startsWith('mysql://') ? 'mysql' : 'postgresql';
  }

  private canUseLocalSqliteFallback(nodeEnv: string): boolean {
    return nodeEnv === 'development' && process.env.ALLOW_LOCAL_SQLITE_FALLBACK === 'true';
  }

  private async isDatabasePortReachable(databaseUrl: string, defaultPort: number): Promise<boolean> {
    try {
      const parsed = new URL(databaseUrl);
      const host = parsed.hostname === 'localhost' ? '127.0.0.1' : parsed.hostname;
      const port = parsed.port ? Number(parsed.port) : defaultPort;
      if (!host || !Number.isFinite(port)) {
        return true;
      }
      return await new Promise<boolean>((resolve) => {
        const sock = net.createConnection({ host, port, timeout: 450 });
        sock.once('connect', () => {
          sock.destroy();
          resolve(true);
        });
        sock.once('error', () => {
          sock.destroy();
          resolve(false);
        });
        sock.once('timeout', () => {
          sock.destroy();
          resolve(false);
        });
      });
    } catch {
      return true;
    }
  }

  private async activateLocalSqliteFallback(reason: string): Promise<void> {
    const store = new LocalSqliteStore();
    await store.ensureDevSeeded();
    this.localStore = store;
    this.activeEngine = 'sqlite-local';

    for (const key of DELEGATE_KEYS) {
      Object.defineProperty(this, key, {
        value: store[key],
        configurable: true,
        enumerable: true,
      });
    }
    Object.defineProperty(this, '$transaction', {
      value: store.$transaction.bind(store),
      configurable: true,
      enumerable: true,
    });

    this.logger.warn(
      `${reason} — activated persistent local SQLite database at apps/api/data/sunbun.db (dev mode only)`,
    );
  }

  async onModuleInit(): Promise<void> {
    const nodeEnv = process.env.NODE_ENV ?? 'development';
    const canUseLocalFallback = this.canUseLocalSqliteFallback(nodeEnv);

    if (!process.env.DATABASE_URL) {
      if (canUseLocalFallback) {
        await this.activateLocalSqliteFallback('DATABASE_URL is not configured');
        return;
      }
      throw new Error(
        `DATABASE_URL is required in ${nodeEnv}. Configure PostgreSQL or explicitly set ALLOW_LOCAL_SQLITE_FALLBACK=true for isolated local development.`,
      );
    }

    const dialect = this.detectConfiguredDialect();
    if (canUseLocalFallback) {
      const defaultPort = dialect === 'mysql' ? 3306 : 5432;
      const reachable = await this.isDatabasePortReachable(process.env.DATABASE_URL, defaultPort);
      if (!reachable) {
        await this.activateLocalSqliteFallback(
          `${dialect.toUpperCase()} port ${defaultPort} unreachable in local dev`,
        );
        return;
      }
    }

    try {
      await this.$connect();
      this.activeEngine = dialect;
      this.logger.log(`Connected to ${dialect.toUpperCase()} via Prisma`);
    } catch (error) {
      if (canUseLocalFallback) {
        const msg = error instanceof Error ? error.message : 'connection refused';
        await this.activateLocalSqliteFallback(
          `${dialect.toUpperCase()} connection unavailable (${msg.split('\n')[0]})`,
        );
        return;
      }
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.localStore) {
      this.localStore.close();
    } else {
      await this.$disconnect();
    }
  }

  getDatabaseEngine(): DatabaseEngineKind {
    return this.activeEngine;
  }

  /**
   * Executes a minimal connectivity check for /api/v1/health.
   */
  async isHealthy(): Promise<boolean> {
    if (this.localStore) {
      return true;
    }
    if (!process.env.DATABASE_URL) {
      return false;
    }
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
