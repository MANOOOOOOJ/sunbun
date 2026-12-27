import fs from 'node:fs';
import path from 'node:path';
import {
  DiscountType,
  FormulationType,
  PaRating,
  PrismaClient,
  SkinType,
} from '@prisma/client';

const rootEnvPath = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(rootEnvPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(rootEnvPath);
}

const prisma = new PrismaClient();

interface SeedVariant {
  sku: string;
  label: string;
  sizeMl: number;
  priceCents: number;
  compareAtPriceCents?: number;
  stock: number;
  isDefault: boolean;
}

interface SeedProduct {
  slug: string;
  categorySlug: string;
  name: string;
  subtitle: string;
  description: string;
  spf: number;
  paRating: PaRating;
  skinTypes: SkinType[];
  formulation: FormulationType;
  isWaterResistant: boolean;
  waterResistanceMinutes?: number;
  keyIngredients: string[];
  fullIngredients: string;
  howToUse: string;
  badge?: string;
  isFeatured: boolean;
  isBestseller: boolean;
  imageUrls: string[];
  variants: SeedVariant[];
}

const CATEGORIES = [
  {
    slug: 'daily-face-spf',
    name: 'Daily Face SPF',
    description: 'Featherlight daily UV protection designed to sit effortlessly under makeup.',
    displayOrder: 1,
  },
  {
    slug: 'mineral-sensitive',
    name: 'Mineral & Sensitive',
    description: 'Fragrance-free zinc oxide shields crafted for reactive and delicate skin.',
    displayOrder: 2,
  },
  {
    slug: 'sport-water-resistant',
    name: 'Sport & Water-Resistant',
    description: 'Sweat-proof, reef-conscious sun protection built for beach days and outdoor training.',
    displayOrder: 3,
  },
  {
    slug: 'hydration-mist-gel',
    name: 'Hydration Gels & Mists',
    description: 'Cooling water-gel and zero-cast reapplication formulas for humid afternoons.',
    displayOrder: 4,
  },
  {
    slug: 'tinted-balm-glow',
    name: 'Tinted & Glow Balms',
    description: 'Soft-focus luminous protection for cheeks, lips, and everyday radiance.',
    displayOrder: 5,
  },
] as const;

const PRODUCTS: SeedProduct[] = [
  {
    slug: 'cloud-dew-daily-fluid-spf-50',
    categorySlug: 'daily-face-spf',
    name: 'Cloud Dew Daily Fluid SPF 50+',
    subtitle: 'Weightless invisible milk with Niacinamide & Hyaluronic Acid',
    description:
      'A breathable daily serum-fluid that melts seamlessly into skin with zero white cast, delivering high broad-spectrum UVA/UVB protection and a soft dewy finish.',
    spf: 50,
    paRating: PaRating.PA_PLUS_4,
    skinTypes: [SkinType.ALL, SkinType.COMBINATION, SkinType.OILY],
    formulation: FormulationType.HYBRID,
    isWaterResistant: true,
    waterResistanceMinutes: 40,
    keyIngredients: ['Niacinamide 2%', 'Sodium Hyaluronate', 'Panthenol', 'Uvinul A Plus'],
    fullIngredients:
      'Aqua, Dibutyl Adipate, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Ethylhexyl Triazone, Niacinamide, Glycerin, Sodium Hyaluronate, Panthenol, Tocopherol.',
    howToUse:
      'Shake gently and apply two finger-lengths generously across face and neck 15 minutes before sun exposure. Reapply every 2 hours.',
    badge: 'Bestseller',
    isFeatured: true,
    isBestseller: true,
    imageUrls: ['/images/products/cloud-dew-fluid.jpg'],
    variants: [
      {
        sku: 'SB-CD-50',
        label: '50 ml Daily',
        sizeMl: 50,
        priceCents: 2600,
        compareAtPriceCents: 3000,
        stock: 140,
        isDefault: true,
      },
      {
        sku: 'SB-CD-100',
        label: '100 ml Value',
        sizeMl: 100,
        priceCents: 4400,
        compareAtPriceCents: 5000,
        stock: 75,
        isDefault: false,
      },
    ],
  },
  {
    slug: 'petal-veil-mineral-tint-spf-30',
    categorySlug: 'mineral-sensitive',
    name: 'Petal Veil Mineral Tint SPF 30',
    subtitle: 'Non-nano Zinc Oxide with Rose Squalane & Chamomile',
    description:
      'A cushiony 100% mineral emulsion infused with a whisper-sheer rosy-peach tint that neutralizes chalkiness while calming redness and strengthening sensitive skin barriers.',
    spf: 30,
    paRating: PaRating.PA_PLUS_3,
    skinTypes: [SkinType.SENSITIVE, SkinType.DRY, SkinType.ALL],
    formulation: FormulationType.MINERAL,
    isWaterResistant: false,
    keyIngredients: ['Non-Nano Zinc Oxide 16%', 'Plant Squalane', 'Bisabolol', 'Chamomile'],
    fullIngredients:
      'Aqua, Zinc Oxide (Non-Nano), Squalane, Caprylic/Capric Triglyceride, Chamomilla Recutita Flower Extract, Bisabolol, Iron Oxides, Tocopherol.',
    howToUse:
      'Warm a dime-sized amount between fingertips and press gently onto moisturized skin as the final morning step.',
    badge: 'Sensitive Pick',
    isFeatured: true,
    isBestseller: true,
    imageUrls: ['/images/products/petal-veil-tint.jpg'],
    variants: [
      {
        sku: 'SB-PV-40',
        label: '40 ml Tube',
        sizeMl: 40,
        priceCents: 2800,
        stock: 95,
        isDefault: true,
      },
      {
        sku: 'SB-PV-80',
        label: '80 ml Duo Size',
        sizeMl: 80,
        priceCents: 4800,
        compareAtPriceCents: 5400,
        stock: 42,
        isDefault: false,
      },
    ],
  },
  {
    slug: 'sky-mist-invisible-gel-spf-50',
    categorySlug: 'hydration-mist-gel',
    name: 'Sky Mist Invisible Gel SPF 50',
    subtitle: 'Cooling Centella & Green Tea oil-control water gel',
    description:
      'Formulated for humid days and shine-prone T-zones, this cooling sky-tint water gel bursts into micro-droplets on contact and dries down to a satin, pore-refining finish.',
    spf: 50,
    paRating: PaRating.PA_PLUS_4,
    skinTypes: [SkinType.OILY, SkinType.ACNE_PRONE, SkinType.COMBINATION],
    formulation: FormulationType.CHEMICAL,
    isWaterResistant: false,
    keyIngredients: ['Centella Asiatica', 'Green Tea EGCG', 'Zinc PCA', 'Tinosorb S'],
    fullIngredients:
      'Aqua, Propanediol, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Ethylhexyl Salicylate, Centella Asiatica Extract, Camellia Sinensis Leaf Extract, Zinc PCA.',
    howToUse:
      'Smooth evenly over clean skin after serum or light moisturizer. Safe for acne-prone routines.',
    badge: 'Zero Cast',
    isFeatured: true,
    isBestseller: true,
    imageUrls: ['/images/products/sky-mist-gel.jpg'],
    variants: [
      {
        sku: 'SB-SM-50',
        label: '50 ml Pump',
        sizeMl: 50,
        priceCents: 2400,
        stock: 160,
        isDefault: true,
      },
      {
        sku: 'SB-SM-30',
        label: '30 ml Travel',
        sizeMl: 30,
        priceCents: 1600,
        stock: 110,
        isDefault: false,
      },
    ],
  },
  {
    slug: 'aqua-splash-sport-lotion-spf-50',
    categorySlug: 'sport-water-resistant',
    name: 'Aqua Splash Sport Lotion SPF 50+',
    subtitle: '80-minute sweat & ocean-ready broad-spectrum body shield',
    description:
      'Engineered to stay put through swims, runs, and coastal winds without stinging eyes or feeling sticky. Enriched with soothing aloe and antioxidant Vitamin E.',
    spf: 50,
    paRating: PaRating.PA_PLUS_4,
    skinTypes: [SkinType.ALL, SkinType.COMBINATION],
    formulation: FormulationType.HYBRID,
    isWaterResistant: true,
    waterResistanceMinutes: 80,
    keyIngredients: ['Aloe Barbadensis', 'Vitamin E', 'Ectoin', 'Octocrylene-Free Filters'],
    fullIngredients:
      'Aqua, C12-15 Alkyl Benzoate, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Aloe Barbadensis Leaf Juice, Ectoin, Tocopheryl Acetate, Titanium Dioxide.',
    howToUse:
      'Apply liberally to face and body 20 minutes prior to water or sun activity. Reapply immediately after towel drying or every 80 minutes.',
    badge: '80m Water Resistant',
    isFeatured: false,
    isBestseller: true,
    imageUrls: ['/images/products/aqua-splash-sport.jpg'],
    variants: [
      {
        sku: 'SB-AS-150',
        label: '150 ml Body',
        sizeMl: 150,
        priceCents: 3200,
        compareAtPriceCents: 3600,
        stock: 120,
        isDefault: true,
      },
      {
        sku: 'SB-AS-250',
        label: '250 ml Family',
        sizeMl: 250,
        priceCents: 4600,
        stock: 60,
        isDefault: false,
      },
    ],
  },
  {
    slug: 'velvet-cloud-barrier-cream-spf-30',
    categorySlug: 'mineral-sensitive',
    name: 'Velvet Cloud Barrier Cream SPF 30',
    subtitle: 'Whipped Ceramide NP & Colloidal Oat mineral moisturizer',
    description:
      'A rich yet airy two-in-one day cream and mineral sunscreen that locks in moisture for dry, winter-stressed, or post-exfoliation skin without pilling.',
    spf: 30,
    paRating: PaRating.PA_PLUS_3,
    skinTypes: [SkinType.DRY, SkinType.SENSITIVE],
    formulation: FormulationType.MINERAL,
    isWaterResistant: false,
    keyIngredients: ['Ceramide NP', 'Colloidal Oatmeal', 'Zinc Oxide 14%', 'Shea Esters'],
    fullIngredients:
      'Aqua, Zinc Oxide, Avena Sativa Kernel Flour, Ceramide NP, Butyrospermum Parkii Butter Esters, Glycerin, Cholesterol, Phytosphingosine.',
    howToUse:
      'Apply as your morning moisturizer and UV shield in one step. Ideal for dry climates and indoor-outdoor days.',
    badge: 'Barrier Care',
    isFeatured: false,
    isBestseller: false,
    imageUrls: ['/images/products/velvet-cloud-cream.jpg'],
    variants: [
      {
        sku: 'SB-VC-50',
        label: '50 ml Jar',
        sizeMl: 50,
        priceCents: 2900,
        stock: 85,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'breeze-matte-pore-blur-stick-spf-50',
    categorySlug: 'hydration-mist-gel',
    name: 'Breeze Matte Pore-Blur Stick SPF 50',
    subtitle: 'On-the-go silky reapplication stick over bare skin or makeup',
    description:
      'Pocket-friendly, mess-free sun stick with micro-spherical silica and licorice root extract that glides effortlessly over makeup for effortless midday touch-ups.',
    spf: 50,
    paRating: PaRating.PA_PLUS_4,
    skinTypes: [SkinType.OILY, SkinType.COMBINATION, SkinType.ALL],
    formulation: FormulationType.CHEMICAL,
    isWaterResistant: true,
    waterResistanceMinutes: 40,
    keyIngredients: ['Licorice Root Extract', 'Silica Microspheres', 'Camellia Oil', 'Uvinul T 150'],
    fullIngredients:
      'Coco-Caprylate/Caprate, Synthetic Wax, Silica, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Ethylhexyl Triazone, Glycyrrhiza Glabra Root Extract, Camellia Japonica Seed Oil.',
    howToUse:
      'Swipe 3-4 passes across forehead, cheeks, nose, and jawline every 2 hours for effortless touch-ups.',
    badge: 'Makeup Friendly',
    isFeatured: true,
    isBestseller: false,
    imageUrls: ['/images/products/breeze-matte-stick.jpg'],
    variants: [
      {
        sku: 'SB-BM-22',
        label: '22 g Stick',
        sizeMl: 22,
        priceCents: 2200,
        stock: 130,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'morning-glow-lip-cheek-balm-spf-15',
    categorySlug: 'tinted-balm-glow',
    name: 'Morning Glow Lip & Cheek Balm SPF 15',
    subtitle: 'Peptide & Vitamin C sheer pink butter balm with UV defense',
    description:
      'A pocket cushion balm that shields delicate lips and cheekbones from everyday UV rays while leaving a soft petal-pink sheen and lasting peptide hydration.',
    spf: 15,
    paRating: PaRating.PA_PLUS_2,
    skinTypes: [SkinType.ALL, SkinType.DRY],
    formulation: FormulationType.HYBRID,
    isWaterResistant: false,
    keyIngredients: ['Tripeptide-1', 'Tetrahexyldecyl Ascorbate', 'Shea Butter', 'Tinosorb S'],
    fullIngredients:
      'Ricinus Communis Seed Oil, Butyrospermum Parkii Butter, Simmondsia Chinensis Esters, Zinc Oxide, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Palmitoyl Tripeptide-1, Ascorbyl Tetraisopalmitate.',
    howToUse:
      'Dab onto lips and high points of cheeks whenever heading outdoors; reapply after eating or drinking.',
    badge: 'New',
    isFeatured: false,
    isBestseller: false,
    imageUrls: ['/images/products/morning-glow-balm.jpg'],
    variants: [
      {
        sku: 'SB-MG-15',
        label: '15 ml Tube',
        sizeMl: 15,
        priceCents: 1500,
        stock: 200,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'baby-sky-gentle-pure-shield-spf-50',
    categorySlug: 'sport-water-resistant',
    name: 'Baby Sky Gentle Pure Shield SPF 50',
    subtitle: 'Pediatrician-inspired 100% mineral lotion with Calendula',
    description:
      'Ultra-gentle, fragrance-free, and alcohol-free mineral sunscreen featuring 80-minute water resistance, calming calendula, and soft-blend zinc oxide for ultra-sensitive skin.',
    spf: 50,
    paRating: PaRating.PA_PLUS_4,
    skinTypes: [SkinType.SENSITIVE, SkinType.ACNE_PRONE, SkinType.ALL],
    formulation: FormulationType.MINERAL,
    isWaterResistant: true,
    waterResistanceMinutes: 80,
    keyIngredients: ['Non-Nano Zinc Oxide 20%', 'Calendula Officinalis', 'Bisabolol', 'Glycerin'],
    fullIngredients:
      'Aqua, Zinc Oxide (Non-Nano), Caprylic/Capric Triglyceride, Glycerin, Calendula Officinalis Flower Extract, Bisabolol, Polyhydroxystearic Acid, Tocopherol.',
    howToUse:
      'Apply generously to exposed face and body 15 minutes before sun exposure. Reapply every 80 minutes of swimming or sweating.',
    badge: 'Ultra Gentle',
    isFeatured: false,
    isBestseller: false,
    imageUrls: ['/images/products/baby-sky-shield.jpg'],
    variants: [
      {
        sku: 'SB-BS-100',
        label: '100 ml Bottle',
        sizeMl: 100,
        priceCents: 2700,
        stock: 90,
        isDefault: true,
      },
      {
        sku: 'SB-BS-200',
        label: '200 ml Family',
        sizeMl: 200,
        priceCents: 4500,
        stock: 48,
        isDefault: false,
      },
    ],
  },
];

const BLOG_POSTS = [
  {
    slug: 'how-much-sunscreen-do-you-really-need',
    title: 'The Two-Finger Rule: How Much Sunscreen Do You Really Need?',
    excerpt:
      'Most people apply less than half the SPF tested in labs. Here is how to measure daily face & neck coverage effortlessly.',
    contentHtml:
      '<p>Clinical SPF ratings are measured at <strong>2 mg per square centimeter</strong> of skin. For the face and neck, that equals two full index-and-middle-finger strips of fluid sunscreen.</p><p>Layering a lightweight formula like Cloud Dew SPF 50+ in two thin passes ensures even protection without pilling under skincare or makeup.</p>',
    authorName: 'Nisha',
    tags: ['SPF Basics', 'Daily Routine', 'Dermatology'],
    readTimeMinutes: 4,
    isPublished: true,
  },
  {
    slug: 'mineral-vs-chemical-vs-hybrid-sunscreen-guide',
    title: 'Mineral, Chemical, or Hybrid: Choosing Your Best Sunbun Match',
    excerpt:
      'Understand UV filter families, PA++++ UVA protection, and which texture shines for oily, dry, or reactive skin.',
    contentHtml:
      '<p><strong>Mineral sunscreens</strong> rely on Zinc Oxide or Titanium Dioxide and are ideal for ultra-reactive or post-procedure skin.</p><p><strong>Hybrid &amp; modern chemical filters</strong> deliver sheer, weightless wear with zero white cast across every skin tone.</p>',
    authorName: 'Nisha',
    tags: ['Ingredients', 'Skin Types', 'Sun Safety'],
    readTimeMinutes: 5,
    isPublished: true,
  },
  {
    slug: 'understanding-spf-pa-and-broad-spectrum-uv-science',
    title: 'SPF vs. PA++++ Decoded: How UVA and UVB Protection Really Work',
    excerpt:
      'Learn what SPF numbers actually filter, why UVA rays penetrate clouds and windows, and how PA++++ safeguards collagen.',
    contentHtml:
      '<p><strong>UVB rays (290-320 nm)</strong> cause surface sunburn and peak at midday. In laboratory testing, SPF 15 filters about 93% of UVB, SPF 30 filters roughly 97%, and SPF 50 blocks around 98% when applied evenly.</p><p><strong>UVA rays (320-400 nm)</strong> remain active from sunrise to sunset, penetrate window glass, and accelerate collagen breakdown and hyperpigmentation. Sunbun marks high UVA defense with <strong>PA+++ and PA++++</strong> ratings.</p>',
    authorName: 'Nisha',
    tags: ['UV Science', 'PA++++', 'Anti-Aging'],
    readTimeMinutes: 5,
    isPublished: true,
  },
  {
    slug: 'sunscreen-shelf-life-pregnancy-and-reef-safe-guide',
    title: 'Shelf Life, Reef Safety & Sensitive Care: 5 Essentials Before You Apply',
    excerpt:
      'How to store SPF so UV filters stay potent, when to replace open tubes (12M PAO), and why Sunbun excludes oxybenzone and octinoxate.',
    contentHtml:
      '<p><strong>Storage &amp; Expiration:</strong> Store sunscreen below 30 C away from hot car dashboards, and finish opened bottles within the <strong>12-month Period-After-Opening (12M PAO)</strong> window.</p><p><strong>Reef &amp; Sensitive Standards:</strong> Every Sunbun formula is free from oxybenzone, octinoxate, octocrylene, parabens, and drying alcohol. For infants under 6 months, prioritize UPF protective clothing and shade, and consult a pediatrician before applying topical SPF.</p>',
    authorName: 'Nisha',
    tags: ['Reef Conscious', 'Storage', 'Sensitive Skin'],
    readTimeMinutes: 4,
    isPublished: true,
  },
] as const;

async function main(): Promise<void> {
  console.log('Seeding Sunbun PostgreSQL database...');

  const categoryIdBySlug = new Map<string, string>();
  for (const cat of CATEGORIES) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        displayOrder: cat.displayOrder,
        deletedAt: null,
      },
      create: {
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        displayOrder: cat.displayOrder,
      },
    });
    categoryIdBySlug.set(cat.slug, record.id);
  }

  for (const item of PRODUCTS) {
    const categoryId = categoryIdBySlug.get(item.categorySlug);
    if (!categoryId) {
      throw new Error(`Missing category for slug: ${item.categorySlug}`);
    }

    const product = await prisma.product.upsert({
      where: { slug: item.slug },
      update: {
        categoryId,
        name: item.name,
        subtitle: item.subtitle,
        description: item.description,
        spf: item.spf,
        paRating: item.paRating,
        skinTypes: item.skinTypes,
        formulation: item.formulation,
        isWaterResistant: item.isWaterResistant,
        waterResistanceMinutes: item.waterResistanceMinutes ?? null,
        keyIngredients: item.keyIngredients,
        fullIngredients: item.fullIngredients,
        howToUse: item.howToUse,
        badge: item.badge ?? null,
        isFeatured: item.isFeatured,
        isBestseller: item.isBestseller,
        imageUrls: item.imageUrls,
        deletedAt: null,
      },
      create: {
        categoryId,
        name: item.name,
        slug: item.slug,
        subtitle: item.subtitle,
        description: item.description,
        spf: item.spf,
        paRating: item.paRating,
        skinTypes: item.skinTypes,
        formulation: item.formulation,
        isWaterResistant: item.isWaterResistant,
        waterResistanceMinutes: item.waterResistanceMinutes ?? null,
        keyIngredients: item.keyIngredients,
        fullIngredients: item.fullIngredients,
        howToUse: item.howToUse,
        badge: item.badge ?? null,
        isFeatured: item.isFeatured,
        isBestseller: item.isBestseller,
        imageUrls: item.imageUrls,
      },
    });

    for (const variant of item.variants) {
      await prisma.variant.upsert({
        where: { sku: variant.sku },
        update: {
          productId: product.id,
          label: variant.label,
          sizeMl: variant.sizeMl,
          priceCents: variant.priceCents,
          compareAtPriceCents: variant.compareAtPriceCents ?? null,
          stock: variant.stock,
          isDefault: variant.isDefault,
          deletedAt: null,
        },
        create: {
          productId: product.id,
          sku: variant.sku,
          label: variant.label,
          sizeMl: variant.sizeMl,
          priceCents: variant.priceCents,
          compareAtPriceCents: variant.compareAtPriceCents ?? null,
          stock: variant.stock,
          isDefault: variant.isDefault,
        },
      });
    }
  }

  for (const post of BLOG_POSTS) {
    await prisma.blogPost.upsert({
      where: { slug: post.slug },
      update: {
        title: post.title,
        excerpt: post.excerpt,
        contentHtml: post.contentHtml,
        authorName: post.authorName,
        tags: [...post.tags],
        readTimeMinutes: post.readTimeMinutes,
        isPublished: post.isPublished,
        publishedAt: new Date(),
        deletedAt: null,
      },
      create: {
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt,
        contentHtml: post.contentHtml,
        authorName: post.authorName,
        tags: [...post.tags],
        readTimeMinutes: post.readTimeMinutes,
        isPublished: post.isPublished,
        publishedAt: new Date(),
      },
    });
  }

  await prisma.coupon.upsert({
    where: { code: 'SUNBUN15' },
    update: {
      description: '15% off first Sunbun glow order above $25',
      discountType: DiscountType.PERCENTAGE,
      discountValue: 15,
      minOrderCents: 2500,
      maxDiscountCents: 2000,
      usageLimit: 500,
      perUserLimit: 1,
      isActive: true,
      deletedAt: null,
    },
    create: {
      code: 'SUNBUN15',
      description: '15% off first Sunbun glow order above $25',
      discountType: DiscountType.PERCENTAGE,
      discountValue: 15,
      minOrderCents: 2500,
      maxDiscountCents: 2000,
      usageLimit: 500,
      perUserLimit: 1,
      isActive: true,
    },
  });

  console.log(`Seeded ${CATEGORIES.length} categories, ${PRODUCTS.length} Sunbun sunscreens, ${BLOG_POSTS.length} blog posts, and 1 coupon.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
