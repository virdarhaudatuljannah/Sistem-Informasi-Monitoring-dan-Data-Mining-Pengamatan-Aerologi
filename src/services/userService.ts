import { INITIAL_USERS } from '@/src/data/mockData';
import { UserAccount } from '@/src/types/aerologi';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';

export const userService = {
  async list(): Promise<UserAccount[]> {
    return readStorage<UserAccount[]>(STORAGE_KEYS.USERS, () => INITIAL_USERS);
  },

  async create(
    payload: Omit<UserAccount, 'id' | 'dibuat_pada'>
  ): Promise<UserAccount> {
    const users = readStorage<UserAccount[]>(
      STORAGE_KEYS.USERS,
      () => INITIAL_USERS
    );
    const exists = users.some(
      (u) => u.username.toLowerCase() === payload.username.trim().toLowerCase()
    );
    if (exists) {
      throw new Error(`Username "${payload.username}" sudah digunakan.`);
    }
    const created: UserAccount = {
      ...payload,
      username: payload.username.trim(),
      id: `usr-${Date.now()}`,
      dibuat_pada: new Date().toISOString(),
    };
    writeStorage(STORAGE_KEYS.USERS, [...users, created]);
    return created;
  },

  async update(
    id: string,
    patch: Partial<Omit<UserAccount, 'id' | 'dibuat_pada'>>
  ): Promise<UserAccount> {
    const users = readStorage<UserAccount[]>(
      STORAGE_KEYS.USERS,
      () => INITIAL_USERS
    );
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) {
      throw new Error('Pengguna tidak ditemukan.');
    }
    const updated: UserAccount = { ...users[idx], ...patch };
    const next = [...users];
    next[idx] = updated;
    writeStorage(STORAGE_KEYS.USERS, next);
    return updated;
  },

  async remove(id: string): Promise<void> {
    const users = readStorage<UserAccount[]>(
      STORAGE_KEYS.USERS,
      () => INITIAL_USERS
    );
    if (users.length <= 1) {
      throw new Error('Minimal harus tersisa satu akun pengguna.');
    }
    writeStorage(
      STORAGE_KEYS.USERS,
      users.filter((u) => u.id !== id)
    );
  },

  async resetDemo(): Promise<UserAccount[]> {
    writeStorage(STORAGE_KEYS.USERS, INITIAL_USERS);
    return INITIAL_USERS;
  },
};
