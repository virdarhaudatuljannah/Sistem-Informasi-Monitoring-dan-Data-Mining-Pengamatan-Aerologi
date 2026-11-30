import { AuthSession } from '@/src/types/aerologi';
import { activityService } from './activityService';
import { ApiError, apiRequest } from './apiClient';

export const authService = {
  async getBootstrapStatus(): Promise<{ setupRequired: boolean }> {
    return apiRequest<{ setupRequired: boolean }>(
      '/api/auth/bootstrap-status'
    );
  },

  async getSession(): Promise<AuthSession | null> {
    try {
      return await apiRequest<AuthSession>('/api/auth/session');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }
      throw error;
    }
  },

  async login(username: string, password: string): Promise<AuthSession> {
    const session = await apiRequest<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    await activityService.log({
      pengguna: session.user.nama,
      role: session.user.role,
      modul: 'Autentikasi',
      aksi: 'Masuk Sistem',
      detail: `Pengguna ${session.user.username} (${session.user.role}) berhasil login.`,
    });

    return session;
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await apiRequest<{ changed: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ oldPassword, newPassword }),
    });
  },

  async logout(): Promise<void> {
    const current = await this.getSession();
    await apiRequest<{ loggedOut: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
    if (current) {
      await activityService.log({
        pengguna: current.user.nama,
        role: current.user.role,
        modul: 'Autentikasi',
        aksi: 'Keluar Sistem',
        detail: `Pengguna ${current.user.username} keluar dari sistem.`,
      });
    }
  },
};
