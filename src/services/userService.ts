import { UserAccount } from '@/src/types/aerologi';
import { apiRequest } from './apiClient';

export const userService = {
  list(): Promise<UserAccount[]> {
    return apiRequest<UserAccount[]>('/api/users');
  },

  create(
    payload: Omit<UserAccount, 'id' | 'dibuat_pada'>
  ): Promise<UserAccount> {
    return apiRequest<UserAccount>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(
    id: string,
    patch: Partial<Omit<UserAccount, 'id' | 'dibuat_pada'>>
  ): Promise<UserAccount> {
    return apiRequest<UserAccount>(`/api/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  async remove(id: string): Promise<void> {
    await apiRequest<{ deleted: boolean }>(
      `/api/users/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  async createInitialAdmin(payload: {
    username: string;
    password: string;
    nama: string;
    nip: string;
  }): Promise<void> {
    await apiRequest<{ created: boolean }>('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
