export const STORAGE_KEYS = {
  SESSION: 'bmkg_aerologi_session_v1',
  USERS: 'bmkg_aerologi_users_v1',
  RASON: 'bmkg_aerologi_rason_v2',
  PIBAL: 'bmkg_aerologi_pibal_v2',
  ACTIVITY: 'bmkg_aerologi_activity_v2',
  MINING: 'bmkg_aerologi_mining_v2',
  SETTINGS: 'bmkg_aerologi_settings_v2',
  LAST_CHART: 'bmkg_aerologi_last_chart_v2',
  SIMULATION: 'bmkg_aerologi_simulation_v1',
} as const;

const SAMPLE_CLEANUP_KEY = 'bmkg_aerologi_sample_cleanup_v3';
const SAMPLE_USER_IDS = new Set(['usr-admin-01', 'usr-tek-01', 'usr-tek-02']);
const SAMPLE_ACTIVITY_IDS = new Set(['log-init-01', 'log-init-02', 'log-init-03']);

function readStoredArray(
  key: string
): Array<Record<string, unknown>> | null {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(`Data tersimpan untuk "${key}" tidak valid.`);
  }
  return parsed.filter(
    (item): item is Record<string, unknown> =>
      item !== null && typeof item === 'object'
  );
}

function writeStoredArray(
  key: string,
  rows: Array<Record<string, unknown>>
): void {
  localStorage.setItem(key, JSON.stringify(rows));
}

export function removeLegacySampleArtifacts(): void {
  if (localStorage.getItem(SAMPLE_CLEANUP_KEY) === 'complete') return;

  const removedUserIds = new Set<string>();
  const users = readStoredArray(STORAGE_KEYS.USERS);
  if (users) {
    const remaining = users.filter((user) => {
      const id = String(user.id ?? '');
      const isSample = SAMPLE_USER_IDS.has(id);
      if (isSample && id) removedUserIds.add(id);
      return !isSample;
    });
    if (remaining.length !== users.length) {
      writeStoredArray(STORAGE_KEYS.USERS, remaining);
    }
  }

  const rasonRows = readStoredArray(STORAGE_KEYS.RASON);
  if (rasonRows) {
    const remaining = rasonRows.filter(
      (row) => !/^rason-\d{4}-\d{2}-\d{2}-(00|12)$/.test(String(row.id ?? ''))
    );
    if (remaining.length !== rasonRows.length) {
      writeStoredArray(STORAGE_KEYS.RASON, remaining);
    }
  }

  const pibalRows = readStoredArray(STORAGE_KEYS.PIBAL);
  if (pibalRows) {
    const remaining = pibalRows.filter(
      (row) => !/^pibal-\d{4}-\d{2}-\d{2}-(06|18)$/.test(String(row.id ?? ''))
    );
    if (remaining.length !== pibalRows.length) {
      writeStoredArray(STORAGE_KEYS.PIBAL, remaining);
    }
  }

  const activityRows = readStoredArray(STORAGE_KEYS.ACTIVITY);
  if (activityRows) {
    const remaining = activityRows.filter(
      (row) =>
        !SAMPLE_ACTIVITY_IDS.has(String(row.id ?? ''))
    );
    if (remaining.length !== activityRows.length) {
      writeStoredArray(STORAGE_KEYS.ACTIVITY, remaining);
    }
  }

  const rawSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
  if (rawSettings !== null) {
    const settings: unknown = JSON.parse(rawSettings);
    if (settings === null || typeof settings !== 'object') {
      throw new Error('Pengaturan tersimpan tidak valid.');
    }
    const value = settings as Record<string, unknown>;
    if (Array.isArray(value.petugas_daftar)) {
      value.petugas_daftar = value.petugas_daftar.filter(
        (name) => !/^Petugas [ABC]$/i.test(String(name))
      );
    }
    for (const key of ['ttd_rason', 'ttd_pibal', 'ttd_gabungan']) {
      const pair = value[key];
      if (pair === null || typeof pair !== 'object') continue;
      const signatory = pair as Record<string, unknown>;
      for (const side of ['kiri', 'kanan']) {
        const nameKey = `${side}_nama`;
        const nipKey = `${side}_nip`;
        if (/^nama\b/i.test(String(signatory[nameKey] ?? ''))) {
          signatory[nameKey] = '';
        }
        if (/^0{10,}[1-3]?$/.test(String(signatory[nipKey] ?? '').replace(/\D/g, ''))) {
          signatory[nipKey] = '';
        }
      }
    }
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(value));
  }

  const rawSession = localStorage.getItem(STORAGE_KEYS.SESSION);
  if (rawSession !== null) {
    const session: unknown = JSON.parse(rawSession);
    if (session !== null && typeof session === 'object') {
      const user = (session as Record<string, unknown>).user;
      if (user !== null && typeof user === 'object') {
        const account = user as Record<string, unknown>;
        if (
          removedUserIds.has(String(account.id ?? '')) ||
          SAMPLE_USER_IDS.has(String(account.id ?? ''))
        ) {
          localStorage.removeItem(STORAGE_KEYS.SESSION);
        }
      }
    }
  }

  localStorage.setItem(SAMPLE_CLEANUP_KEY, 'complete');
}

export function readStorage<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const initial = fallback();
      localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

export function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan jika kuota penyimpanan penuh
  }
}
