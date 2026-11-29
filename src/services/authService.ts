import { INITIAL_USERS } from '@/src/data/mockData';
import { AuthSession, UserAccount } from '@/src/types/aerologi';
import { activityService } from './activityService';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';

export const authService = {
  getSession(): AuthSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SESSION);
      if (!raw) return null;
      return JSON.parse(raw) as AuthSession;
    } catch {
      return null;
    }
  },

  async login(username: string, password: string): Promise<AuthSession> {
    const users = readStorage<UserAccount[]>(
      STORAGE_KEYS.USERS,
      () => INITIAL_USERS
    );
    const trimmed = username.trim().toLowerCase();
    const matched = users.find(
      (u) => u.username.toLowerCase() === trimmed && u.password === password
    );

    if (!matched) {
      throw new Error('Username atau password tidak sesuai.');
    }
    if (!matched.aktif) {
      throw new Error('Akun ini sedang dinonaktifkan oleh Administrator.');
    }

    const { password: _pwd, ...safeUser } = matched;
    const session: AuthSession = {
      user: safeUser,
      login_pada: new Date().toISOString(),
    };
    writeStorage(STORAGE_KEYS.SESSION, session);

    await activityService.log({
      pengguna: safeUser.nama,
      role: safeUser.role,
      modul: 'Autentikasi',
      aksi: 'Masuk Sistem',
      detail: `Pengguna ${safeUser.username} (${safeUser.role}) berhasil login.`,
    });

    return session;
  },

  async logout(): Promise<void> {
    const current = this.getSession();
    if (current) {
      await activityService.log({
        pengguna: current.user.nama,
        role: current.user.role,
        modul: 'Autentikasi',
        aksi: 'Keluar Sistem',
        detail: `Pengguna ${current.user.username} keluar dari sistem.`,
      });
    }
    localStorage.removeItem(STORAGE_KEYS.SESSION);
  },
};
