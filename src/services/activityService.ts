import { INITIAL_ACTIVITY_LOGS } from '@/src/data/mockData';
import { ActivityLog, ActivityStatus, UserRole } from '@/src/types/aerologi';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';

const getInitialActivityLogs = (): ActivityLog[] => INITIAL_ACTIVITY_LOGS;

export const activityService = {
  async list(): Promise<ActivityLog[]> {
    const logs = readStorage<ActivityLog[]>(
      STORAGE_KEYS.ACTIVITY,
      getInitialActivityLogs
    ).map((l) => ({
      ...l,
      status: l.status ?? 'Success',
    }));
    return [...logs].sort((a, b) => b.waktu_utc.localeCompare(a.waktu_utc));
  },

  async log(entry: {
    pengguna: string;
    role: UserRole;
    modul: string;
    aksi: string;
    detail: string;
    status?: ActivityStatus;
  }): Promise<ActivityLog> {
    const logs = readStorage<ActivityLog[]>(
      STORAGE_KEYS.ACTIVITY,
      getInitialActivityLogs
    );
    const created: ActivityLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      waktu_utc: new Date().toISOString(),
      status: entry.status ?? 'Success',
      pengguna: entry.pengguna,
      role: entry.role,
      modul: entry.modul,
      aksi: entry.aksi,
      detail: entry.detail,
    };
    const next = [created, ...logs].slice(0, 300);
    writeStorage(STORAGE_KEYS.ACTIVITY, next);
    return created;
  },

  async clearAll(): Promise<void> {
    writeStorage(STORAGE_KEYS.ACTIVITY, getInitialActivityLogs());
  },
};
