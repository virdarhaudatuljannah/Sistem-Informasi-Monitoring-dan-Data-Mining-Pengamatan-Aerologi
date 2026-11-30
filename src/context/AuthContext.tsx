import React, { createContext, useContext, useEffect, useState } from 'react';
import { authService } from '@/src/services/authService';
import { AuthSession, UserAccount, UserRole } from '@/src/types/aerologi';

interface AuthContextValue {
  session: AuthSession | null;
  user: Omit<UserAccount, 'password'> | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    authService
      .getSession()
      .then((existing) => {
        if (active) setSession(existing);
      })
      .catch((error: unknown) => {
        console.error('Gagal memulihkan sesi dari server MySQL.', error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = async (username: string, password: string) => {
    const nextSession = await authService.login(username, password);
    setSession(nextSession);
  };

  const logout = async () => {
    await authService.logout();
    setSession(null);
  };

  const user = session?.user ?? null;
  const isAdmin = user?.role === 'ADMIN';

  const hasRole = (roles: UserRole[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        isAuthenticated: Boolean(user),
        isAdmin,
        loading,
        login,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
