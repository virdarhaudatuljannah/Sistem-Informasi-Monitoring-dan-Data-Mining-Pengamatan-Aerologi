import { INITIAL_SETTINGS } from '@/src/data/initialData';
import { StationSettings } from '@/src/types/aerologi';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';

function mergeSettings(raw: Partial<StationSettings>): StationSettings {
  return {
    ...INITIAL_SETTINGS,
    ...raw,
    ket_rason_opsi:
      raw.ket_rason_opsi && raw.ket_rason_opsi.length > 0
        ? raw.ket_rason_opsi
        : INITIAL_SETTINGS.ket_rason_opsi,
    ket_pibal_opsi:
      raw.ket_pibal_opsi && raw.ket_pibal_opsi.length > 0
        ? raw.ket_pibal_opsi
        : INITIAL_SETTINGS.ket_pibal_opsi,
    ttd_rason: { ...INITIAL_SETTINGS.ttd_rason, ...(raw.ttd_rason ?? {}) },
    ttd_pibal: { ...INITIAL_SETTINGS.ttd_pibal, ...(raw.ttd_pibal ?? {}) },
    ttd_gabungan: { ...INITIAL_SETTINGS.ttd_gabungan, ...(raw.ttd_gabungan ?? {}) },
  };
}

export const settingsService = {
  async get(): Promise<StationSettings> {
    const raw = readStorage<StationSettings>(
      STORAGE_KEYS.SETTINGS,
      () => INITIAL_SETTINGS
    );
    return mergeSettings(raw);
  },

  async save(settings: StationSettings): Promise<StationSettings> {
    const merged = mergeSettings(settings);
    writeStorage(STORAGE_KEYS.SETTINGS, merged);
    return merged;
  },

  async addKetOption(kind: 'rason' | 'pibal', kode: string): Promise<StationSettings> {
    const clean = kode.trim().toUpperCase();
    const cur = await this.get();
    if (!clean) return cur;
    if (kind === 'rason') {
      if (!cur.ket_rason_opsi.includes(clean)) {
        cur.ket_rason_opsi = [...cur.ket_rason_opsi, clean];
      }
    } else {
      if (!cur.ket_pibal_opsi.includes(clean)) {
        cur.ket_pibal_opsi = [...cur.ket_pibal_opsi, clean];
      }
    }
    return this.save(cur);
  },
};
