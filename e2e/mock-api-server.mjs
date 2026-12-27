import http from 'node:http';
import crypto from 'node:crypto';
import { URL } from 'node:url';

const PORT = Number(process.env.MOCK_API_PORT || 4100);
const APP_ORIGIN = process.env.E2E_APP_ORIGIN || 'http://localhost:3100';
let latestOrdersMeta = {
  available: false,
  updatedAt: null,
  orderCount: 0,
  latestOrderNumber: null,
  fileName: 'sunbun-orders-bookings-latest.xlsx',
};
let mockWebhooks = { discordUrl: null, customUrl: null };

const SEED_CATEGORIES = [
  { id: 'cat-daily', name: 'Daily Face SPF', slug: 'daily-face-spf', description: 'Featherlight daily SPF', productCount: 1 },
  { id: 'cat-mineral', name: 'Mineral & Sensitive', slug: 'mineral-sensitive', description: '100% zinc oxide care', productCount: 2 },
  { id: 'cat-gel', name: 'Mists, Gels & Sticks', slug: 'hydration-mist-gel', description: 'Invisible touch-ups', productCount: 2 },
  { id: 'cat-sport', name: 'Sport & Body Water Resistant', slug: 'sport-water-resistant', description: '80m active shields', productCount: 2 },
  { id: 'cat-tinted', name: 'Tinted Glow & Balm SPF', slug: 'tinted-balm-glow', description: 'Lip & cheek SPF', productCount: 1 },
];

const SEED_PRODUCTS = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    slug: 'cloud-dew-daily-fluid-spf-50',
    name: 'Cloud Dew Daily Fluid SPF 50+',
    subtitle: 'Weightless invisible milk with Niacinamide & Hyaluronic Acid',
    description: 'Featherweight broad-spectrum UVA/UVB daily fluid with niacinamide and squalane.',
    spf: 50,
    paRating: 'PA++++',
    skinTypes: ['ALL', 'COMBINATION', 'OILY'],
    formulation: 'HYBRID',
    isWaterResistant: true,
    waterResistanceMinutes: 40,
    isFeatured: true,
    isBestseller: true,
    badge: 'Bestseller',
    imageUrls: ['/images/products/cloud-dew-fluid.jpg'],
    keyIngredients: ['Niacinamide 2%', 'Sodium Hyaluronate', 'Panthenol', 'Uvinul A Plus'],
    fullIngredients: 'Aqua, Dibutyl Adipate, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Ethylhexyl Triazone, Niacinamide, Glycerin, Sodium Hyaluronate, Panthenol, Tocopherol.',
    howToUse: 'Apply two finger-lengths evenly over face and neck 15 minutes before sun exposure. Reapply every 2 hours.',
    averageRating: 4.9,
    reviewCount: 42,
    category: { id: 'cat-daily', name: 'Daily Face SPF', slug: 'daily-face-spf' },
    minPriceCents: 2600,
    variants: [
      { id: '22222222-2222-4222-8222-222222222101', sku: 'SB-CD-50', label: '50 ml Daily', sizeMl: 50, priceCents: 2600, compareAtPriceCents: 3000, stock: 140, inStock: true, isDefault: true },
      { id: '22222222-2222-4222-8222-222222222102', sku: 'SB-CD-100', label: '100 ml Value', sizeMl: 100, priceCents: 4400, compareAtPriceCents: 5000, stock: 75, inStock: true, isDefault: false },
    ],
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    slug: 'petal-veil-mineral-tint-spf-30',
    name: 'Petal Veil Mineral Tint SPF 30',
    subtitle: 'Non-nano Zinc Oxide with Rose Squalane & Chamomile',
    description: 'Cushiony 100% mineral emulsion infused with a whisper-sheer rosy-peach tint.',
    spf: 30,
    paRating: 'PA+++',
    skinTypes: ['SENSITIVE', 'DRY', 'ALL'],
    formulation: 'MINERAL',
    isWaterResistant: false,
    isFeatured: true,
    isBestseller: true,
    badge: 'Sensitive Pick',
    imageUrls: ['/images/products/petal-veil-tint.jpg'],
    keyIngredients: ['Non-Nano Zinc Oxide 16%', 'Plant Squalane', 'Bisabolol', 'Chamomile'],
    fullIngredients: 'Aqua, Zinc Oxide (Non-Nano), Squalane, Caprylic/Capric Triglyceride, Chamomilla Recutita Flower Extract, Bisabolol, Iron Oxides, Tocopherol.',
    howToUse: 'Press gently onto moisturized skin as the final morning step.',
    averageRating: 4.8,
    reviewCount: 28,
    category: { id: 'cat-mineral', name: 'Mineral & Sensitive', slug: 'mineral-sensitive' },
    minPriceCents: 2800,
    variants: [
      { id: '22222222-2222-4222-8222-222222222201', sku: 'SB-PV-40', label: '40 ml Tube', sizeMl: 40, priceCents: 2800, compareAtPriceCents: null, stock: 95, inStock: true, isDefault: true },
    ],
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    slug: 'sky-mist-invisible-gel-spf-50',
    name: 'Sky Mist Invisible Gel SPF 50',
    subtitle: 'Cooling Centella & Green Tea oil-control water gel',
    description: 'Refreshing SPF 50 water gel crafted for humid days and shine-prone skin.',
    spf: 50,
    paRating: 'PA++++',
    skinTypes: ['OILY', 'ACNE_PRONE', 'COMBINATION'],
    formulation: 'CHEMICAL',
    isWaterResistant: false,
    isFeatured: true,
    isBestseller: true,
    badge: 'Zero Cast',
    imageUrls: ['/images/products/sky-mist-gel.jpg'],
    keyIngredients: ['Centella Asiatica', 'Green Tea EGCG', 'Zinc PCA', 'Tinosorb S'],
    fullIngredients: 'Aqua, Propanediol, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Ethylhexyl Salicylate, Centella Asiatica Extract, Camellia Sinensis Leaf Extract, Zinc PCA.',
    howToUse: 'Smooth evenly over clean skin after serum or light moisturizer.',
    averageRating: 4.7,
    reviewCount: 19,
    category: { id: 'cat-gel', name: 'Mists, Gels & Sticks', slug: 'hydration-mist-gel' },
    minPriceCents: 2400,
    variants: [
      { id: '22222222-2222-4222-8222-222222222301', sku: 'SB-SM-50', label: '50 ml Pump', sizeMl: 50, priceCents: 2400, compareAtPriceCents: null, stock: 160, inStock: true, isDefault: true },
    ],
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    slug: 'aqua-splash-sport-lotion-spf-50',
    name: 'Aqua Splash Sport Lotion SPF 50+',
    subtitle: '80-minute sweat & ocean-ready broad-spectrum body shield',
    description: 'Engineered to stay put through swims and runs without stinging eyes.',
    spf: 50,
    paRating: 'PA++++',
    skinTypes: ['ALL', 'COMBINATION'],
    formulation: 'HYBRID',
    isWaterResistant: true,
    waterResistanceMinutes: 80,
    isFeatured: false,
    isBestseller: true,
    badge: '80m Water Resistant',
    imageUrls: ['/images/products/aqua-splash-sport.jpg'],
    keyIngredients: ['Aloe Barbadensis', 'Vitamin E', 'Ectoin'],
    fullIngredients: 'Aqua, C12-15 Alkyl Benzoate, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Aloe Barbadensis Leaf Juice, Ectoin, Tocopheryl Acetate, Titanium Dioxide.',
    howToUse: 'Apply liberally 20 minutes before water activity; reapply every 80 minutes.',
    averageRating: 4.8,
    reviewCount: 22,
    category: { id: 'cat-sport', name: 'Sport & Body Water Resistant', slug: 'sport-water-resistant' },
    minPriceCents: 3200,
    variants: [
      { id: '22222222-2222-4222-8222-222222222401', sku: 'SB-AS-150', label: '150 ml Body', sizeMl: 150, priceCents: 3200, compareAtPriceCents: 3600, stock: 120, inStock: true, isDefault: true },
    ],
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    slug: 'velvet-cloud-barrier-cream-spf-30',
    name: 'Velvet Cloud Barrier Cream SPF 30',
    subtitle: 'Whipped Ceramide NP & Colloidal Oat mineral moisturizer',
    description: 'Rich yet airy two-in-one day cream and mineral sunscreen for dry or winter skin.',
    spf: 30,
    paRating: 'PA+++',
    skinTypes: ['DRY', 'SENSITIVE'],
    formulation: 'MINERAL',
    isWaterResistant: false,
    isFeatured: false,
    isBestseller: false,
    badge: 'Barrier Care',
    imageUrls: ['/images/products/velvet-cloud-cream.jpg'],
    keyIngredients: ['Ceramide NP', 'Colloidal Oatmeal', 'Zinc Oxide 14%'],
    fullIngredients: 'Aqua, Zinc Oxide, Avena Sativa Kernel Flour, Ceramide NP, Butyrospermum Parkii Butter Esters, Glycerin.',
    howToUse: 'Apply as your morning moisturizer and mineral UV shield.',
    averageRating: 4.9,
    reviewCount: 14,
    category: { id: 'cat-mineral', name: 'Mineral & Sensitive', slug: 'mineral-sensitive' },
    minPriceCents: 2900,
    variants: [
      { id: '22222222-2222-4222-8222-222222222501', sku: 'SB-VC-50', label: '50 ml Jar', sizeMl: 50, priceCents: 2900, compareAtPriceCents: null, stock: 85, inStock: true, isDefault: true },
    ],
  },
  {
    id: '11111111-1111-4111-8111-111111111106',
    slug: 'breeze-matte-pore-blur-stick-spf-50',
    name: 'Breeze Matte Pore-Blur Stick SPF 50',
    subtitle: 'On-the-go silky reapplication stick over bare skin or makeup',
    description: 'Pocket-friendly sun stick with micro-spherical silica for midday reapplication.',
    spf: 50,
    paRating: 'PA++++',
    skinTypes: ['OILY', 'COMBINATION', 'ALL'],
    formulation: 'CHEMICAL',
    isWaterResistant: true,
    waterResistanceMinutes: 40,
    isFeatured: true,
    isBestseller: false,
    badge: 'Makeup Friendly',
    imageUrls: ['/images/products/breeze-matte-stick.jpg'],
    keyIngredients: ['Licorice Root Extract', 'Silica Microspheres', 'Uvinul T 150'],
    fullIngredients: 'Coco-Caprylate/Caprate, Synthetic Wax, Silica, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Ethylhexyl Triazone, Glycyrrhiza Glabra Root Extract.',
    howToUse: 'Swipe 3-4 passes across face every 2 hours.',
    averageRating: 4.6,
    reviewCount: 11,
    category: { id: 'cat-gel', name: 'Mists, Gels & Sticks', slug: 'hydration-mist-gel' },
    minPriceCents: 2200,
    variants: [
      { id: '22222222-2222-4222-8222-222222222601', sku: 'SB-BM-22', label: '22 g Stick', sizeMl: 22, priceCents: 2200, compareAtPriceCents: null, stock: 130, inStock: true, isDefault: true },
    ],
  },
  {
    id: '11111111-1111-4111-8111-111111111107',
    slug: 'morning-glow-lip-cheek-balm-spf-15',
    name: 'Morning Glow Lip & Cheek Balm SPF 15',
    subtitle: 'Peptide & Vitamin C sheer pink butter balm with UV defense',
    description: 'Pocket cushion balm shielding lips and cheeks from daily UV exposure.',
    spf: 15,
    paRating: 'PA++',
    skinTypes: ['ALL', 'DRY'],
    formulation: 'HYBRID',
    isWaterResistant: false,
    isFeatured: false,
    isBestseller: false,
    badge: 'New',
    imageUrls: ['/images/products/morning-glow-balm.jpg'],
    keyIngredients: ['Tripeptide-1', 'Tetrahexyldecyl Ascorbate', 'Shea Butter', 'Tinosorb S'],
    fullIngredients: 'Ricinus Communis Seed Oil, Butyrospermum Parkii Butter, Simmondsia Chinensis Esters, Zinc Oxide, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Palmitoyl Tripeptide-1.',
    howToUse: 'Dab onto lips and cheeks outdoors; reapply after eating or drinking.',
    averageRating: 4.8,
    reviewCount: 9,
    category: { id: 'cat-tinted', name: 'Tinted Glow & Balm SPF', slug: 'tinted-balm-glow' },
    minPriceCents: 1500,
    variants: [
      { id: '22222222-2222-4222-8222-222222222701', sku: 'SB-MG-15', label: '15 ml Tube', sizeMl: 15, priceCents: 1500, compareAtPriceCents: null, stock: 200, inStock: true, isDefault: true },
    ],
  },
  {
    id: '11111111-1111-4111-8111-111111111108',
    slug: 'baby-sky-gentle-pure-shield-spf-50',
    name: 'Baby Sky Gentle Pure Shield SPF 50',
    subtitle: 'Pediatrician-inspired 100% mineral lotion with Calendula',
    description: 'Fragrance-free, 80-minute water-resistant 100% mineral shield for sensitive skin.',
    spf: 50,
    paRating: 'PA++++',
    skinTypes: ['SENSITIVE', 'ACNE_PRONE', 'ALL'],
    formulation: 'MINERAL',
    isWaterResistant: true,
    waterResistanceMinutes: 80,
    isFeatured: false,
    isBestseller: false,
    badge: 'Ultra Gentle',
    imageUrls: ['/images/products/baby-sky-shield.jpg'],
    keyIngredients: ['Non-Nano Zinc Oxide 20%', 'Calendula Officinalis', 'Bisabolol'],
    fullIngredients: 'Aqua, Zinc Oxide (Non-Nano), Caprylic/Capric Triglyceride, Glycerin, Calendula Officinalis Flower Extract, Bisabolol.',
    howToUse: 'Apply generously 15 minutes before sun exposure; reapply every 80 minutes of swimming.',
    averageRating: 5.0,
    reviewCount: 16,
    category: { id: 'cat-sport', name: 'Sport & Body Water Resistant', slug: 'sport-water-resistant' },
    minPriceCents: 2700,
    variants: [
      { id: '22222222-2222-4222-8222-222222222801', sku: 'SB-BS-100', label: '100 ml Bottle', sizeMl: 100, priceCents: 2700, compareAtPriceCents: null, stock: 90, inStock: true, isDefault: true },
    ],
  },
];

const SEED_BLOG_POSTS = [
  {
    id: 'blog-1',
    slug: 'how-much-sunscreen-do-you-really-need',
    title: 'The Two-Finger Rule: How Much Sunscreen Do You Really Need?',
    excerpt: 'Measure daily face & neck coverage accurately at 2 mg/cm2.',
    contentHtml: '<p>Clinical SPF ratings are measured at <strong>2 mg per square centimeter</strong> of skin. Two finger-lengths cover face and neck evenly.</p>',
    authorName: 'Nisha',
    tags: ['SPF Basics', 'Daily Routine'],
    readTimeMinutes: 4,
    publishedAt: '2026-01-10T00:00:00.000Z',
  },
  {
    id: 'blog-2',
    slug: 'mineral-vs-chemical-vs-hybrid-sunscreen-guide',
    title: 'Mineral, Chemical, or Hybrid: Choosing Your Best Sunbun Match',
    excerpt: 'Compare UV filter families and textures by skin type.',
    contentHtml: '<p><strong>Mineral filters</strong> suit reactive skin while <strong>hybrid/modern chemical filters</strong> offer zero white cast.</p>',
    authorName: 'Nisha',
    tags: ['Ingredients', 'Skin Types'],
    readTimeMinutes: 5,
    publishedAt: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'blog-3',
    slug: 'understanding-spf-pa-and-broad-spectrum-uv-science',
    title: 'SPF vs. PA++++ Decoded: How UVA and UVB Protection Really Work',
    excerpt: 'Why UVB burns and UVA ages skin through glass.',
    contentHtml: '<p><strong>SPF 30</strong> blocks ~97% of UVB and <strong>SPF 50</strong> ~98%, while <strong>PA++++</strong> marks high UVA PPD defense.</p>',
    authorName: 'Nisha',
    tags: ['UV Science', 'PA++++'],
    readTimeMinutes: 5,
    publishedAt: '2026-01-20T00:00:00.000Z',
  },
  {
    id: 'blog-4',
    slug: 'sunscreen-shelf-life-pregnancy-and-reef-safe-guide',
    title: 'Shelf Life, Reef Safety & Sensitive Care: 5 Essentials Before You Apply',
    excerpt: 'Store below 30 C, honor 12M PAO, and skip oxybenzone/octinoxate.',
    contentHtml: '<p>Store below 30 C and finish opened tubes within <strong>12 months (12M PAO)</strong>.</p>',
    authorName: 'Nisha',
    tags: ['Reef Conscious', 'Storage'],
    readTimeMinutes: 4,
    publishedAt: '2026-01-25T00:00:00.000Z',
  },
];

// In-memory state for E2E flows
const users = new Map();
const sessions = new Map();
const carts = new Map();
const orders = new Map();
const auditLogs = [];

function seedAdminUser() {
  const adminId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  users.set(adminId, {
    id: adminId,
    email: 'admin@sunbun.example',
    fullName: 'Nisha Admin',
    password: 'AdminGlow!2026',
    role: 'ADMIN',
    emailVerified: true,
    totpEnabled: true,
    consentMarketing: false,
    createdAt: new Date().toISOString(),
  });

  const customerId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  users.set(customerId, {
    id: customerId,
    email: 'customer@sunbun.example',
    fullName: 'Maya Customer',
    password: 'SunbunGlow!2026',
    role: 'CUSTOMER',
    emailVerified: true,
    totpEnabled: false,
    consentMarketing: true,
    createdAt: new Date().toISOString(),
  });
}
seedAdminUser();

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        resolve({});
      }
    });
  });
}

function computeCartDto(items) {
  let subtotalCents = 0;
  let itemCount = 0;
  const detailed = items.map((entry) => {
    const prod = SEED_PRODUCTS.find((p) => p.variants.some((v) => v.id === entry.variantId));
    const variant = prod.variants.find((v) => v.id === entry.variantId);
    const lineTotalCents = variant.priceCents * entry.quantity;
    subtotalCents += lineTotalCents;
    itemCount += entry.quantity;
    return {
      id: entry.id,
      productId: prod.id,
      productSlug: prod.slug,
      productName: prod.name,
      variantId: variant.id,
      variantLabel: variant.label,
      sizeMl: variant.sizeMl,
      sku: variant.sku,
      unitPriceCents: variant.priceCents,
      quantity: entry.quantity,
      lineTotalCents,
      stock: variant.stock,
      imageUrl: prod.imageUrls[0],
    };
  });
  const shipping = subtotalCents === 0 || subtotalCents >= 5000 ? 0 : 599;
  const tax = Math.round((subtotalCents * 800) / 10000);
  return {
    id: 'cart-e2e',
    items: detailed,
    itemCount,
    subtotalCents,
    estimatedShippingCents: shipping,
    estimatedTaxCents: tax,
    estimatedTotalCents: subtotalCents + shipping + tax,
    freeShippingThresholdCents: 5000,
    freeShippingRemainingCents: Math.max(0, 5000 - subtotalCents),
  };
}

function sendJson(res, status, body, cookies = []) {
  const origin = APP_ORIGIN;
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, X-CSRF-Token, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  };
  if (cookies.length > 0) {
    headers['Set-Cookie'] = cookies;
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

function getCartKey(cookies) {
  const sess = cookies.sunbun_access ? sessions.get(cookies.sunbun_access) : null;
  if (sess) return `user:${sess.id}`;
  return `guest:${cookies.sunbun_cart || 'default'}`;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': APP_ORIGIN,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Content-Type, X-CSRF-Token, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    });
    return res.end();
  }

  const parsed = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const path = parsed.pathname.replace(/^\/api\/v1/, '') || '/';
  const cookies = parseCookies(req);
  const currentUser = cookies.sunbun_access ? sessions.get(cookies.sunbun_access) ?? null : null;

  if (req.method === 'GET' && path === '/auth/providers') { return sendJson(res, 200, { success: true, data: { googleEnabled: false, turnstileEnabled: false, databaseEngine: 'sqlite-local' } }); }
  if (req.method === 'GET' && path === '/health') { return sendJson(res, 200, { success: true, data: { status: 'ok', checks: { database: 'up', databaseEngine: 'sqlite-local', redis: 'up' } } }); }

  if (req.method === 'GET' && path === '/auth/csrf') {
    const token = 'csrf.' + crypto.randomBytes(12).toString('hex');
    return sendJson(res, 200, { success: true, data: { csrfToken: token } }, [`sunbun_csrf=${token}; Path=/; SameSite=Strict`]);
  }

  if (req.method === 'POST' && path === '/auth/register') {
    const body = await readJsonBody(req);
    const id = crypto.randomUUID();
    const user = {
      id,
      email: String(body.email).toLowerCase(),
      fullName: body.fullName,
      password: body.password,
      role: 'CUSTOMER',
      emailVerified: false,
      totpEnabled: false,
      consentMarketing: Boolean(body.consentMarketing),
      createdAt: new Date().toISOString(),
    };
    users.set(id, user);
    const tok = crypto.randomUUID();
    const csrf = 'csrf.' + crypto.randomBytes(12).toString('hex');
    sessions.set(tok, user);
    return sendJson(
      res,
      201,
      { success: true, data: { requiresTwoFactor: false, user, csrfToken: csrf } },
      [
        `sunbun_access=${tok}; HttpOnly; Path=/; SameSite=Strict`,
        `sunbun_csrf=${csrf}; Path=/; SameSite=Strict`,
      ],
    );
  }

  if (req.method === 'POST' && path === '/auth/login') {
    const body = await readJsonBody(req);
    const found = Array.from(users.values()).find(
      (u) => u.email === String(body.email || '').toLowerCase() && u.password === body.password,
    );
    if (!found) {
      return sendJson(res, 401, { success: false, statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' });
    }
    const tok = crypto.randomUUID();
    const csrf = 'csrf.' + crypto.randomBytes(12).toString('hex');
    sessions.set(tok, found);
    return sendJson(
      res,
      200,
      { success: true, data: { requiresTwoFactor: false, user: found, csrfToken: csrf } },
      [
        `sunbun_access=${tok}; HttpOnly; Path=/; SameSite=Strict`,
        `sunbun_csrf=${csrf}; Path=/; SameSite=Strict`,
      ],
    );
  }

  if (req.method === 'GET' && path === '/auth/me') {
    if (!currentUser) return sendJson(res, 401, { success: false, code: 'UNAUTHORIZED', message: 'Not signed in' });
    return sendJson(res, 200, { success: true, data: currentUser });
  }

  if (req.method === 'GET' && path === '/auth/admin-setup/status') {
    return sendJson(res, 200, {
      success: true,
      data: { setupRequired: false, ownerEmail: 'admin@sunbun.example', adminTwoFactorRequired: true },
    });
  }
  if (req.method === 'GET' && path === '/auth/session') {
    return sendJson(res, 200, {
      success: true,
      data: {
        authenticated: Boolean(currentUser),
        user: currentUser || null,
        canRefresh: false,
        adminTwoFactorRequired: true,
      },
    });
  }
  if (req.method === 'POST' && path === '/auth/refresh') {
    if (!currentUser) return sendJson(res, 401, { success: false, code: 'INVALID_REFRESH_TOKEN', message: 'No active session' });
    return sendJson(res, 200, { success: true, data: { requiresTwoFactor: false, user: currentUser, csrfToken: cookies.sunbun_csrf || '' } });
  }

  if (req.method === 'POST' && path === '/auth/logout') {
    if (cookies.sunbun_access) sessions.delete(cookies.sunbun_access);
    return sendJson(res, 200, { success: true, data: {} }, ['sunbun_access=; Max-Age=0; Path=/']);
  }

  if (req.method === 'GET' && path === '/categories') {
    return sendJson(res, 200, { success: true, data: SEED_CATEGORIES });
  }

  if (req.method === 'GET' && path === '/products') {
    let items = [...SEED_PRODUCTS];
    const q = (parsed.searchParams.get('q') || '').trim().toLowerCase();
    const spf = parsed.searchParams.get('spf');
    const formulation = parsed.searchParams.get('formulation');
    const skinType = parsed.searchParams.get('skinType');
    if (q) items = items.filter((p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q));
    if (spf) items = items.filter((p) => String(p.spf) === spf);
    if (formulation) items = items.filter((p) => p.formulation === formulation);
    if (skinType) items = items.filter((p) => p.skinTypes.includes(skinType) || p.skinTypes.includes('ALL'));
    return sendJson(res, 200, {
      success: true,
      data: {
        items,
        pagination: { page: 1, limit: 12, total: items.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
      },
    });
  }

  const productDetailMatch = path.match(/^\/products\/([^/]+)$/);
  if (req.method === 'GET' && productDetailMatch) {
    const slug = decodeURIComponent(productDetailMatch[1]);
    const prod = SEED_PRODUCTS.find((p) => p.slug === slug || p.id === slug);
    if (!prod) return sendJson(res, 404, { success: false, code: 'NOT_FOUND', message: 'Product not found' });
    return sendJson(res, 200, { success: true, data: prod });
  }

  if (req.method === 'GET' && /^\/products\/[^/]+\/reviews$/.test(path)) {
    return sendJson(res, 200, {
      success: true,
      data: { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false } },
    });
  }

  if (req.method === 'GET' && path === '/cart') {
    const key = getCartKey(cookies);
    const items = carts.get(key) || [];
    return sendJson(res, 200, { success: true, data: computeCartDto(items) });
  }

  if (req.method === 'POST' && path === '/cart/merge') {
    const guestKey = `guest:${cookies.sunbun_cart || 'default'}`;
    if (currentUser) {
      const userKey = `user:${currentUser.id}`;
      const guestItems = carts.get(guestKey) || [];
      const userItems = carts.get(userKey) || [];
      for (const gi of guestItems) {
        const existing = userItems.find((u) => u.variantId === gi.variantId);
        if (existing) existing.quantity += gi.quantity;
        else userItems.push({ ...gi });
      }
      carts.set(userKey, userItems);
      carts.delete(guestKey);
    }
    return sendJson(res, 200, { success: true, data: computeCartDto(carts.get(getCartKey(cookies)) || []) });
  }

  if (req.method === 'POST' && path === '/cart/items') {
    const body = await readJsonBody(req);
    const guestId = cookies.sunbun_cart || crypto.randomUUID();
    const key = currentUser ? `user:${currentUser.id}` : `guest:${guestId}`;
    const items = carts.get(key) || [];
    const existing = items.find((i) => i.variantId === body.variantId);
    if (existing) existing.quantity += Number(body.quantity || 1);
    else items.push({ id: crypto.randomUUID(), variantId: body.variantId, quantity: Number(body.quantity || 1) });
    carts.set(key, items);
    const setCookies = !currentUser && !cookies.sunbun_cart ? [`sunbun_cart=${guestId}; HttpOnly; Path=/; SameSite=Strict`] : [];
    return sendJson(res, 201, { success: true, data: computeCartDto(items) }, setCookies);
  }

  const cartItemMatch = path.match(/^\/cart\/items\/([^/]+)$/);
  if (cartItemMatch && req.method === 'PATCH') {
    const body = await readJsonBody(req);
    const key = getCartKey(cookies);
    const items = carts.get(key) || [];
    const idx = items.findIndex((i) => i.id === cartItemMatch[1]);
    if (idx !== -1) {
      if (Number(body.quantity) <= 0) items.splice(idx, 1);
      else items[idx].quantity = Number(body.quantity);
    }
    carts.set(key, items);
    return sendJson(res, 200, { success: true, data: computeCartDto(items) });
  }

  if (req.method === 'GET' && path === '/users/me') {
    if (!currentUser) return sendJson(res, 401, { success: false, code: 'UNAUTHORIZED', message: 'Sign in required' });
    return sendJson(res, 200, {
      success: true,
      data: { ...currentUser, phone: null, consentDpdpAcceptedAt: currentUser.createdAt },
    });
  }

  if (req.method === 'GET' && path === '/users/me/export.xlsx') { if (!currentUser) return sendJson(res, 401, { success: false, code: 'UNAUTHORIZED', message: 'Sign in required' }); res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="sunbun-my-data.xlsx"' }); return res.end(Buffer.from('PK\x03\x04e2e-xlsx-stub')); }
  if (req.method === 'GET' && path === '/users/me/addresses') {
    return sendJson(res, 200, { success: true, data: [] });
  }

  if (req.method === 'POST' && path === '/coupons/validate') {
    const body = await readJsonBody(req);
    const cart = computeCartDto(carts.get(getCartKey(cookies)) || []);
    if (String(body.code).toUpperCase() !== 'SUNBUN15') {
      return sendJson(res, 400, { success: false, code: 'INVALID_COUPON', message: 'Invalid coupon code' });
    }
    const discountCents = Math.round(cart.subtotalCents * 0.15);
    const taxable = cart.subtotalCents - discountCents;
    const shippingCents = taxable >= 5000 ? 0 : 599;
    const taxCents = Math.round((taxable * 800) / 10000);
    return sendJson(res, 200, {
      success: true,
      data: {
        valid: true,
        code: 'SUNBUN15',
        discountType: 'PERCENTAGE',
        discountValue: 15,
        subtotalCents: cart.subtotalCents,
        discountCents,
        shippingCents,
        taxCents,
        totalCents: taxable + shippingCents + taxCents,
      },
    });
  }

  if (req.method === 'GET' && path === '/orders') {
    const userOrders = currentUser ? Array.from(orders.values()).filter((o) => o.userId === currentUser.id) : [];
    return sendJson(res, 200, {
      success: true,
      data: { items: userOrders, pagination: { page: 1, limit: 20, total: userOrders.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false } },
    });
  }

  const orderDetailMatch = path.match(/^\/orders\/([^/]+)$/);
  if (req.method === 'GET' && orderDetailMatch) {
    if (!currentUser) return sendJson(res, 401, { success: false, code: 'UNAUTHORIZED', message: 'Sign in required' });
    const foundOrder = orders.get(orderDetailMatch[1]);
    if (!foundOrder || foundOrder.userId !== currentUser.id) {
      return sendJson(res, 404, { success: false, code: 'NOT_FOUND', message: 'Order not found' });
    }
    return sendJson(res, 200, { success: true, data: foundOrder });
  }

  if (req.method === 'POST' && path === '/orders') {
    if (!currentUser) return sendJson(res, 401, { success: false, code: 'UNAUTHORIZED', message: 'Sign in required' });
    const body = await readJsonBody(req);
    const key = getCartKey(cookies);
    const cart = computeCartDto(carts.get(key) || []);
    const orderId = crypto.randomUUID();
    const order = {
      id: orderId,
      orderNumber: 'SB-2026-E2E01',
      userId: currentUser.id,
      status: 'PENDING',
      currency: 'usd',
      subtotalCents: cart.subtotalCents,
      discountCents: body.couponCode === 'SUNBUN15' ? Math.round(cart.subtotalCents * 0.15) : 0,
      shippingCents: cart.estimatedShippingCents,
      taxCents: cart.estimatedTaxCents,
      totalCents: cart.estimatedTotalCents,
      couponCode: body.couponCode || null,
      shippingAddress: body.shippingAddress || {},
      notes: body.notes || null,
      paymentStatus: 'INITIATED',
      cancelledAt: null,
      cancelReason: null,
      createdAt: new Date().toISOString(),
      items: cart.items.map((i) => ({
        id: i.id,
        productId: i.productId,
        variantId: i.variantId,
        productName: i.productName,
        variantLabel: i.variantLabel,
        sku: i.sku,
        unitPriceCents: i.unitPriceCents,
        quantity: i.quantity,
        totalPriceCents: i.lineTotalCents,
      })),
    };
    orders.set(orderId, order);
    carts.set(key, []);
    latestOrdersMeta = {
      available: true,
      updatedAt: new Date().toISOString(),
      orderCount: orders.size,
      latestOrderNumber: order.orderNumber,
      fileName: 'sunbun-orders-bookings-latest.xlsx',
    };
    return sendJson(res, 201, { success: true, data: order });
  }

  if (req.method === 'POST' && path === '/payments/checkout-session') {
    const body = await readJsonBody(req);
    return sendJson(res, 201, {
      success: true,
      data: {
        orderId: body.orderId,
        orderNumber: 'SB-2026-E2E01',
        sessionId: 'cs_test_e2e_sunbun',
        checkoutUrl: `${APP_ORIGIN}/checkout/success?session_id=cs_test_e2e_sunbun&order=${body.orderId}`,
      },
    });
  }

  if (req.method === 'GET' && path === '/blog') {
    const q = (parsed.searchParams.get('q') || '').trim().toLowerCase();
    const items = q
      ? SEED_BLOG_POSTS.filter((p) => p.title.toLowerCase().includes(q) || p.excerpt.toLowerCase().includes(q))
      : SEED_BLOG_POSTS;
    return sendJson(res, 200, { success: true, data: { items, pagination: { page: 1, limit: 12, total: items.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false } } });
  }

  const blogSlugMatch = path.match(/^\/blog\/([^/]+)$/);
  if (req.method === 'GET' && blogSlugMatch) {
    const slug = decodeURIComponent(blogSlugMatch[1]);
    const post = SEED_BLOG_POSTS.find((p) => p.slug === slug);
    if (!post) return sendJson(res, 404, { success: false, code: 'NOT_FOUND', message: 'Article not found' });
    return sendJson(res, 200, { success: true, data: post });
  }

  // Admin endpoints (require ADMIN + totpEnabled)
  if (path.startsWith('/admin/')) {
    if (!currentUser || currentUser.role !== 'ADMIN' || !currentUser.totpEnabled) {
      return sendJson(res, 403, { success: false, code: 'FORBIDDEN', message: 'Admin + 2FA required' });
    }
    if (req.method === 'GET' && path === '/admin/analytics') {
      return sendJson(res, 200, {
        success: true,
        data: {
          totalRevenueCents: 185000,
          revenueLast30DaysCents: 74200,
          totalOrders: orders.size + 14,
          ordersByStatus: { PAID: 10, SHIPPED: 4 },
          totalCustomers: users.size,
          activeProducts: SEED_PRODUCTS.length,
          lowStockVariants: [{ id: SEED_PRODUCTS[4].variants[0].id, sku: 'SB-VC-50', label: '50 ml Jar', stock: SEED_PRODUCTS[4].variants[0].stock, productName: SEED_PRODUCTS[4].name }],
          topProducts: [{ productId: SEED_PRODUCTS[0].id, productName: SEED_PRODUCTS[0].name, unitsSold: 38, revenueCents: 98800 }],
        },
      });
    }
    if (req.method === 'GET' && path === '/admin/products') {
      return sendJson(res, 200, { success: true, data: { items: SEED_PRODUCTS, pagination: { page: 1, limit: 50, total: SEED_PRODUCTS.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false } } });
    }
    const adminProdMatch = path.match(/^\/admin\/products\/([^/]+)$/);
    if (adminProdMatch && req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const target = SEED_PRODUCTS.find((p) => p.id === adminProdMatch[1]);
      if (!target) return sendJson(res, 404, { success: false, code: 'NOT_FOUND', message: 'Product not found' });
      Object.assign(target, body);
      return sendJson(res, 200, { success: true, data: target });
    }
    if (adminProdMatch && req.method === 'DELETE') {
      const idx = SEED_PRODUCTS.findIndex((p) => p.id === adminProdMatch[1]);
      if (idx === -1) return sendJson(res, 404, { success: false, code: 'NOT_FOUND', message: 'Product not found' });
      SEED_PRODUCTS.splice(idx, 1);
      return sendJson(res, 200, { success: true, data: { deleted: true } });
    }
    if (req.method === 'GET' && path === '/admin/orders') {
      const items = Array.from(orders.values());
      return sendJson(res, 200, { success: true, data: { items, pagination: { page: 1, limit: 50, total: items.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false } } });
    }
    const invMatch = path.match(/^\/admin\/variants\/([^/]+)\/inventory$/);
    if (invMatch && req.method === 'PATCH') {
      const body = await readJsonBody(req);
      for (const p of SEED_PRODUCTS) {
        const v = p.variants.find((vr) => vr.id === invMatch[1]);
        if (v) {
          v.stock = Number(body.stock);
          auditLogs.unshift({
            id: crypto.randomUUID(),
            actorEmail: currentUser.email,
            action: 'ADMIN_INVENTORY_UPDATE',
            entityType: 'Variant',
            entityId: v.id,
            ipAddress: '127.0.0.1',
            createdAt: new Date().toISOString(),
          });
          return sendJson(res, 200, { success: true, data: v });
        }
      }
      return sendJson(res, 404, { success: false, code: 'NOT_FOUND', message: 'Variant not found' });
    }
    if (req.method === 'GET' && path === '/admin/integrations/status') {
      return sendJson(res, 200, {
        success: true,
        data: {
          databaseEngine: 'sqlite-local',
          redisStatus: 'up',
          telegram: { botConfigured: false, adminChatConfigured: false, webhookSecretConfigured: false, chatIdMasked: null },
          discord: { configured: Boolean(mockWebhooks.discordUrl), source: mockWebhooks.discordUrl ? 'admin' : 'none', maskedUrl: mockWebhooks.discordUrl },
          customWebhook: { configured: Boolean(mockWebhooks.customUrl), source: mockWebhooks.customUrl ? 'admin' : 'none', maskedUrl: mockWebhooks.customUrl, hmacEnabled: false },
          autoOrdersExcel: latestOrdersMeta,
        },
      });
    }
    if (req.method === 'POST' && path === '/admin/integrations/webhooks') {
      const body = await readJsonBody(req);
      if ('discordWebhookUrl' in body) mockWebhooks.discordUrl = body.discordWebhookUrl || null;
      if ('customWebhookUrl' in body) mockWebhooks.customUrl = body.customWebhookUrl || null;
      return sendJson(res, 201, {
        success: true,
        data: {
          discord: { configured: Boolean(mockWebhooks.discordUrl), source: mockWebhooks.discordUrl ? 'admin' : 'none', maskedUrl: mockWebhooks.discordUrl },
          customWebhook: { configured: Boolean(mockWebhooks.customUrl), source: mockWebhooks.customUrl ? 'admin' : 'none', maskedUrl: mockWebhooks.customUrl, hmacEnabled: false },
        },
      });
    }
    if (req.method === 'POST' && path === '/admin/integrations/discord/test') {
      return sendJson(res, 201, { success: true, data: { sent: Boolean(mockWebhooks.discordUrl), message: mockWebhooks.discordUrl ? 'Sent!' : 'Configure Discord webhook URL first.' } });
    }
    if (req.method === 'POST' && path === '/admin/integrations/custom/test') {
      return sendJson(res, 201, { success: true, data: { sent: Boolean(mockWebhooks.customUrl), message: mockWebhooks.customUrl ? 'Sent!' : 'Configure Webhook URL first.' } });
    }
    if (req.method === 'GET' && path === '/admin/export/orders/latest') {
      return sendJson(res, 200, { success: true, data: latestOrdersMeta });
    }
    if (req.method === 'GET' && path === '/admin/export/orders/latest.xlsx') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="sunbun-orders-bookings-latest.xlsx"' });
      return res.end(Buffer.from('PK\x03\x04e2e-auto-orders-xlsx-stub'));
    }
    if (req.method === 'GET' && path === '/admin/export/excel') { res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="sunbun-admin-report.xlsx"' }); return res.end(Buffer.from('PK\x03\x04e2e-admin-xlsx-stub')); }
    if (req.method === 'GET' && path === '/admin/audit-logs') {
      return sendJson(res, 200, {
        success: true,
        data: { items: auditLogs, pagination: { page: 1, limit: 50, total: auditLogs.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false } },
      });
    }
    return sendJson(res, 200, {
      success: true,
      data: { items: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false } },
    });
  }

  return sendJson(res, 404, { success: false, code: 'NOT_FOUND', message: `Unhandled mock route: ${req.method} ${path}` });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[e2e-mock-api] Listening on http://127.0.0.1:${PORT}/api/v1`);
});
