import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Badge } from '../src/components/ui/Badge';
import { EmptyState } from '../src/components/ui/EmptyState';
import { GradientButton } from '../src/components/ui/GradientButton';
import { apiRequest } from '../src/lib/api-client';
import { publicEnvSchema } from '../src/lib/env';
import {
  formatCurrency,
  formatFormulationLabel,
  formatSkinTypeLabel,
  formatSpfBadge,
} from '../src/lib/format';

void React;

describe('@sunbun/web formatters, api-client & UI components', () => {
  it('formats prices, SPF badges, skin types, and formulations', () => {
    expect(formatCurrency(2800)).toBe('$28.00');
    expect(formatSpfBadge(50)).toBe('SPF 50+');
    expect(formatSpfBadge(30)).toBe('SPF 30');
    expect(formatSkinTypeLabel('ACNE_PRONE')).toBe('Acne-Prone');
    expect(formatFormulationLabel('MINERAL')).toBe('100% Mineral');
  });

  it('attaches double-submit CSRF headers and coalesces concurrent 401 refresh calls', async () => {
    document.cookie = 'sunbun_csrf=csrf-test-token-123';

    let refreshCalls = 0;
    let meCalls = 0;
    let seenCsrfHeader = '';

    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      if (url.endsWith('/cart/items')) {
        seenCsrfHeader = headers.get('x-csrf-token') ?? '';
        return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return new Response(JSON.stringify({ success: true, data: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/auth/me')) {
        meCalls += 1;
        if (meCalls <= 2) {
          return new Response(
            JSON.stringify({ success: false, error: { code: 'EXPIRED', message: 'Expired' } }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ success: true, data: { id: 'u1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchSpy);

    const postRes = await apiRequest<{ ok: boolean }>('/cart/items', {
      method: 'POST',
      body: { variantId: '1', quantity: 1 },
    });
    expect(postRes.ok).toBe(true);
    expect(seenCsrfHeader).toBe('csrf-test-token-123');

    const [r1, r2] = await Promise.all([
      apiRequest<{ id: string }>('/auth/me'),
      apiRequest<{ id: string }>('/auth/me'),
    ]);
    expect(r1.id).toBe('u1');
    expect(r2.id).toBe('u1');
    expect(refreshCalls).toBe(1);

    vi.unstubAllGlobals();
  });

  it('renders GradientButton, Badge, and interactive EmptyState cleanly', () => {
    const onAction = vi.fn();
    render(
      <div>
        <Badge tone="pink">SPF 50+ · PA++++</Badge>
        <GradientButton isLoading={false} onClick={onAction}>
          Add to Bag
        </GradientButton>
        <EmptyState
          title="No matches"
          description="Try clearing your filter"
          actionLabel="Reset"
          onAction={onAction}
        />
      </div>,
    );

    expect(screen.getByText('SPF 50+ · PA++++')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add to Bag' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it('accepts root-relative /api/v1 and rejects invalid API base URLs in publicEnvSchema', () => {
    const relative = publicEnvSchema.parse({ NEXT_PUBLIC_API_BASE_URL: '/api/v1' });
    expect(relative.NEXT_PUBLIC_API_BASE_URL).toBe('/api/v1');

    const blankFallback = publicEnvSchema.parse({
      NEXT_PUBLIC_APP_URL: '   ',
      NEXT_PUBLIC_API_BASE_URL: '',
    });
    expect(blankFallback.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3100');
    expect(blankFallback.NEXT_PUBLIC_API_BASE_URL).toBe('http://localhost:4100/api/v1');

    const absolute = publicEnvSchema.parse({
      NEXT_PUBLIC_API_BASE_URL: 'https://api.sunbun.example/api/v1',
    });
    expect(absolute.NEXT_PUBLIC_API_BASE_URL).toBe('https://api.sunbun.example/api/v1');

    expect(() =>
      publicEnvSchema.parse({ NEXT_PUBLIC_API_BASE_URL: 'not-a-valid-url' }),
    ).toThrow();
  });
});
