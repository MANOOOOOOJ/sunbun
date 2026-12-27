import { Logger } from '@nestjs/common';
import argon2 from 'argon2';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { sha256Hex } from '../common/crypto/encryption.util';
import { getConfiguredOwnerAdminEmails } from '../modules/auth/owner-admin.util';
import {
  LOCAL_BLOG_POSTS,
  LOCAL_CATEGORIES,
  LOCAL_COUPONS,
  LOCAL_PRODUCTS,
} from './local-seed-data';

type Row = Record<string, unknown>;
type ModelName =
  | 'user'
  | 'session'
  | 'category'
  | 'product'
  | 'variant'
  | 'cart'
  | 'cartItem'
  | 'address'
  | 'coupon'
  | 'order'
  | 'orderItem'
  | 'payment'
  | 'review'
  | 'blogPost'
  | 'newsletter'
  | 'contactMessage'
  | 'auditLog';

const DATE_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'deletedAt',
  'expiresAt',
  'revokedAt',
  'emailVerifiedAt',
  'emailVerificationExpiresAt',
  'passwordResetExpiresAt',
  'lockedUntil',
  'consentDpdpAcceptedAt',
  'startsAt',
  'cancelledAt',
  'paidAt',
  'refundedAt',
  'publishedAt',
  'subscribedAt',
  'unsubscribedAt',
  'resolvedAt',
]);

const MODELS: ModelName[] = [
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
];

function reviveDates(row: Row): Row {
  const out: Row = { ...row };
  for (const key of Object.keys(out)) {
    const val = out[key];
    if (DATE_FIELDS.has(key) && typeof val === 'string') {
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) {
        out[key] = parsed;
      }
    }
  }
  return out;
}

function serializeValue(val: unknown): unknown {
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (Array.isArray(val)) {
    return val.map(serializeValue);
  }
  if (val && typeof val === 'object') {
    const out: Row = {};
    for (const [k, v] of Object.entries(val as Row)) {
      out[k] = serializeValue(v);
    }
    return out;
  }
  return val;
}

function comparePrimitive(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

function cloneRow(row: Row): Row {
  return reviveDates(serializeValue(row) as Row);
}

/**
 * Development-only persistence adapter, enabled only through
 * ALLOW_LOCAL_SQLITE_FALLBACK=true. It is intentionally not used for hosted
 * environments or as a replacement for PostgreSQL relational behavior.
 */
export class LocalSqliteStore {
  private readonly logger = new Logger(LocalSqliteStore.name);
  private readonly db: DatabaseSync;
  private data: Record<ModelName, Row[]>;

  readonly user: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly session: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly category: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly product: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly variant: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly cart: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly cartItem: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly address: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly coupon: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly order: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly orderItem: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly payment: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly review: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly blogPost: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly newsletter: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly contactMessage: ReturnType<LocalSqliteStore['createDelegate']>;
  readonly auditLog: ReturnType<LocalSqliteStore['createDelegate']>;

  constructor(dbFilePath = path.resolve(process.cwd(), 'apps/api/data/sunbun.db')) {
    const resolvedPath = dbFilePath.endsWith('apps\\api\\apps\\api\\data\\sunbun.db')
      ? path.resolve(process.cwd(), 'data/sunbun.db')
      : dbFilePath;
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    this.db = new DatabaseSync(resolvedPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sunbun_collections (
        name TEXT PRIMARY KEY,
        rows_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    this.data = this.loadAllCollections();
    this.user = this.createDelegate('user');
    this.session = this.createDelegate('session');
    this.category = this.createDelegate('category');
    this.product = this.createDelegate('product');
    this.variant = this.createDelegate('variant');
    this.cart = this.createDelegate('cart');
    this.cartItem = this.createDelegate('cartItem');
    this.address = this.createDelegate('address');
    this.coupon = this.createDelegate('coupon');
    this.order = this.createDelegate('order');
    this.orderItem = this.createDelegate('orderItem');
    this.payment = this.createDelegate('payment');
    this.review = this.createDelegate('review');
    this.blogPost = this.createDelegate('blogPost');
    this.newsletter = this.createDelegate('newsletter');
    this.contactMessage = this.createDelegate('contactMessage');
    this.auditLog = this.createDelegate('auditLog');
  }

  private loadAllCollections(): Record<ModelName, Row[]> {
    const result = {} as Record<ModelName, Row[]>;
    const stmt = this.db.prepare('SELECT rows_json FROM sunbun_collections WHERE name = ?');
    for (const model of MODELS) {
      const row = stmt.get(model) as { rows_json: string } | undefined;
      if (row) {
        const parsed = JSON.parse(row.rows_json) as Row[];
        result[model] = parsed.map(reviveDates);
      } else {
        result[model] = [];
      }
    }
    return result;
  }

  private persistModel(model: ModelName): void {
    const payload = JSON.stringify(serializeValue(this.data[model]));
    const stmt = this.db.prepare(
      `INSERT INTO sunbun_collections (name, rows_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET rows_json = excluded.rows_json, updated_at = excluded.updated_at`,
    );
    stmt.run(model, payload, new Date().toISOString());
  }

  private persistAll(): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const model of MODELS) {
        this.persistModel(model);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async ensureDevSeeded(): Promise<void> {
    const now = new Date();

    if (this.data.category.length === 0 && this.data.product.length === 0) {
      const catIdBySlug = new Map<string, string>();
      for (const c of LOCAL_CATEGORIES) {
        const id = crypto.randomUUID();
        this.data.category.push({
          id,
          name: c.name,
          slug: c.slug,
          description: c.description,
          imageUrl: null,
          displayOrder: c.displayOrder,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        });
        catIdBySlug.set(c.slug, id);
      }

      for (const p of LOCAL_PRODUCTS) {
        const productId = crypto.randomUUID();
        this.data.product.push({
          id: productId,
          categoryId: catIdBySlug.get(p.categorySlug)!,
          name: p.name,
          slug: p.slug,
          subtitle: p.subtitle,
          description: p.description,
          spf: p.spf,
          paRating: p.paRating,
          skinTypes: [...p.skinTypes],
          formulation: p.formulation,
          isWaterResistant: p.isWaterResistant,
          waterResistanceMinutes: p.waterResistanceMinutes ?? null,
          keyIngredients: [...p.keyIngredients],
          fullIngredients: p.fullIngredients,
          howToUse: p.howToUse,
          badge: p.badge,
          isFeatured: p.isFeatured,
          isBestseller: p.isBestseller,
          averageRating: 4.9,
          reviewCount: 1,
          imageUrls: [...p.imageUrls],
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        });

        for (const v of p.variants) {
          this.data.variant.push({
            id: crypto.randomUUID(),
            productId,
            sku: v.sku,
            label: v.label,
            sizeMl: v.sizeMl,
            priceCents: v.priceCents,
            compareAtPriceCents: v.compareAtPriceCents ?? null,
            stock: v.stock,
            isDefault: v.isDefault,
            deletedAt: null,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }

    if (this.data.blogPost.length === 0) {
      for (const post of LOCAL_BLOG_POSTS) {
        this.data.blogPost.push({
          id: crypto.randomUUID(),
          title: post.title,
          slug: post.slug,
          excerpt: post.excerpt,
          contentHtml: post.contentHtml,
          coverImageUrl: null,
          authorName: post.authorName,
          tags: [...post.tags],
          readTimeMinutes: post.readTimeMinutes,
          isPublished: post.isPublished,
          publishedAt: now,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    if (this.data.coupon.length === 0) {
      for (const coupon of LOCAL_COUPONS) {
        this.data.coupon.push({
          id: crypto.randomUUID(),
          code: coupon.code,
          description: coupon.description,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          minOrderCents: coupon.minOrderCents,
          maxDiscountCents: coupon.maxDiscountCents,
          usageLimit: coupon.usageLimit,
          perUserLimit: coupon.perUserLimit,
          usedCount: 0,
          startsAt: null,
          expiresAt: null,
          isActive: coupon.isActive,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    // Seed credentials require an explicit local-development opt-in; predictable
    // credentials must never appear in a database by default.
    if (
      process.env.NODE_ENV === 'development' &&
      process.env.ALLOW_DEMO_SEED_CREDENTIALS === 'true' &&
      this.data.user.length === 0
    ) {
      const argonOpts = {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 1,
      } as const;
      const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
      const adminPass = process.env.SEED_ADMIN_PASSWORD;
      const customerEmail = process.env.SEED_CUSTOMER_EMAIL?.trim().toLowerCase();
      const customerPass = process.env.SEED_CUSTOMER_PASSWORD;

      if (customerEmail && customerPass) {
        const customerHash = await argon2.hash(customerPass, argonOpts);
        const customerId = crypto.randomUUID();
        if (adminEmail && adminPass) {
          const adminHash = await argon2.hash(adminPass, argonOpts);
          this.data.user.push({
            id: crypto.randomUUID(),
            email: adminEmail,
            passwordHash: adminHash,
            fullName: 'Nisha Admin',
            phoneEncrypted: null,
            role: 'ADMIN',
            emailVerifiedAt: now,
            emailVerificationTokenHash: null,
            emailVerificationExpiresAt: null,
            passwordResetTokenHash: null,
            passwordResetExpiresAt: null,
            failedLoginAttempts: 0,
            lockedUntil: null,
            totpSecretEncrypted: null,
            totpEnabled: false,
            googleId: null,
            consentMarketing: false,
            consentDpdpAcceptedAt: now,
            deletedAt: null,
            createdAt: now,
            updatedAt: now,
          });
        }
        this.data.user.push({
          id: customerId,
          email: customerEmail,
          passwordHash: customerHash,
          fullName: 'Aarohi Member',
          phoneEncrypted: null,
          role: 'CUSTOMER',
          emailVerifiedAt: now,
          emailVerificationTokenHash: null,
          emailVerificationExpiresAt: null,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
          totpSecretEncrypted: null,
          totpEnabled: false,
          googleId: null,
          consentMarketing: true,
          consentDpdpAcceptedAt: now,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        });

        // Seed verified sample customer reviews cleanly on initial products
        for (const prod of this.data.product) {
          this.data.review.push({
            id: crypto.randomUUID(),
            productId: String(prod.id),
            userId: customerId,
            rating: 5,
            title: 'Zero white cast & cloud-light texture',
            commentSanitized:
              'Absorbs smoothly in seconds with a soft satin glow and sits effortlessly all day.',
            isVerifiedPurchase: true,
            isApproved: true,
            deletedAt: null,
            createdAt: now,
            updatedAt: now,
          });
        }

        // Seed one sample newsletter entry so admin sheets start rich
        this.data.newsletter.push({
          id: crypto.randomUUID(),
          email: customerEmail,
          status: 'SUBSCRIBED',
          consentSource: 'signup',
          unsubscribeTokenHash: sha256Hex('dev-seed-unsub'),
          subscribedAt: now,
          unsubscribedAt: null,
          createdAt: now,
          updatedAt: now,
        });

        this.logger.log(
          `Local SQLite database seeded -> Admin: ${adminEmail ?? 'owner-setup'} | Customer: ${customerEmail}`,
        );
      }
    }

    // Ensure configured owner admin emails (dev only) exist with ADMIN privileges for Admin Panel onboarding
    const ownerAdminEmails = getConfiguredOwnerAdminEmails();
    if (process.env.NODE_ENV === 'development' && ownerAdminEmails.length > 0) {
      for (const ownerAdminEmail of ownerAdminEmails) {
        const existingOwner = this.data.user.find(
          (u) => String(u.email).toLowerCase() === ownerAdminEmail && u.deletedAt === null,
        );
        if (existingOwner) {
          if (existingOwner.role !== 'ADMIN' || !existingOwner.emailVerifiedAt) {
            existingOwner.role = 'ADMIN';
            existingOwner.emailVerifiedAt = existingOwner.emailVerifiedAt ?? now;
            existingOwner.updatedAt = now;
          }
        } else {
          this.data.user.push({
            id: crypto.randomUUID(),
            email: ownerAdminEmail,
            passwordHash: null,
            fullName: 'Nisha Admin',
            phoneEncrypted: null,
            role: 'ADMIN',
            emailVerifiedAt: now,
            emailVerificationTokenHash: null,
            emailVerificationExpiresAt: null,
            passwordResetTokenHash: null,
            passwordResetExpiresAt: null,
            failedLoginAttempts: 0,
            lockedUntil: null,
            totpSecretEncrypted: null,
            totpEnabled: false,
            googleId: null,
            consentMarketing: false,
            consentDpdpAcceptedAt: now,
            deletedAt: null,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }

    this.persistAll();
  }

  async $transaction<T>(
    arg: ((tx: LocalSqliteStore) => Promise<T>) | Array<Promise<unknown>>,
  ): Promise<T> {
    const snapshot: Record<ModelName, Row[]> = {} as Record<ModelName, Row[]>;
    for (const model of MODELS) {
      snapshot[model] = this.data[model].map(cloneRow);
    }
    try {
      const result = Array.isArray(arg)
        ? ((await Promise.all(arg)) as unknown as T)
        : await arg(this);
      this.persistAll();
      return result;
    } catch (err) {
      this.data = snapshot;
      this.persistAll();
      throw err;
    }
  }

  private getRelationRows(model: ModelName, row: Row, rel: string): Row[] | Row | null {
    if (model === 'product') {
      if (rel === 'category')
        return this.data.category.find((c) => c.id === row.categoryId) ?? null;
      if (rel === 'variants') return this.data.variant.filter((v) => v.productId === row.id);
      if (rel === 'reviews') return this.data.review.filter((r) => r.productId === row.id);
      if (rel === 'orderItems') return this.data.orderItem.filter((o) => o.productId === row.id);
    }
    if (model === 'category') {
      if (rel === 'products') return this.data.product.filter((p) => p.categoryId === row.id);
    }
    if (model === 'variant') {
      if (rel === 'product') return this.data.product.find((p) => p.id === row.productId) ?? null;
    }
    if (model === 'cart') {
      if (rel === 'items') return this.data.cartItem.filter((i) => i.cartId === row.id);
      if (rel === 'user') return this.data.user.find((u) => u.id === row.userId) ?? null;
    }
    if (model === 'cartItem') {
      if (rel === 'variant') return this.data.variant.find((v) => v.id === row.variantId) ?? null;
      if (rel === 'cart') return this.data.cart.find((c) => c.id === row.cartId) ?? null;
    }
    if (model === 'order') {
      if (rel === 'user') return this.data.user.find((u) => u.id === row.userId) ?? null;
      if (rel === 'coupon') return this.data.coupon.find((c) => c.id === row.couponId) ?? null;
      if (rel === 'items') return this.data.orderItem.filter((i) => i.orderId === row.id);
      if (rel === 'payments') return this.data.payment.filter((p) => p.orderId === row.id);
    }
    if (model === 'orderItem') {
      if (rel === 'order') return this.data.order.find((o) => o.id === row.orderId) ?? null;
      if (rel === 'product') return this.data.product.find((p) => p.id === row.productId) ?? null;
      if (rel === 'variant') return this.data.variant.find((v) => v.id === row.variantId) ?? null;
    }
    if (model === 'payment') {
      if (rel === 'order') return this.data.order.find((o) => o.id === row.orderId) ?? null;
    }
    if (model === 'review') {
      if (rel === 'user') return this.data.user.find((u) => u.id === row.userId) ?? null;
      if (rel === 'product') return this.data.product.find((p) => p.id === row.productId) ?? null;
    }
    if (model === 'user') {
      if (rel === 'addresses') return this.data.address.filter((a) => a.userId === row.id);
      if (rel === 'orders') return this.data.order.filter((o) => o.userId === row.id);
      if (rel === 'reviews') return this.data.review.filter((r) => r.userId === row.id);
      if (rel === 'sessions') return this.data.session.filter((s) => s.userId === row.id);
    }
    if (model === 'auditLog') {
      if (rel === 'actor') return this.data.user.find((u) => u.id === row.actorUserId) ?? null;
    }
    return null;
  }

  private getChildModelName(parent: ModelName, rel: string): ModelName | null {
    const map: Record<string, ModelName> = {
      'product.category': 'category',
      'product.variants': 'variant',
      'product.reviews': 'review',
      'category.products': 'product',
      'variant.product': 'product',
      'cart.items': 'cartItem',
      'cartItem.variant': 'variant',
      'order.user': 'user',
      'order.items': 'orderItem',
      'order.payments': 'payment',
      'orderItem.order': 'order',
      'orderItem.product': 'product',
      'orderItem.variant': 'variant',
      'payment.order': 'order',
      'review.user': 'user',
      'review.product': 'product',
      'user.addresses': 'address',
      'user.orders': 'order',
      'user.reviews': 'review',
      'auditLog.actor': 'user',
    };
    return map[`${parent}.${rel}`] ?? null;
  }

  private matchesWhere(model: ModelName, row: Row, where: Row | undefined): boolean {
    if (!where) return true;
    for (const [key, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (key === 'OR' && Array.isArray(cond)) {
        if (!cond.some((sub) => this.matchesWhere(model, row, sub as Row))) return false;
        continue;
      }
      if (key === 'AND' && Array.isArray(cond)) {
        if (!cond.every((sub) => this.matchesWhere(model, row, sub as Row))) return false;
        continue;
      }
      if (key === 'NOT') {
        if (this.matchesWhere(model, row, cond as Row)) return false;
        continue;
      }

      // Compound unique keys e.g. cartId_variantId, productId_userId
      if (
        !(key in row) &&
        key.includes('_') &&
        cond &&
        typeof cond === 'object' &&
        !Array.isArray(cond)
      ) {
        const subObj = cond as Row;
        if (!this.matchesWhere(model, row, subObj)) return false;
        continue;
      }

      // Relational filter
      const childModel = this.getChildModelName(model, key);
      if (childModel) {
        const related = this.getRelationRows(model, row, key);
        const condObj = (cond ?? {}) as Row;
        if (Array.isArray(related)) {
          if ('some' in condObj) {
            if (!related.some((r) => this.matchesWhere(childModel, r, condObj.some as Row))) {
              return false;
            }
          } else if ('every' in condObj) {
            if (!related.every((r) => this.matchesWhere(childModel, r, condObj.every as Row))) {
              return false;
            }
          } else if ('none' in condObj) {
            if (related.some((r) => this.matchesWhere(childModel, r, condObj.none as Row))) {
              return false;
            }
          }
        } else {
          if (cond === null) {
            if (related !== null) return false;
          } else if (!related || !this.matchesWhere(childModel, related, condObj)) {
            return false;
          }
        }
        continue;
      }

      const val = row[key];
      if (cond === null) {
        if (val !== null && val !== undefined) return false;
        continue;
      }
      if (typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
        const op = cond as Row;
        if ('equals' in op && comparePrimitive(val, op.equals) !== 0) return false;
        if ('not' in op) {
          if (op.not === null && (val === null || val === undefined)) return false;
          if (op.not !== null && comparePrimitive(val, op.not) === 0) return false;
        }
        if (
          'in' in op &&
          Array.isArray(op.in) &&
          !op.in.some((item) => comparePrimitive(val, item) === 0)
        ) {
          return false;
        }
        if (
          'notIn' in op &&
          Array.isArray(op.notIn) &&
          op.notIn.some((item) => comparePrimitive(val, item) === 0)
        ) {
          return false;
        }
        if ('has' in op && (!Array.isArray(val) || !val.includes(op.has))) return false;
        if ('hasSome' in op && Array.isArray(op.hasSome)) {
          if (!Array.isArray(val) || !op.hasSome.some((x) => val.includes(x))) return false;
        }
        if ('lt' in op && !(comparePrimitive(val, op.lt) < 0)) return false;
        if ('lte' in op && !(comparePrimitive(val, op.lte) <= 0)) return false;
        if ('gt' in op && !(comparePrimitive(val, op.gt) > 0)) return false;
        if ('gte' in op && !(comparePrimitive(val, op.gte) >= 0)) return false;
        if ('contains' in op && typeof op.contains === 'string') {
          const hay = typeof val === 'string' ? val : '';
          const needle = op.contains;
          if (op.mode === 'insensitive') {
            if (!hay.toLowerCase().includes(needle.toLowerCase())) return false;
          } else if (!hay.includes(needle)) {
            return false;
          }
        }
        if ('startsWith' in op && typeof op.startsWith === 'string') {
          const hay = typeof val === 'string' ? val : '';
          if (!hay.startsWith(op.startsWith)) return false;
        }
        continue;
      }

      if (comparePrimitive(val, cond) !== 0) return false;
    }
    return true;
  }

  private sortRows(rows: Row[], orderBy: Row | Row[] | undefined): Row[] {
    if (!orderBy) return rows;
    const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
    return [...rows].sort((a, b) => {
      for (const spec of specs) {
        for (const [field, dir] of Object.entries(spec)) {
          if (dir === undefined) continue;
          const cmp = comparePrimitive(a[field], b[field]);
          if (cmp !== 0) {
            return dir === 'desc' ? -cmp : cmp;
          }
        }
      }
      return 0;
    });
  }

  private projectRow(model: ModelName, rawRow: Row, query?: { include?: Row; select?: Row }): Row {
    const base = cloneRow(rawRow);
    const out: Row = query?.select ? {} : { ...base };

    const applyMap = (spec: Row, assignAllBase: boolean) => {
      if (assignAllBase) {
        Object.assign(out, base);
      }
      for (const [key, cfg] of Object.entries(spec)) {
        if (!cfg) continue;
        if (key === '_count' && typeof cfg === 'object') {
          const countSelect = (cfg as Row).select as Row | undefined;
          const counts: Row = {};
          if (countSelect) {
            for (const [relKey, relCfg] of Object.entries(countSelect)) {
              const relRows = this.getRelationRows(model, rawRow, relKey);
              const childModel = this.getChildModelName(model, relKey);
              if (Array.isArray(relRows)) {
                if (
                  typeof relCfg === 'object' &&
                  relCfg &&
                  'where' in (relCfg as Row) &&
                  childModel
                ) {
                  counts[relKey] = relRows.filter((r) =>
                    this.matchesWhere(childModel, r, (relCfg as Row).where as Row),
                  ).length;
                } else {
                  counts[relKey] = relRows.length;
                }
              }
            }
          }
          out._count = counts;
          continue;
        }

        const childModel = this.getChildModelName(model, key);
        if (childModel) {
          const relVal = this.getRelationRows(model, rawRow, key);
          const relCfg =
            typeof cfg === 'object'
              ? (cfg as { where?: Row; orderBy?: Row; take?: number; include?: Row; select?: Row })
              : {};
          if (Array.isArray(relVal)) {
            let items = relCfg.where
              ? relVal.filter((r) => this.matchesWhere(childModel, r, relCfg.where))
              : [...relVal];
            items = this.sortRows(items, relCfg.orderBy);
            if (typeof relCfg.take === 'number') {
              items = items.slice(0, relCfg.take);
            }
            out[key] = items.map((item) =>
              this.projectRow(childModel, item, {
                include: relCfg.include,
                select: relCfg.select,
              }),
            );
          } else {
            out[key] = relVal
              ? this.projectRow(childModel, relVal, {
                  include: relCfg.include,
                  select: relCfg.select,
                })
              : null;
          }
        } else if (!assignAllBase) {
          out[key] = base[key];
        }
      }
    };

    if (query?.select) {
      applyMap(query.select, false);
    } else if (query?.include) {
      applyMap(query.include, true);
    }
    return out;
  }

  private applyUpdateFields(row: Row, data: Row): Row {
    const now = new Date();
    const updated: Row = { ...row, updatedAt: now };
    for (const [key, val] of Object.entries(data)) {
      if (val === undefined) continue;
      if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
        const op = val as Row;
        if ('increment' in op && typeof op.increment === 'number') {
          updated[key] = Number(updated[key] ?? 0) + op.increment;
          continue;
        }
        if ('decrement' in op && typeof op.decrement === 'number') {
          updated[key] = Number(updated[key] ?? 0) - op.decrement;
          continue;
        }
      }
      updated[key] = val;
    }
    return updated;
  }

  private applyDefaultsForCreate(model: ModelName, data: Row): Row {
    const now = new Date();
    const base: Row = {
      id: data.id ?? crypto.randomUUID(),
      createdAt: data.createdAt ?? now,
      updatedAt: data.updatedAt ?? now,
      ...data,
    };

    if (model === 'user') {
      base.role ??= 'CUSTOMER';
      base.failedLoginAttempts ??= 0;
      base.totpEnabled ??= false;
      base.consentMarketing ??= false;
      base.deletedAt ??= null;
      base.phoneEncrypted ??= null;
      base.emailVerifiedAt ??= null;
      base.lockedUntil ??= null;
      base.totpSecretEncrypted ??= null;
      base.googleId ??= null;
    } else if (model === 'session') {
      base.revokedAt ??= null;
      base.replacedBySessionId ??= null;
    } else if (model === 'product') {
      base.deletedAt ??= null;
      base.isFeatured ??= false;
      base.isBestseller ??= false;
      base.isWaterResistant ??= false;
      base.averageRating ??= 0;
      base.reviewCount ??= 0;
      base.imageUrls ??= [];
      base.keyIngredients ??= [];
      base.skinTypes ??= [];
    } else if (model === 'variant') {
      base.deletedAt ??= null;
      base.stock ??= 0;
      base.isDefault ??= false;
      base.compareAtPriceCents ??= null;
    } else if (model === 'coupon') {
      base.usedCount ??= 0;
      base.isActive ??= true;
      base.deletedAt ??= null;
      base.startsAt ??= null;
      base.expiresAt ??= null;
      base.maxDiscountCents ??= null;
    } else if (model === 'order') {
      base.deletedAt ??= null;
      base.cancelledAt ??= null;
      base.cancelReason ??= null;
      base.discountCents ??= 0;
      base.shippingCents ??= 0;
      base.taxCents ??= 0;
    } else if (model === 'review') {
      base.deletedAt ??= null;
      base.isApproved ??= true;
      base.isVerifiedPurchase ??= false;
    } else if (model === 'blogPost') {
      base.deletedAt ??= null;
      base.isPublished ??= false;
      base.publishedAt ??= null;
      base.tags ??= [];
      base.authorName ??= 'Nisha';
    } else if (model === 'address') {
      base.deletedAt ??= null;
      base.line2 ??= null;
      base.phoneEncrypted ??= null;
      base.isDefault ??= false;
    } else if (model === 'contactMessage') {
      base.status ??= 'NEW';
      base.resolvedAt ??= null;
    } else if (model === 'newsletter') {
      base.status ??= 'SUBSCRIBED';
      base.subscribedAt ??= now;
      base.unsubscribedAt ??= null;
    }

    return base;
  }

  private createDelegate(model: ModelName) {
    return {
      findUnique: async (args: { where: Row; include?: Row; select?: Row }) => {
        const match = this.data[model].find((r) => this.matchesWhere(model, r, args.where));
        return match ? this.projectRow(model, match, args) : null;
      },
      findUniqueOrThrow: async (args: { where: Row; include?: Row; select?: Row }) => {
        const match = this.data[model].find((r) => this.matchesWhere(model, r, args.where));
        if (!match) {
          throw new Error(`${model} record not found`);
        }
        return this.projectRow(model, match, args);
      },
      findFirst: async (args?: {
        where?: Row;
        orderBy?: Row | Row[];
        include?: Row;
        select?: Row;
      }) => {
        let rows = this.data[model].filter((r) => this.matchesWhere(model, r, args?.where));
        rows = this.sortRows(rows, args?.orderBy);
        const match = rows[0];
        return match ? this.projectRow(model, match, args) : null;
      },
      findMany: async (args?: {
        where?: Row;
        orderBy?: Row | Row[];
        skip?: number;
        take?: number;
        include?: Row;
        select?: Row;
      }) => {
        let rows = this.data[model].filter((r) => this.matchesWhere(model, r, args?.where));
        rows = this.sortRows(rows, args?.orderBy);
        const start = args?.skip ?? 0;
        const end = typeof args?.take === 'number' ? start + args.take : undefined;
        return rows.slice(start, end).map((r) => this.projectRow(model, r, args));
      },
      count: async (args?: { where?: Row }) => {
        return this.data[model].filter((r) => this.matchesWhere(model, r, args?.where)).length;
      },
      create: async (args: { data: Row; include?: Row; select?: Row }) => {
        const cleanData: Row = { ...args.data };
        const nestedCreates: Array<{ rel: string; fkField: string; items: Row[] }> = [];

        if (model === 'product' && cleanData.variants && typeof cleanData.variants === 'object') {
          const createArr = (cleanData.variants as { create?: Row[] }).create;
          if (Array.isArray(createArr)) {
            nestedCreates.push({ rel: 'variant', fkField: 'productId', items: createArr });
          }
          delete cleanData.variants;
        }
        if (model === 'order' && cleanData.items && typeof cleanData.items === 'object') {
          const createArr = (cleanData.items as { create?: Row[] }).create;
          if (Array.isArray(createArr)) {
            nestedCreates.push({ rel: 'orderItem', fkField: 'orderId', items: createArr });
          }
          delete cleanData.items;
        }

        const record = this.applyDefaultsForCreate(model, cleanData);
        this.data[model].push(record);

        for (const nested of nestedCreates) {
          const childModel = nested.rel as ModelName;
          for (const item of nested.items) {
            this.data[childModel].push(
              this.applyDefaultsForCreate(childModel, { ...item, [nested.fkField]: record.id }),
            );
          }
          this.persistModel(childModel);
        }

        this.persistModel(model);
        return this.projectRow(model, record, args);
      },
      update: async (args: { where: Row; data: Row; include?: Row; select?: Row }) => {
        const idx = this.data[model].findIndex((r) => this.matchesWhere(model, r, args.where));
        if (idx === -1) {
          throw new Error(`${model} record not found for update`);
        }
        const updated = this.applyUpdateFields(this.data[model][idx]!, args.data);
        this.data[model][idx] = updated;
        this.persistModel(model);
        return this.projectRow(model, updated, args);
      },
      updateMany: async (args: { where?: Row; data: Row }) => {
        let count = 0;
        this.data[model] = this.data[model].map((row) => {
          if (this.matchesWhere(model, row, args.where)) {
            count += 1;
            return this.applyUpdateFields(row, args.data);
          }
          return row;
        });
        if (count > 0) this.persistModel(model);
        return { count };
      },
      upsert: async (args: {
        where: Row;
        update: Row;
        create: Row;
        include?: Row;
        select?: Row;
      }) => {
        const idx = this.data[model].findIndex((r) => this.matchesWhere(model, r, args.where));
        if (idx !== -1) {
          const updated = this.applyUpdateFields(this.data[model][idx]!, args.update);
          this.data[model][idx] = updated;
          this.persistModel(model);
          return this.projectRow(model, updated, args);
        }
        const created = this.applyDefaultsForCreate(model, args.create);
        this.data[model].push(created);
        this.persistModel(model);
        return this.projectRow(model, created, args);
      },
      delete: async (args: { where: Row }) => {
        const idx = this.data[model].findIndex((r) => this.matchesWhere(model, r, args.where));
        if (idx === -1) {
          throw new Error(`${model} record not found for delete`);
        }
        const [removed] = this.data[model].splice(idx, 1);
        this.persistModel(model);
        return cloneRow(removed!);
      },
      deleteMany: async (args?: { where?: Row }) => {
        const before = this.data[model].length;
        this.data[model] = this.data[model].filter(
          (r) => !this.matchesWhere(model, r, args?.where),
        );
        const count = before - this.data[model].length;
        if (count > 0) this.persistModel(model);
        return { count };
      },
      aggregate: async (args: {
        where?: Row;
        _sum?: Record<string, boolean>;
        _avg?: Record<string, boolean>;
        _count?: Record<string, boolean> | boolean;
      }) => {
        const rows = this.data[model].filter((r) => this.matchesWhere(model, r, args.where));
        const res: Row = {};
        if (args._sum) {
          const sumObj: Row = {};
          for (const field of Object.keys(args._sum)) {
            sumObj[field] = rows.reduce((acc, r) => acc + Number(r[field] ?? 0), 0);
          }
          res._sum = sumObj;
        }
        if (args._avg) {
          const avgObj: Row = {};
          for (const field of Object.keys(args._avg)) {
            avgObj[field] =
              rows.length > 0
                ? rows.reduce((acc, r) => acc + Number(r[field] ?? 0), 0) / rows.length
                : null;
          }
          res._avg = avgObj;
        }
        if (args._count) {
          if (args._count === true) {
            res._count = rows.length;
          } else {
            const countObj: Row = {};
            for (const field of Object.keys(args._count)) {
              countObj[field] = rows.length;
            }
            res._count = countObj;
          }
        }
        return res;
      },
      groupBy: async (args: {
        by: string[];
        where?: Row;
        _sum?: Record<string, boolean>;
        _count?: Record<string, boolean>;
        orderBy?: Row;
        take?: number;
      }) => {
        const rows = this.data[model].filter((r) => this.matchesWhere(model, r, args.where));
        const buckets = new Map<string, Row[]>();
        for (const r of rows) {
          const key = JSON.stringify(args.by.map((f) => r[f]));
          const list = buckets.get(key) ?? [];
          list.push(r);
          buckets.set(key, list);
        }
        const grouped: Row[] = [];
        for (const bucketRows of buckets.values()) {
          const entry: Row = {};
          const sample = bucketRows[0]!;
          for (const f of args.by) {
            entry[f] = sample[f];
          }
          if (args._sum) {
            const s: Row = {};
            for (const f of Object.keys(args._sum)) {
              s[f] = bucketRows.reduce((acc, r) => acc + Number(r[f] ?? 0), 0);
            }
            entry._sum = s;
          }
          if (args._count) {
            const c: Row = {};
            for (const f of Object.keys(args._count)) {
              c[f] = bucketRows.length;
            }
            entry._count = c;
          }
          grouped.push(entry);
        }
        if (args.orderBy?._sum && typeof args.orderBy._sum === 'object') {
          const sumOrder = args.orderBy._sum as Record<string, string>;
          const [sortField, sortDir] = Object.entries(sumOrder)[0] ?? [];
          if (sortField) {
            grouped.sort((a, b) => {
              const av = Number((a._sum as Row | undefined)?.[sortField] ?? 0);
              const bv = Number((b._sum as Row | undefined)?.[sortField] ?? 0);
              return sortDir === 'desc' ? bv - av : av - bv;
            });
          }
        }
        return typeof args.take === 'number' ? grouped.slice(0, args.take) : grouped;
      },
    };
  }

  close(): void {
    try {
      this.db.close();
    } catch {
      // Ignore already-closed SQLite handle on teardown
    }
  }
}
