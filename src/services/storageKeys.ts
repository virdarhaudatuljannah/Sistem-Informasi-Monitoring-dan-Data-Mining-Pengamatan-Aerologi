export const STORAGE_KEYS = {
  SESSION: 'bmkg_aerologi_session_v1',
  USERS: 'bmkg_aerologi_users_v1',
  RASON: 'bmkg_aerologi_rason_v1',
  PIBAL: 'bmkg_aerologi_pibal_v1',
  ACTIVITY: 'bmkg_aerologi_activity_v1',
  MINING: 'bmkg_aerologi_mining_v1',
  SETTINGS: 'bmkg_aerologi_settings_v1',
  LAST_CHART: 'bmkg_aerologi_last_chart_v1',
} as const;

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
