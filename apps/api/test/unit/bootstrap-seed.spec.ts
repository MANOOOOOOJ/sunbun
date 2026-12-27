import { ensureCatalogBootstrapped } from '../../src/prisma/bootstrap-seed';
import {
  LOCAL_BLOG_POSTS,
  LOCAL_CATEGORIES,
  LOCAL_COUPONS,
  LOCAL_PRODUCTS,
} from '../../src/prisma/local-seed-data';

describe('API Unit: Production Catalog Bootstrapper', () => {
  it('skips seeding when catalog already contains full catalog so admin changes persist', async () => {
    const upsertSpy = jest.fn();
    const client = {
      product: { count: jest.fn().mockResolvedValue(LOCAL_PRODUCTS.length), upsert: upsertSpy },
      category: { upsert: upsertSpy },
      variant: { upsert: upsertSpy },
      blogPost: { upsert: upsertSpy },
      coupon: { upsert: upsertSpy },
      $disconnect: jest.fn(),
    };

    const result = await ensureCatalogBootstrapped(client as never);
    expect(result).toEqual({ seeded: false, existingProducts: LOCAL_PRODUCTS.length });
    expect(upsertSpy).not.toHaveBeenCalled();
  });

  it('seeds all categories, 32 sunscreens, variants, blog guides, and coupons on empty or starter DB', async () => {
    let catIdx = 0;
    let prodIdx = 0;
    const categoryUpsert = jest.fn(async () => ({ id: `cat-${++catIdx}` }));
    const productUpsert = jest.fn(async () => ({ id: `prod-${++prodIdx}` }));
    const variantUpsert = jest.fn(async () => ({}));
    const blogUpsert = jest.fn(async () => ({}));
    const couponUpsert = jest.fn(async () => ({}));

    const client = {
      product: { count: jest.fn().mockResolvedValue(0), upsert: productUpsert },
      category: { upsert: categoryUpsert },
      variant: { upsert: variantUpsert },
      blogPost: { upsert: blogUpsert },
      coupon: { upsert: couponUpsert },
      $disconnect: jest.fn(),
    };

    const result = await ensureCatalogBootstrapped(client as never);
    expect(result).toEqual({ seeded: true, existingProducts: 0 });
    expect(categoryUpsert).toHaveBeenCalledTimes(LOCAL_CATEGORIES.length);
    expect(productUpsert).toHaveBeenCalledTimes(LOCAL_PRODUCTS.length);
    expect(blogUpsert).toHaveBeenCalledTimes(LOCAL_BLOG_POSTS.length);
    expect(couponUpsert).toHaveBeenCalledTimes(LOCAL_COUPONS.length);
    const totalVariants = LOCAL_PRODUCTS.reduce((acc, item) => acc + item.variants.length, 0);
    expect(variantUpsert).toHaveBeenCalledTimes(totalVariants);
  });
});
