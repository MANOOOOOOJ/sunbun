import Image from 'next/image';
import Link from 'next/link';
import type { ImgHTMLAttributes, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  AnimatedProductCard,
  CartAnimationProvider,
  FloatingProduct,
  LiquidBackground,
  MagneticButton,
  ParallaxSection,
  SpringReveal,
  StatCounter,
  useCartAnimation,
} from '../src/components/motion';

vi.mock('next/image', () => ({
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={props.alt ?? ''} />
  ),
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

function BagTriggerProbe() {
  const { bagPulseKey, flyToBag } = useCartAnimation();
  return (
    <div>
      <span data-testid="bag-pulse-count">{bagPulseKey}</span>
      <button
        type="button"
        onClick={(e) => flyToBag(e.currentTarget, '/images/products/cloud-dew-fluid.jpg', 'Cloud Dew')}
      >
        Trigger Fly
      </button>
    </div>
  );
}

describe('Sunbun Physics & Motion Components', () => {
  it('MagneticButton preserves accessible child button clicks and hover handlers', () => {
    const onClick = vi.fn();
    render(
      <MagneticButton>
        <button type="button" onClick={onClick}>
          Shop SPF 50+
        </button>
      </MagneticButton>,
    );

    const btn = screen.getByRole('button', { name: 'Shop SPF 50+' });
    fireEvent.mouseMove(btn.parentElement!, { clientX: 25, clientY: 18 });
    fireEvent.mouseLeave(btn.parentElement!);
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('FloatingProduct renders nested product visuals safely without matchMedia errors', () => {
    render(
      <FloatingProduct>
        <Image src="/images/sunbun-debut-hero.jpg" alt="Sunbun Debut SPF 50+" width={160} height={180} />
      </FloatingProduct>,
    );
    expect(screen.getByAltText('Sunbun Debut SPF 50+')).toBeTruthy();
  });

  it('SpringReveal and StatCounter display accessible text cleanly in jsdom', () => {
    render(
      <SpringReveal>
        <StatCounter value={32} suffix="+" />
        <span>Pastel Formulas</span>
      </SpringReveal>,
    );
    expect(screen.getByText('32+')).toBeTruthy();
    expect(screen.getByText('Pastel Formulas')).toBeTruthy();
  });

  it('LiquidBackground and AnimatedProductCard keep nested controls clickable', () => {
    const onAdd = vi.fn();
    render(
      <LiquidBackground variant="hero" mood="pink" enableCursorGlow>
        <AnimatedProductCard>
          <Link href="/products/cloud-dew-daily-fluid-spf-50">Cloud Dew</Link>
          <button type="button" onClick={onAdd}>
            Quick Add
          </button>
        </AnimatedProductCard>
      </LiquidBackground>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Quick Add' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Cloud Dew' }).getAttribute('href')).toBe(
      '/products/cloud-dew-daily-fluid-spf-50',
    );
  });

  it('CartAnimationProvider increments bag pulse state cleanly on flyToBag', () => {
    render(
      <CartAnimationProvider>
        <div data-sunbun-bag-target="true">Bag</div>
        <BagTriggerProbe />
      </CartAnimationProvider>,
    );

    expect(screen.getByTestId('bag-pulse-count').textContent).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: 'Trigger Fly' }));
    expect(screen.getByTestId('bag-pulse-count').textContent).toBe('1');
  });

  it('ParallaxSection preserves absolute fill classes and full-height inner wrapper', () => {
    const { container } = render(
      <ParallaxSection className="absolute inset-0">
        <Image
          src="/images/sunbun-holiday-sale-banner.jpg"
          alt="Banner image"
          width={1200}
          height={600}
        />
      </ParallaxSection>,
    );

    const outer = container.firstElementChild as HTMLElement;
    const inner = outer.firstElementChild as HTMLElement;
    expect(outer.className).toContain('absolute');
    expect(outer.className).not.toContain('relative');
    expect(inner.className).toContain('h-full');
    expect(inner.className).toContain('w-full');
  });
});
