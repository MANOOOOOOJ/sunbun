import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SECURITY_CONSTANTS } from '@sunbun/shared';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import Stripe from 'stripe';
import request from 'supertest';

// Configure valid ephemeral test secrets before Nest ConfigModule initializes
process.env.NODE_ENV = 'test';
process.env.APP_URL = 'http://localhost:3100';
process.env.JWT_ACCESS_SECRET = 't'.repeat(64);
process.env.JWT_REFRESH_SECRET = 'r'.repeat(64);
process.env.CSRF_SECRET = 'c'.repeat(32);
process.env.DATA_ENCRYPTION_KEY = 'a'.repeat(64);
process.env.STRIPE_SECRET_KEY = 'sk_test_mock_sunbun_integration_0000';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_mock_sunbun_integration_0000';
process.env.REDIS_URL = '';

import { AppModule } from '../../src/app.module';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { TurnstileService } from '../../src/common/security/turnstile.service';
import { EmailService } from '../../src/modules/email/email.service';
import { PrismaService } from '../../src/prisma/prisma.service';

interface MockUserRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string | null;
  role: 'CUSTOMER' | 'ADMIN';
  emailVerifiedAt: Date | null;
  emailVerificationTokenHash: string | null;
  emailVerificationExpiresAt: Date | null;
  passwordResetTokenHash: string | null;
  passwordResetExpiresAt: Date | null;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  totpSecretEncrypted: string | null;
  totpEnabled: boolean;
  googleId: string | null;
  consentMarketing: boolean;
  consentDpdpAcceptedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MockSessionRecord {
  id: string;
  userId: string;
  refreshTokenHash: string;
  tokenFamilyId: string;
  replacedBySessionId: string | null;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

interface MockOrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  status: string;
  currency: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  couponCode: string | null;
  shippingAddressSnapshot: Record<string, unknown>;
  notes: string | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  items: unknown[];
  payments: unknown[];
}

function parseCookiesFromHeader(setCookieHeaders: string[] | string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!setCookieHeaders) return result;
  const arr = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  for (const header of arr) {
    const [pair] = header.split(';');
    if (!pair) continue;
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    result[pair.slice(0, eqIdx).trim()] = decodeURIComponent(pair.slice(eqIdx + 1).trim());
  }
  return result;
}

function formatCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('; ');
}

describe('API Integration: Security, Auth, Orders, Payments & Admin RBAC', () => {
  let app: INestApplication;

  const users = new Map<string, MockUserRecord>();
  const sessions = new Map<string, MockSessionRecord>();
  const orders = new Map<string, MockOrderRecord>();
  const processedWebhookEvents = new Set<string>();
  const auditLogs: Array<Record<string, unknown>> = [];

  const mockPrisma = {
    isHealthy: jest.fn(async () => true),
    getDatabaseEngine: jest.fn(() => 'postgresql' as const),
    $on: jest.fn(),
    $connect: jest.fn(async () => undefined),
    $disconnect: jest.fn(async () => undefined),
    user: {
      findUnique: jest.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
        for (const u of users.values()) {
          if (where.email && u.email === where.email) return u;
          if (where.id && u.id === where.id) return u;
        }
        return null;
      }),
      findFirst: jest.fn(
        async ({ where }: { where: { id?: string; email?: string; deletedAt?: null } }) => {
          for (const u of users.values()) {
            if (where.deletedAt === null && u.deletedAt !== null) continue;
            if (where.id && u.id !== where.id) continue;
            if (where.email && u.email !== where.email) continue;
            return u;
          }
          return null;
        },
      ),
      create: jest.fn(async ({ data }: { data: Partial<MockUserRecord> }) => {
        const now = new Date();
        const created: MockUserRecord = {
          id: data.id ?? crypto.randomUUID(),
          email: data.email!,
          fullName: data.fullName!,
          passwordHash: data.passwordHash ?? null,
          role: (data.role as 'CUSTOMER' | 'ADMIN') ?? 'CUSTOMER',
          emailVerifiedAt: data.emailVerifiedAt ?? null,
          emailVerificationTokenHash: data.emailVerificationTokenHash ?? null,
          emailVerificationExpiresAt: data.emailVerificationExpiresAt ?? null,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
          totpSecretEncrypted: data.totpSecretEncrypted ?? null,
          totpEnabled: data.totpEnabled ?? false,
          googleId: data.googleId ?? null,
          consentMarketing: Boolean(data.consentMarketing),
          consentDpdpAcceptedAt: data.consentDpdpAcceptedAt ?? null,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        users.set(created.id, created);
        return created;
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MockUserRecord> }) => {
          const existing = users.get(where.id);
          if (!existing) throw new Error('User not found');
          Object.assign(existing, data, { updatedAt: new Date() });
          return existing;
        },
      ),
      count: jest.fn(async () => users.size),
    },
    session: {
      create: jest.fn(async ({ data }: { data: MockSessionRecord }) => {
        const created = { ...data, replacedBySessionId: null, revokedAt: null, createdAt: new Date() };
        sessions.set(created.id, created);
        return created;
      }),
      findFirst: jest.fn(
        async ({
          where,
        }: {
          where: { id?: string; userId?: string; revokedAt?: null; expiresAt?: { gt: Date } };
        }) => {
          const s = where.id ? sessions.get(where.id) : undefined;
          if (!s) return null;
          if (where.userId && s.userId !== where.userId) return null;
          if (where.revokedAt === null && s.revokedAt !== null) return null;
          if (where.expiresAt?.gt && s.expiresAt <= where.expiresAt.gt) return null;
          return s;
        },
      ),
    },
    order: {
      findFirst: jest.fn(
        async ({ where }: { where: { id?: string; userId?: string; deletedAt?: null } }) => {
          const o = where.id ? orders.get(where.id) : undefined;
          if (!o) return null;
          if (where.userId && o.userId !== where.userId) return null;
          if (where.deletedAt === null && o.deletedAt !== null) return null;
          return o;
        },
      ),
      count: jest.fn(async () => orders.size),
      aggregate: jest.fn(async () => ({ _sum: { totalCents: 0 }, _count: 0 })),
      groupBy: jest.fn(async () => [{ status: 'PAID', _count: { id: 1 } }]),
      findMany: jest.fn(async () => Array.from(orders.values())),
    },
    orderItem: {
      groupBy: jest.fn(async () => []),
    },
    product: {
      count: jest.fn(async () => 8),
    },
    variant: {
      findMany: jest.fn(async () => []),
      count: jest.fn(async () => 0),
    },
    review: {
      count: jest.fn(async () => 0),
    },
    contactMessage: {
      count: jest.fn(async () => 0),
    },
    payment: {
      findUnique: jest.fn(async ({ where }: { where: { webhookEventId?: string } }) => {
        if (where.webhookEventId && processedWebhookEvents.has(where.webhookEventId)) {
          return { id: 'pay-existing' };
        }
        return null;
      }),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const entry = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        auditLogs.push(entry);
        return entry;
      }),
      findMany: jest.fn(async () => auditLogs),
      count: jest.fn(async () => auditLogs.length),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(EmailService)
      .useValue({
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
  });

  it('rejects weak passwords via ZodValidationPipe and issues HTTP-only cookies on register', async () => {
    const server = app.getHttpServer();

    const invalidRes = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Nisha',
      email: 'nisha@sunbun.example',
      password: 'weak',
      acceptPrivacyPolicy: true,
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.code).toBe('VALIDATION_ERROR');

    const okRes = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Nisha Glow',
      email: 'nisha@sunbun.example',
      password: 'SunbunGlow!2026',
      acceptPrivacyPolicy: true,
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.success).toBe(true);
    expect(okRes.body.data.user.email).toBe('nisha@sunbun.example');

    const cookies = parseCookiesFromHeader(okRes.headers['set-cookie']);
    expect(cookies[SECURITY_CONSTANTS.accessTokenCookieName]).toBeTruthy();
    expect(cookies[SECURITY_CONSTANTS.refreshTokenCookieName]).toBeTruthy();
    expect(cookies[SECURITY_CONSTANTS.csrfCookieName]).toBeTruthy();
  });

  it('locks account after 5 failed login attempts (429 ACCOUNT_LOCKED)', async () => {
    const server = app.getHttpServer();
    await request(server).post('/api/v1/auth/register').send({
      fullName: 'Lockout User',
      email: 'lockout@sunbun.example',
      password: 'SunbunGlow!2026',
      acceptPrivacyPolicy: true,
    });

    for (let i = 0; i < 5; i++) {
      const failRes = await request(server).post('/api/v1/auth/login').send({
        email: 'lockout@sunbun.example',
        password: 'WrongPassword!1',
      });
      expect(failRes.status).toBe(401);
    }

    const lockedRes = await request(server).post('/api/v1/auth/login').send({
      email: 'lockout@sunbun.example',
      password: 'SunbunGlow!2026',
    });
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('enforces CSRF double-submit cookies and strict IDOR isolation on orders', async () => {
    const server = app.getHttpServer();

    const regRes = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Alice Customer',
      email: 'alice@sunbun.example',
      password: 'AliceGlow!2026',
      acceptPrivacyPolicy: true,
    });
    expect(regRes.status).toBe(201);
    const aliceId: string = regRes.body.data.user.id;
    const cookies = parseCookiesFromHeader(regRes.headers['set-cookie']);

    // Mutating request with cookie auth and missing CSRF header fails with 403
    const missingCsrfRes = await request(server)
      .post('/api/v1/orders')
      .set('Cookie', formatCookieHeader(cookies))
      .send({});
    expect(missingCsrfRes.status).toBe(403);
    expect(missingCsrfRes.body.code).toBe('CSRF_TOKEN_MISSING');

    // Valid CSRF passes CsrfGuard and reaches Zod validation
    const validCsrfRes = await request(server)
      .post('/api/v1/orders')
      .set('Cookie', formatCookieHeader(cookies))
      .set(SECURITY_CONSTANTS.csrfHeaderName, cookies[SECURITY_CONSTANTS.csrfCookieName]!)
      .send({});
    expect(validCsrfRes.status).toBe(400);

    // Seed an order owned by a different user (Bob) -> Alice must receive 404 (IDOR guard)
    const bobOrderId = '22222222-2222-4222-8222-222222222222';
    orders.set(bobOrderId, {
      id: bobOrderId,
      orderNumber: 'SB-2026-BOB123',
      userId: '33333333-3333-4333-8333-333333333333',
      status: 'PENDING',
      currency: 'usd',
      subtotalCents: 2800,
      discountCents: 0,
      shippingCents: 599,
      taxCents: 224,
      totalCents: 3623,
      couponCode: null,
      shippingAddressSnapshot: { city: 'Seattle' },
      notes: null,
      cancelledAt: null,
      cancelReason: null,
      deletedAt: null,
      createdAt: new Date(),
      items: [],
      payments: [],
    });

    const idorRes = await request(server)
      .get(`/api/v1/orders/${bobOrderId}`)
      .set('Cookie', formatCookieHeader(cookies));
    expect(idorRes.status).toBe(404);
    expect(aliceId).not.toBe('33333333-3333-4333-8333-333333333333');
  });

  it('requires ADMIN role + enabled 2FA on /api/v1/admin/* routes', async () => {
    const server = app.getHttpServer();

    // 1. Customer cannot access /admin/analytics
    const custReg = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Customer Only',
      email: 'cust@sunbun.example',
      password: 'CustGlow!2026',
      acceptPrivacyPolicy: true,
    });
    const custCookies = parseCookiesFromHeader(custReg.headers['set-cookie']);
    const custAdminRes = await request(server)
      .get('/api/v1/admin/analytics')
      .set('Cookie', formatCookieHeader(custCookies));
    expect(custAdminRes.status).toBe(403);
    expect(custAdminRes.body.code).toBe('INSUFFICIENT_ROLE');

    // 2. Admin without 2FA enabled is rejected with TWO_FACTOR_REQUIRED
    const adminNo2faReg = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Admin Pending 2FA',
      email: 'admin-no2fa@sunbun.example',
      password: 'AdminGlow!2026',
      acceptPrivacyPolicy: true,
    });
    const admin1Id: string = adminNo2faReg.body.data.user.id;
    users.get(admin1Id)!.role = 'ADMIN';

    const adminNo2faRes = await request(server)
      .get('/api/v1/admin/analytics')
      .set('Cookie', formatCookieHeader(parseCookiesFromHeader(adminNo2faReg.headers['set-cookie'])));
    expect(adminNo2faRes.status).toBe(403);
    expect(adminNo2faRes.body.code).toBe('TWO_FACTOR_REQUIRED');

    // 3. Admin WITH 2FA enabled gets full analytics response (200)
    const admin2faReg = await request(server).post('/api/v1/auth/register').send({
      fullName: 'Nisha Admin',
      email: 'admin-2fa@sunbun.example',
      password: 'AdminGlow!2026',
      acceptPrivacyPolicy: true,
    });
    const admin2Id: string = admin2faReg.body.data.user.id;
    const admin2User = users.get(admin2Id)!;
    admin2User.role = 'ADMIN';
    admin2User.totpEnabled = true;
    // Note: create fresh login session cookie reflecting ADMIN + totpEnabled in JWT + DB
    admin2User.totpEnabled = false;
    const adminLogin = await request(server).post('/api/v1/auth/login').send({
      email: 'admin-2fa@sunbun.example',
      password: 'AdminGlow!2026',
    });
    // Mark totpEnabled after session issuance and verify fresh JWT payload check works via DB lookup + JWT claim:
    // RolesGuard reads request.user set by JwtAuthGuard from DB!
    admin2User.totpEnabled = true;
    const adminCookies = parseCookiesFromHeader(adminLogin.headers['set-cookie']);

    const okAdminRes = await request(server)
      .get('/api/v1/admin/analytics')
      .set('Cookie', formatCookieHeader(adminCookies));
    expect(okAdminRes.status).toBe(200);
    expect(okAdminRes.body.success).toBe(true);
    expect(okAdminRes.body.data.activeProducts).toBe(8);
  });

  it('verifies Stripe webhook cryptographic signature and deduplicates replayed events', async () => {
    const server = app.getHttpServer();

    const missingSigRes = await request(server)
      .post('/api/v1/payments/webhook')
      .send({ id: 'evt_bad' });
    expect(missingSigRes.status).toBe(400);
    expect(missingSigRes.body.code).toBe('WEBHOOK_VERIFICATION_FAILED');

    const payload = JSON.stringify({
      id: 'evt_test_idempotent_001',
      object: 'event',
      type: 'payment_intent.created',
      data: { object: { id: 'pi_test_123' } },
    });
    processedWebhookEvents.add('evt_test_idempotent_001');

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    const validSignature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });

    const dupRes = await request(server)
      .post('/api/v1/payments/webhook')
      .set('stripe-signature', validSignature)
      .set('Content-Type', 'application/json')
      .send(payload);
    expect(dupRes.status).toBe(200);
    expect(dupRes.body).toEqual({ received: true, duplicate: true });
  });
});
