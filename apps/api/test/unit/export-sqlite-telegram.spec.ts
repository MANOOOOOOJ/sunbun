import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { ConnectivityService } from '../../src/modules/connectivity/connectivity.service';
import { ExportService } from '../../src/modules/export/export.service';
import { buildExcelWorkbookBuffer } from '../../src/modules/export/xlsx-builder.util';
import { TelegramService } from '../../src/modules/telegram/telegram.service';
import { LOCAL_PRODUCTS } from '../../src/prisma/local-seed-data';
import { LocalSqliteStore } from '../../src/prisma/local-sqlite-store';
import { PrismaService } from '../../src/prisma/prisma.service';
import { RedisService } from '../../src/redis/redis.service';

describe('Excel Export, LocalSqliteStore & TelegramService Units', () => {
  const tempPaths: string[] = [];

  afterEach(() => {
    for (const p of tempPaths) {
      fs.rmSync(p, { recursive: true, force: true });
    }
    tempPaths.length = 0;
  });

  it('generates a valid OOXML ZIP (.xlsx) buffer and neutralizes spreadsheet formula injection', () => {
    const buffer = buildExcelWorkbookBuffer([
      {
        name: 'Orders & Security: Test/1',
        headers: ['Order Number', 'Customer Note', 'Total ($)'],
        rows: [
          ['SB-1001', "=cmd|'/C calc'!A0", 52.5],
          ['SB-1002', '+SUM(1,1)', 26.0],
          ['SB-1003', '@IMPORTXML("https://evil.test")', 30.0],
          ['SB-1004', 'Normal sunlit delivery & <safe>', 44.0],
        ],
      },
    ]);

    // Standard ZIP local file header magic bytes PK\x03\x04 + central directory EOCD signature PK\x05\x06
    expect(buffer.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    expect(buffer.includes(Buffer.from([0x50, 0x4b, 0x05, 0x06]))).toBe(true);

    const asciiText = buffer.toString('utf8');
    expect(asciiText).toContain('[Content_Types].xml');
    expect(asciiText).toContain('xl/workbook.xml');
    expect(asciiText).toContain('xl/worksheets/sheet1.xml');
    expect(asciiText).toContain('xl/styles.xml');

    // Inflate ZIP entries and inspect decompressed worksheet XML directly
    const files = new Map<string, string>();
    let offset = 0;
    while (offset + 30 <= buffer.length && buffer.readUInt32LE(offset) === 0x04034b50) {
      const compSize = buffer.readUInt32LE(offset + 18);
      const nameLen = buffer.readUInt16LE(offset + 26);
      const extraLen = buffer.readUInt16LE(offset + 28);
      const fileName = buffer.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
      const dataStart = offset + 30 + nameLen + extraLen;
      const compressedData = buffer.subarray(dataStart, dataStart + compSize);
      files.set(fileName, zlib.inflateRawSync(compressedData).toString('utf8'));
      offset = dataStart + compSize;
    }

    const sheetXml = files.get('xl/worksheets/sheet1.xml') ?? '';
    expect(sheetXml).toContain('&apos;=cmd|&apos;/C calc&apos;!A0');
    expect(sheetXml).toContain('&apos;+SUM(1,1)');
    expect(sheetXml).toContain('&apos;@IMPORTXML');
    expect(sheetXml).toContain('&lt;safe&gt;');
  });

  it('persists seeded products in LocalSqliteStore across reopen and rolls back failed transactions', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunbun-sqlite-unit-'));
    tempPaths.push(tmpDir);
    const dbPath = path.join(tmpDir, 'sunbun.db');

    const prevNodeEnv = process.env.NODE_ENV;
    const prevAllowSeed = process.env.ALLOW_DEMO_SEED_CREDENTIALS;
    const prevAdminEmail = process.env.SEED_ADMIN_EMAIL;
    const prevAdminPass = process.env.SEED_ADMIN_PASSWORD;
    const prevCustEmail = process.env.SEED_CUSTOMER_EMAIL;
    const prevCustPass = process.env.SEED_CUSTOMER_PASSWORD;

    process.env.NODE_ENV = 'development';
    process.env.ALLOW_DEMO_SEED_CREDENTIALS = 'true';
    process.env.SEED_ADMIN_EMAIL = 'admin@sunbun.example';
    process.env.SEED_ADMIN_PASSWORD = 'NishaUnitTestAdmin!2026';
    process.env.SEED_CUSTOMER_EMAIL = 'customer@sunbun.example';
    process.env.SEED_CUSTOMER_PASSWORD = 'SunbunUnitCustomer!2026';

    let store1: LocalSqliteStore | undefined;
    let store2: LocalSqliteStore | undefined;

    try {
      store1 = new LocalSqliteStore(dbPath);
      await store1.ensureDevSeeded();

      const productsCount = await store1.product.count({ where: { deletedAt: null } });
      expect(productsCount).toBe(LOCAL_PRODUCTS.length);
      expect(productsCount).toBeGreaterThanOrEqual(30);

      const adminUser = (await store1.user.findUnique({
        where: { email: 'admin@sunbun.example' },
      })) as { role: string } | null;
      expect(adminUser?.role).toBe('ADMIN');

      // Verify $transaction rollback on thrown error preserves previous state
      await expect(
        store1.$transaction(async (tx) => {
          const storeTx = tx as LocalSqliteStore;
          await storeTx.newsletter.create({
            data: { email: 'rolledback@sunbun.example' },
          });
          throw new Error('force-rollback');
        }),
      ).rejects.toThrow('force-rollback');

      const rolledBack = await store1.newsletter.findUnique({
        where: { email: 'rolledback@sunbun.example' },
      });
      expect(rolledBack).toBeNull();

      await store1.newsletter.create({ data: { email: 'persisted@sunbun.example' } });
      store1.close();
      store1 = undefined;

      // Reopen same file and confirm persistence on disk
      store2 = new LocalSqliteStore(dbPath);
      const loadedProducts = await store2.product.count({ where: { deletedAt: null } });
      const persistedSub = await store2.newsletter.findUnique({
        where: { email: 'persisted@sunbun.example' },
      });
      expect(loadedProducts).toBe(LOCAL_PRODUCTS.length);
      expect(persistedSub).not.toBeNull();
      store2.close();
      store2 = undefined;
    } finally {
      store1?.close();
      store2?.close();
      process.env.NODE_ENV = prevNodeEnv;
      process.env.ALLOW_DEMO_SEED_CREDENTIALS = prevAllowSeed;
      process.env.SEED_ADMIN_EMAIL = prevAdminEmail;
      process.env.SEED_ADMIN_PASSWORD = prevAdminPass;
      process.env.SEED_CUSTOMER_EMAIL = prevCustEmail;
      process.env.SEED_CUSTOMER_PASSWORD = prevCustPass;
    }
  });

  it('verifies Telegram webhook secret token cleanly and executes /status & /stats commands', async () => {
    const prevSecret = process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN;
    const prevToken = process.env.TELEGRAM_BOT_TOKEN;
    const prevChat = process.env.TELEGRAM_ADMIN_CHAT_ID;

    process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN = 'sb_tg_secret_test_token_12345';
    process.env.TELEGRAM_BOT_TOKEN = '';
    process.env.TELEGRAM_ADMIN_CHAT_ID = '987654321';

    const mockPrisma = {
      getDatabaseEngine: () => 'sqlite-local' as const,
      order: {
        count: jest.fn(async () => 4),
        aggregate: jest.fn(async () => ({ _sum: { totalCents: 12400 } })),
        findMany: jest.fn(async () => []),
      },
      user: { count: jest.fn(async () => 2) },
      variant: { findMany: jest.fn(async () => []) },
    } as unknown as PrismaService;

    const mockRedis = {
      getHealthStatus: jest.fn(async () => 'memory-fallback' as const),
    } as unknown as RedisService;

    try {
      const telegram = new TelegramService(mockPrisma, mockRedis);

      const status = await telegram.getIntegrationsStatus();
      expect(status.databaseEngine).toBe('sqlite-local');
      expect(status.telegram.chatIdMasked).toBe('98***21');
      expect(status.telegram.webhookSecretConfigured).toBe(true);

      await expect(
        telegram.handleIncomingWebhook({ message: { text: '/status' } }, 'wrong-secret'),
      ).rejects.toThrow();

      // Non-admin chat IDs are ignored cleanly even with a valid webhook secret
      const blockedChatCmd = await telegram.handleIncomingWebhook(
        { message: { text: '/status', chat: { id: 123 } } },
        'sb_tg_secret_test_token_12345',
      );
      expect(blockedChatCmd.ok).toBe(true);
      expect(blockedChatCmd.reply).toBeUndefined();

      const statusCmd = await telegram.handleIncomingWebhook(
        { message: { text: '/status', chat: { id: 987654321 } } },
        'sb_tg_secret_test_token_12345',
      );
      expect(statusCmd.ok).toBe(true);
      expect(statusCmd.reply).toContain('sqlite-local');

      const statsCmd = await telegram.handleIncomingWebhook(
        { message: { text: '/stats', chat: { id: 987654321 } } },
        'sb_tg_secret_test_token_12345',
      );
      expect(statsCmd.ok).toBe(true);
      expect(statsCmd.reply).toContain('$124.00');
    } finally {
      process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN = prevSecret;
      process.env.TELEGRAM_BOT_TOKEN = prevToken;
      process.env.TELEGRAM_ADMIN_CHAT_ID = prevChat;
    }
  });

  it('blocks unsafe webhook URLs (SSRF), masks valid Discord/custom URLs, and auto-generates orders Excel workbook', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunbun-connect-unit-'));
    tempPaths.push(tmpDir);
    const prevCwd = process.cwd();
    const prevDiscord = process.env.DISCORD_WEBHOOK_URL;
    const prevCustom = process.env.CUSTOM_WEBHOOK_URL;

    process.env.DISCORD_WEBHOOK_URL = '';
    process.env.CUSTOM_WEBHOOK_URL = '';

    try {
      process.chdir(tmpDir);
      const connectivity = new ConnectivityService();

      expect(() =>
        connectivity.saveWebhookUrls({ discordWebhookUrl: 'http://discord.com/api/webhooks/1/a' }),
      ).toThrow(/HTTPS/i);
      expect(() =>
        connectivity.saveWebhookUrls({ customWebhookUrl: 'https://169.254.169.254/latest' }),
      ).toThrow(/SSRF/i);
      expect(() =>
        connectivity.saveWebhookUrls({ customWebhookUrl: 'https://localhost:3000/hook' }),
      ).toThrow(/SSRF/i);
      expect(() =>
        connectivity.saveWebhookUrls({ discordWebhookUrl: 'https://evil.example/api/webhooks/1/a' }),
      ).toThrow(/discord\.com/i);

      const saved = connectivity.saveWebhookUrls({
        discordWebhookUrl: 'https://discord.com/api/webhooks/1234567890/secretTokenAbcd12',
        customWebhookUrl: 'https://hooks.slack.com/services/T000/B000/XXXXXX123',
      });
      expect(saved.discord.configured).toBe(true);
      expect(saved.discord.source).toBe('admin');
      expect(saved.discord.maskedUrl).not.toContain('secretToken');
      expect(saved.customWebhook.configured).toBe(true);

      const fakePrisma = {
        order: {
          findMany: jest.fn(async () => [
            {
              orderNumber: 'SB-2026-BOOK1',
              status: 'PENDING',
              currency: 'usd',
              totalCents: 5200,
              couponCode: null,
              shippingAddressJson: { recipientName: 'Nisha', city: 'Bengaluru', countryCode: 'IN' },
              notes: 'Leave at reception',
              createdAt: new Date('2026-12-24T10:00:00.000Z'),
              user: { email: 'nisha@sunbun.example', fullName: 'Nisha' },
              items: [
                {
                  productName: 'Cloud Dew Daily Fluid SPF 50+',
                  variantLabel: '50 ml Daily',
                  quantity: 2,
                },
              ],
              payment: { status: 'INITIATED' },
            },
          ]),
        },
      } as unknown as PrismaService;

      const exportService = new ExportService(fakePrisma, {} as never, {} as never);
      const meta = await exportService.refreshAutoOrdersWorkbook();
      expect(meta.available).toBe(true);
      expect(meta.orderCount).toBe(1);
      expect(meta.latestOrderNumber).toBe('SB-2026-BOOK1');

      const diskFile = path.join(tmpDir, 'apps', 'api', 'exports', meta.fileName);
      expect(fs.existsSync(diskFile)).toBe(true);
      const buf = fs.readFileSync(diskFile);
      expect(buf.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    } finally {
      process.chdir(prevCwd);
      process.env.DISCORD_WEBHOOK_URL = prevDiscord;
      process.env.CUSTOM_WEBHOOK_URL = prevCustom;
    }
  });

  it('promotes OWNER_ADMIN_EMAIL in LocalSqliteStore dev mode even if pre-registered as CUSTOMER', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunbun-owner-unit-'));
    tempPaths.push(tmpDir);
    const dbPath = path.join(tmpDir, 'sunbun.db');

    const prevNodeEnv = process.env.NODE_ENV;
    const prevOwner = process.env.OWNER_ADMIN_EMAIL;
    const prevAllowSeed = process.env.ALLOW_DEMO_SEED_CREDENTIALS;

    try {
      process.env.NODE_ENV = 'development';
      process.env.ALLOW_DEMO_SEED_CREDENTIALS = 'false';
      process.env.OWNER_ADMIN_EMAIL = '';

      const store1 = new LocalSqliteStore(dbPath);
      await store1.user.create({
        data: {
          email: 'owner@sunbun.example',
          fullName: 'Owner',
          role: 'CUSTOMER',
        },
      });
      store1.close();

      process.env.OWNER_ADMIN_EMAIL = 'owner@sunbun.example';
      const store2 = new LocalSqliteStore(dbPath);
      await store2.ensureDevSeeded();
      const promoted = (await store2.user.findUnique({
        where: { email: 'owner@sunbun.example' },
      })) as { role: string } | null;
      expect(promoted?.role).toBe('ADMIN');
      store2.close();
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.OWNER_ADMIN_EMAIL = prevOwner;
      process.env.ALLOW_DEMO_SEED_CREDENTIALS = prevAllowSeed;
    }
  });
});
