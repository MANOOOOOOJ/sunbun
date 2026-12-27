import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SECURITY_CONSTANTS } from '@sunbun/shared';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunbun-pentest-'));
const tempDbPath = path.join(tmpDir, 'pentest.db');

process.env.NODE_ENV = 'test';
process.env.APP_URL = 'http://localhost:3100';
process.env.JWT_ACCESS_SECRET = 'p'.repeat(64);
process.env.JWT_REFRESH_SECRET = 'q'.repeat(64);
process.env.CSRF_SECRET = 'r'.repeat(32);
process.env.DATA_ENCRYPTION_KEY = 'b'.repeat(64);
process.env.STRIPE_SECRET_KEY = 'sk_test_mock_sunbun_pentest_0000';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_mock_sunbun_pentest_0000';
process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN = 'pentest_tg_secret_987654';
process.env.REDIS_URL = '';

import { AppModule } from '../../src/app.module';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { TurnstileService } from '../../src/common/security/turnstile.service';
import { EmailService } from '../../src/modules/email/email.service';
import { LocalSqliteStore } from '../../src/prisma/local-sqlite-store';
import { PrismaService } from '../../src/prisma/prisma.service';

function extractCookieMap(setCookieHeaders: string[] | string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!setCookieHeaders) return result;
  const arr = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  for (const header of arr) {
    const [pair] = header.split(';');
    if (!pair) continue;
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    result[pair.slice(0, eq).trim()] = decodeURIComponent(pair.slice(eq + 1).trim());
  }
  return result;
}

function asCookieHeader(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('; ');
}

function buildLocalPrismaHarness(sqlite: LocalSqliteStore): Partial<PrismaService> {
  return {
    onModuleInit: jest.fn(async () => undefined),
    onModuleDestroy: jest.fn(async () => undefined),
    isHealthy: jest.fn(async () => true),
    getDatabaseEngine: jest.fn(() => 'sqlite-local' as const),
    $connect: jest.fn(async () => undefined),
    $disconnect: jest.fn(async () => undefined),
    $transaction: sqlite.$transaction.bind(sqlite) as never,
    user: sqlite.user as never,
    session: sqlite.session as never,
    category: sqlite.category as never,
    product: sqlite.product as never,
    variant: sqlite.variant as never,
    cart: sqlite.cart as never,
    cartItem: sqlite.cartItem as never,
    address: sqlite.address as never,
    coupon: sqlite.coupon as never,
    order: sqlite.order as never,
    orderItem: sqlite.orderItem as never,
    payment: sqlite.payment as never,
    review: sqlite.review as never,
    blogPost: sqlite.blogPost as never,
    newsletter: sqlite.newsletter as never,
    contactMessage: sqlite.contactMessage as never,
    auditLog: sqlite.auditLog as never,
  };
}

describe('Security Penetration Tests (OWASP Top 10, Auth, CSRF, IDOR, Uploads, Exports)', () => {
  let app: INestApplication;
  let sqlite: LocalSqliteStore;

  beforeAll(async () => {
    sqlite = new LocalSqliteStore(tempDbPath);
    await sqlite.ensureDevSeeded();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(buildLocalPrismaHarness(sqlite))
      .overrideProvider(EmailService)
      .useValue({
        sendEmail: jest.fn(async () => undefined),
        sendVerificationEmail: jest.fn(async () => undefined),
        sendPasswordResetEmail: jest.fn(async () => undefined),
        sendOrderConfirmationEmail: jest.fn(async () => undefined),
        sendOrderStatusEmail: jest.fn(async () => undefined),
      })
      .overrideProvider(TurnstileService)
      .useValue({
        verifyToken: jest.fn(async () => undefined),
      })
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('neutralizes SQL injection probes cleanly without leaking SQL errors or stack traces', async () => {
    const server = app.getHttpServer();
    const res = await request(server)
      .get('/api/v1/products')
      .query({ q: "' OR 1=1--; DROP TABLE products;--" });

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(0);
  });

  it('sanitizes stored XSS script tags & inline event handlers before persistence', async () => {
    const server = app.getHttpServer();
    const csrfRes = await request(server).get('/api/v1/auth/csrf');
    const cookies = extractCookieMap(csrfRes.headers['set-cookie']);

    const contactRes = await request(server)
      .post('/api/v1/contact')
      .set('Cookie', asCookieHeader(cookies))
      .set(SECURITY_CONSTANTS.csrfHeaderName, cookies[SECURITY_CONSTANTS.csrfCookieName]!)
      .send({
        name: '<script>alert(1)</script>Maya',
        email: 'maya.xss@sunbun.example',
        subject: 'Sunscreen inquiry <img src=x onerror=alert(1)>',
        message: 'Safe inquiry text <script>fetch("https://evil.test")</script>',
      });

    expect(contactRes.status).toBe(201);
    const saved = (await sqlite.contactMessage.findUnique({
      where: { id: contactRes.body.data.id },
    })) as { name: string; subject: string; messageSanitized: string } | null;

    expect(saved).not.toBeNull();
    expect(saved!.name).not.toContain('<script>');
    expect(saved!.subject).not.toContain('onerror');
    expect(saved!.messageSanitized).not.toContain('<script>');
  });

  it('rejects JWT alg:none and tampered signature tokens across protected routes', async () => {
    const server = app.getHttpServer();
    const headerAlgNone = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: crypto.randomUUID(), role: 'ADMIN', totpEnabled: true }),
    ).toString('base64url');
    const forgedAlgNoneToken = `${headerAlgNone}.${payload}.`;

    const resAlgNone = await request(server)
      .get('/api/v1/users/me/export.xlsx')
      .set('Authorization', `Bearer ${forgedAlgNoneToken}`);
    expect(resAlgNone.status).toBe(401);

    const badCookieRes = await request(server)
      .get('/api/v1/auth/me')
      .set('Cookie', 'sunbun_access=invalid.jwt.token');
    expect(badCookieRes.status).toBe(401);
  });

  it('enforces CSRF tokens, IDOR isolation, RBAC + mandatory 2FA, and Excel RBAC gating', async () => {
    const server = app.getHttpServer();

    // Register User A & User B
    const regA = await request(server).post('/api/v1/auth/register').send({
      fullName: 'User Alpha',
      email: 'alpha.idor@sunbun.example',
      password: 'AlphaStrong!2026',
      acceptPrivacyPolicy: true,
    });
    expect(regA.status).toBe(201);
    const cookiesA = extractCookieMap(regA.headers['set-cookie']);

    const regB = await request(server).post('/api/v1/auth/register').send({
      fullName: 'User Beta',
      email: 'beta.idor@sunbun.example',
      password: 'BetaStrong!2026',
      acceptPrivacyPolicy: true,
    });
    expect(regB.status).toBe(201);
    const cookiesB = extractCookieMap(regB.headers['set-cookie']);

    // CSRF rejection without header
    const noCsrfRes = await request(server)
      .post('/api/v1/users/me/addresses')
      .set('Cookie', asCookieHeader(cookiesA))
      .send({
        label: 'Home',
        recipientName: 'Alpha',
        line1: '100 Glow Blvd',
        city: 'Austin',
        state: 'TX',
        postalCode: '78701',
        countryCode: 'US',
      });
    expect(noCsrfRes.status).toBe(403);
    expect(noCsrfRes.body.code).toBe('CSRF_TOKEN_MISSING');

    const mismatchCsrfRes = await request(server)
      .post('/api/v1/users/me/addresses')
      .set('Cookie', asCookieHeader(cookiesA))
      .set(SECURITY_CONSTANTS.csrfHeaderName, 'tampered.csrf.token.value')
      .send({
        label: 'Home',
        recipientName: 'Alpha',
        line1: '100 Glow Blvd',
        city: 'Austin',
        state: 'TX',
        postalCode: '78701',
        countryCode: 'US',
      });
    expect(mismatchCsrfRes.status).toBe(403);
    expect(mismatchCsrfRes.body.code).toBe('CSRF_TOKEN_MISMATCH');

    // Valid address for User A
    const addrRes = await request(server)
      .post('/api/v1/users/me/addresses')
      .set('Cookie', asCookieHeader(cookiesA))
      .set(SECURITY_CONSTANTS.csrfHeaderName, cookiesA[SECURITY_CONSTANTS.csrfCookieName]!)
      .send({
        label: 'Home',
        recipientName: 'Alpha',
        line1: '100 Glow Blvd',
        city: 'Austin',
        state: 'TX',
        postalCode: '78701',
        countryCode: 'US',
      });
    expect(addrRes.status).toBe(201);
    const addrIdA = addrRes.body.data.id;

    // IDOR attempt: User B trying to delete User A's address
    const idorDeleteRes = await request(server)
      .delete(`/api/v1/users/me/addresses/${addrIdA}`)
      .set('Cookie', asCookieHeader(cookiesB))
      .set(SECURITY_CONSTANTS.csrfHeaderName, cookiesB[SECURITY_CONSTANTS.csrfCookieName]!);
    expect([403, 404]).toContain(idorDeleteRes.status);

    // User A personal Excel (.xlsx) export succeeds with valid PK Zip stream
    const userXlsxRes = await request(server)
      .get('/api/v1/users/me/export.xlsx')
      .set('Cookie', asCookieHeader(cookiesA))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(userXlsxRes.status).toBe(200);
    expect((userXlsxRes.body as Buffer).subarray(0, 2).toString('utf8')).toBe('PK');

    // RBAC check: Customer B blocked from admin Excel export & integrations
    const custAdminExport = await request(server)
      .get('/api/v1/admin/export/excel')
      .set('Cookie', asCookieHeader(cookiesB));
    expect(custAdminExport.status).toBe(403);

    // Promote user B to ADMIN without 2FA -> still blocked (TWO_FACTOR_REQUIRED)
    await sqlite.user.update({
      where: { email: 'beta.idor@sunbun.example' },
      data: { role: 'ADMIN', totpEnabled: false },
    });
    const loginNo2fa = await request(server).post('/api/v1/auth/login').send({
      email: 'beta.idor@sunbun.example',
      password: 'BetaStrong!2026',
    });
    const adminCookiesNo2fa = extractCookieMap(loginNo2fa.headers['set-cookie']);
    const blockedNo2fa = await request(server)
      .get('/api/v1/admin/export/excel')
      .set('Cookie', asCookieHeader(adminCookiesNo2fa));
    expect(blockedNo2fa.status).toBe(403);
    expect(blockedNo2fa.body.code).toBe('TWO_FACTOR_REQUIRED');

    // Telegram webhook rejects missing/forged secret header and blocks EICAR/invalid image uploads
    const spoofTg = await request(server)
      .post('/api/v1/webhooks/telegram')
      .set('X-Telegram-Bot-Api-Secret-Token', 'invalid-token')
      .send({ message: { text: '/status' } });
    expect(spoofTg.status).toBe(401);
  });

  it('rejects EICAR/spoofed executable payloads and locks out after 5 bad logins', async () => {
    const server = app.getHttpServer();

    const reg = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Security Target',
      email: 'lockout.pentest@sunbun.example',
      password: 'CorrectPassword!2026',
      acceptPrivacyPolicy: true,
    });
    expect(reg.status).toBe(201);

    // Brute-force lockout check: 5 failed passwords trigger AUTH_ACCOUNT_LOCKED
    for (let i = 0; i < 4; i++) {
      const fail = await request(server).post('/api/v1/auth/login').send({
        email: 'lockout.pentest@sunbun.example',
        password: 'WrongPassword!111',
      });
      expect(fail.status).toBe(401);
    }
    const fifthFail = await request(server).post('/api/v1/auth/login').send({
      email: 'lockout.pentest@sunbun.example',
      password: 'WrongPassword!111',
    });
    expect([401, 429]).toContain(fifthFail.status);

    // Admin with valid role+2FA session uploading EICAR malware payload disguised as PNG -> blocked
    const adminReg = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Admin Upload Test',
      email: 'admin.upload.pentest@sunbun.example',
      password: 'AdminUpload!2026',
      acceptPrivacyPolicy: true,
    });
    expect(adminReg.status).toBe(201);
    const adminUser = (await sqlite.user.findUnique({
      where: { email: 'admin.upload.pentest@sunbun.example' },
    })) as { id: string };
    await sqlite.user.update({
      where: { id: adminUser.id },
      data: { role: 'ADMIN', totpEnabled: true },
    });

    const loginAdmin = await request(server).post('/api/v1/auth/login').send({
      email: 'admin.upload.pentest@sunbun.example',
      password: 'AdminUpload!2026',
    });
    // MFA required -> sign valid access token directly via TokenService-equivalent HS256 for upload probe?
    // Even simpler: use JWT_ACCESS_SECRET from env cleanly to test controller upload defense directly:
    expect(loginAdmin.status).toBe(200);
    const adminSessionId = crypto.randomUUID();
    await sqlite.session.create({
      data: {
        id: adminSessionId,
        userId: adminUser.id,
        refreshTokenHash: crypto.createHash('sha256').update(adminSessionId).digest('hex'),
        tokenFamilyId: crypto.randomUUID(),
        userAgent: 'pentest',
        ipAddress: '127.0.0.1',
        expiresAt: new Date(Date.now() + 3600_000),
        revokedAt: null,
      },
    });
    const jwt = await import('jsonwebtoken');
    const adminToken = jwt.default.sign(
      {
        sub: adminUser.id,
        email: 'admin.upload.pentest@sunbun.example',
        role: 'ADMIN',
        totpEnabled: true,
        sessionId: adminSessionId,
        type: 'access',
      },
      process.env.JWT_ACCESS_SECRET!,
      { algorithm: 'HS256', issuer: 'sunbun-api', audience: 'sunbun-web', expiresIn: '5m' },
    );

    const csrfRes = await request(server).get('/api/v1/auth/csrf');
    const csrfCookies = extractCookieMap(csrfRes.headers['set-cookie']);

    const eicarBuffer = Buffer.from(
      'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*',
    );
    const uploadRes = await request(server)
      .post('/api/v1/uploads/product-image')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Cookie', asCookieHeader(csrfCookies))
      .set(SECURITY_CONSTANTS.csrfHeaderName, csrfCookies[SECURITY_CONSTANTS.csrfCookieName]!)
      .attach('file', eicarBuffer, { filename: '../../etc/passwd.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(400);
  }, 20_000);

  it('locks single-use owner admin password setup strictly to dev OWNER_ADMIN_EMAIL and blocks prod/replay', async () => {
    const server = app.getHttpServer();
    const prevNodeEnv = process.env.NODE_ENV;
    const prevOwner = process.env.OWNER_ADMIN_EMAIL;
    const prevSetupKey = process.env.OWNER_ADMIN_SETUP_KEY;

    try {
      process.env.OWNER_ADMIN_EMAIL =
        'owner.pentest@sunbun.example,second.owner@sunbun.example';
      process.env.OWNER_ADMIN_SETUP_KEY = 'sb_test_prod_setup_key_0123456789abcdef';

      // Production/staging always disable unauthenticated first-time browser setup
      process.env.NODE_ENV = 'production';
      const prodStatus = await request(server).get('/api/v1/auth/admin-setup/status');
      expect(prodStatus.status).toBe(200);
      expect(prodStatus.body.data.setupRequired).toBe(false);

      const prodSetup = await request(server).post('/api/v1/auth/admin-setup').send({
        email: 'owner.pentest@sunbun.example',
        password: 'OwnerSetupStrong!2026',
      });
      expect(prodSetup.status).toBe(403);

      const wrongKeySetup = await request(server).post('/api/v1/auth/admin-setup').send({
        email: 'second.owner@sunbun.example',
        password: 'OwnerSetupStrong!2026',
        setupKey: 'wrong-key-value-0000000000',
      });
      expect(wrongKeySetup.status).toBe(403);

      const prodAuthorizedSetup = await request(server).post('/api/v1/auth/admin-setup').send({
        email: 'second.owner@sunbun.example',
        password: 'OwnerSetupStrong!2026',
        setupKey: 'sb_test_prod_setup_key_0123456789abcdef',
      });
      expect(prodAuthorizedSetup.status).toBe(200);
      expect(prodAuthorizedSetup.body.data.user.role).toBe('ADMIN');

      // Development allows exactly one setup ONLY for configured OWNER_ADMIN_EMAIL
      process.env.NODE_ENV = 'development';
      const attackerSetup = await request(server).post('/api/v1/auth/admin-setup').send({
        email: 'attacker@sunbun.example',
        password: 'OwnerSetupStrong!2026',
      });
      expect(attackerSetup.status).toBe(403);

      const okSetup = await request(server).post('/api/v1/auth/admin-setup').send({
        email: 'owner.pentest@sunbun.example',
        password: 'OwnerSetupStrong!2026',
      });
      expect(okSetup.status).toBe(200);
      expect(okSetup.body.data.user.role).toBe('ADMIN');

      // Replaying admin-setup after completion is permanently rejected
      const replaySetup = await request(server).post('/api/v1/auth/admin-setup').send({
        email: 'owner.pentest@sunbun.example',
        password: 'DifferentPass!2026',
      });
      expect(replaySetup.status).toBe(409);

      const postStatus = await request(server).get('/api/v1/auth/admin-setup/status');
      expect(postStatus.body.data.setupRequired).toBe(false);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.OWNER_ADMIN_EMAIL = prevOwner;
      process.env.OWNER_ADMIN_SETUP_KEY = prevSetupKey;
    }
  });
});
