'use client';

import { AddToCartDto, CartDto } from '@sunbun/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useCartDrawer } from '@/providers/cart-drawer-provider';
import { useToast } from '@/providers/toast-provider';

export const CART_QUERY_KEY = ['cart'] as const;

export function useCart() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { openDrawer } = useCartDrawer();

  const cartQuery = useQuery<CartDto | null>({
    queryKey: CART_QUERY_KEY,
    queryFn: async () => {
      try {
        return await apiRequest<CartDto>('/cart');
      } catch {
        return null;
      }
    },
    staleTime: 30 * 1000,
    retry: false,
  });

  const addMutation = useMutation({
    mutationFn: (dto: AddToCartDto) =>
      apiRequest<CartDto>('/cart/items', { method: 'POST', body: dto }),
    onSuccess: (updated) => {
      queryClient.setQueryData(CART_QUERY_KEY, updated);
      notify({
        variant: 'success',
        title: 'Added to your Sunbun bag',
        description: `${updated.itemCount} item(s) ready for glow protection.`,
      });
      openDrawer();
    },
    onError: (err) => {
      notify({
        variant: 'error',
        title: 'Could not add item',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) =>
      apiRequest<CartDto>(`/cart/items/${itemId}`, { method: 'PATCH', body: { quantity } }),
    onSuccess: (updated) => {
      queryClient.setQueryData(CART_QUERY_KEY, updated);
    },
    onError: (err) => {
      notify({
        variant: 'error',
        title: 'Stock limit reached',
        description: err instanceof ApiClientError ? err.message : 'Unable to update quantity.',
      });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiRequest<CartDto>(`/cart/items/${itemId}`, { method: 'DELETE' }),
    onSuccess: (updated) => {
      queryClient.setQueryData(CART_QUERY_KEY, updated);
      notify({ variant: 'info', title: 'Removed from bag' });
    },
  });

  const clearMutation = useMutation({
    mutationFn: () => apiRequest<CartDto>('/cart', { method: 'DELETE' }),
    onSuccess: (updated) => {
      queryClient.setQueryData(CART_QUERY_KEY, updated);
    },
  });

  return {
    cart: cartQuery.data ?? null,
    isLoading: cartQuery.isLoading,
    addItem: addMutation.mutateAsync,
    isAdding: addMutation.isPending,
    updateQuantity: updateMutation.mutateAsync,
    removeItem: removeMutation.mutateAsync,
    clearCart: clearMutation.mutateAsync,
  };
}
