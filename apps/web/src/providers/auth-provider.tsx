'use client';

import {
  AuthSessionResponse,
  AuthUserDto,
  LoginDto,
  MfaChallengeDto,
  MfaChallengeResponse,
  RegisterDto,
} from '@sunbun/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, ReactNode, useCallback, useContext, useState } from 'react';
import { apiRequest } from '@/lib/api-client';

interface AuthContextValue {
  user: AuthUserDto | null;
  adminTwoFactorRequired: boolean;
  isLoading: boolean;
  refreshUser: () => Promise<void>;
  login: (dto: LoginDto) => Promise<AuthSessionResponse | MfaChallengeResponse>;
  completeMfaLogin: (dto: MfaChallengeDto) => Promise<AuthSessionResponse>;
  register: (dto: RegisterDto) => Promise<AuthSessionResponse>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AUTH_QUERY_KEY = ['auth', 'me'] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [adminTwoFactorRequired, setAdminTwoFactorRequired] = useState(true);

  const { data: user = null, isLoading } = useQuery<AuthUserDto | null>({
    queryKey: AUTH_QUERY_KEY,
    queryFn: async () => {
      try {
        const session = await apiRequest<{
          authenticated: boolean;
          user: AuthUserDto | null;
          canRefresh: boolean;
          adminTwoFactorRequired?: boolean;
        }>('/auth/session', { skipAuthRefresh: true });
        setAdminTwoFactorRequired(session.adminTwoFactorRequired ?? true);
        if (session.user) {
          return session.user;
        }
        if (session.canRefresh) {
          return await apiRequest<AuthUserDto>('/auth/me', { skipAuthRefresh: false });
        }
        return null;
      } catch {
        return null;
      }
    },
    staleTime: 5 * 1000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const syncPostAuthState = useCallback(
    async (sessionUser: AuthUserDto) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, sessionUser);
      await apiRequest('/cart/merge', { method: 'POST' }).catch(() => undefined);
      await queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
    [queryClient],
  );

  const refreshUser = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
  }, [queryClient]);

  const login = useCallback(
    async (dto: LoginDto) => {
      const result = await apiRequest<AuthSessionResponse | MfaChallengeResponse>('/auth/login', {
        method: 'POST',
        body: dto,
      });
      if (!result.requiresTwoFactor) {
        await syncPostAuthState(result.user);
      }
      return result;
    },
    [syncPostAuthState],
  );

  const completeMfaLogin = useCallback(
    async (dto: MfaChallengeDto) => {
      const result = await apiRequest<AuthSessionResponse>('/auth/2fa/challenge', {
        method: 'POST',
        body: dto,
      });
      await syncPostAuthState(result.user);
      return result;
    },
    [syncPostAuthState],
  );

  const register = useCallback(
    async (dto: RegisterDto) => {
      const result = await apiRequest<AuthSessionResponse>('/auth/register', {
        method: 'POST',
        body: dto,
      });
      await syncPostAuthState(result.user);
      return result;
    },
    [syncPostAuthState],
  );

  const logout = useCallback(async () => {
    await apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined);
    queryClient.setQueryData(AUTH_QUERY_KEY, null);
    await queryClient.invalidateQueries({ queryKey: ['cart'] });
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user,
        adminTwoFactorRequired,
        isLoading,
        refreshUser,
        login,
        completeMfaLogin,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
