import { generateMockRasonData } from '@/src/data/mockData';
import { validateRasonRow } from '@/src/lib/aerologiValidation';
import { RasonObservation } from '@/src/types/aerologi';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';

function normalizeRasonJam(val: unknown): '00' | '12' {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === '12' || s.startsWith('12')) return '12';
  return '00';
}

function normalizeRasonRow(
  r: Partial<RasonObservation> & { id: string }
): RasonObservation {
  const ops = r.ops !== undefined ? String(r.ops) : '';
  const status = r.status ?? (ops.toUpperCase() === 'NIL' ? 'Trouble' : 'Completed');
  return {
    id: r.id,
    tanggal: r.tanggal ?? '',
    jam_utc: normalizeRasonJam(r.jam_utc),
    tab_pab: r.tab_pab ?? '',
    tcd_pcd: r.tcd_pcd ?? '',
    b_putih: Number.isFinite(Number(r.b_putih)) ? Math.max(0, Math.round(Number(r.b_putih))) : 0,
    trf: Number.isFinite(Number(r.trf)) ? Math.max(0, Math.round(Number(r.trf))) : 0,
    parasut: Number.isFinite(Number(r.parasut)) ? Math.max(0, Math.round(Number(r.parasut))) : 0,
    ket_harian: r.ket_harian ?? '',
    pressure: r.pressure === null || r.pressure === undefined ? null : Number(r.pressure),
    bk: r.bk === null || r.bk === undefined ? null : Number(r.bk),
    bb: r.bb === null || r.bb === undefined ? null : Number(r.bb),
    rh: r.rh === null || r.rh === undefined ? null : Number(r.rh),
    arah_angin: r.arah_angin === null || r.arah_angin === undefined ? null : Number(r.arah_angin),
    kecepatan_angin:
      r.kecepatan_angin === null || r.kecepatan_angin === undefined
        ? null
        : Number(r.kecepatan_angin),
    awan_l: r.awan_l ?? '',
    awan_m: r.awan_m ?? '',
    awan_h: r.awan_h ?? '',
    present_weather: r.present_weather ?? '',
    frek: r.frek === null || r.frek === undefined ? null : Number(r.frek),
    delta_t: r.delta_t === null || r.delta_t === undefined ? null : Number(r.delta_t),
    delta_rh: r.delta_rh === null || r.delta_rh === undefined ? null : Number(r.delta_rh),
    delta_h: r.delta_h === null || r.delta_h === undefined ? null : Number(r.delta_h),
    ops,
    press_akhir:
      r.press_akhir === null || r.press_akhir === undefined ? null : Number(r.press_akhir),
    keterangan: r.keterangan ?? '',
    no_tr: String(r.no_tr ?? ''),
    foto_no_tr: r.foto_no_tr ?? null,
    petugas: r.petugas ?? '',
    status,
    status_data: r.status_data ?? (status === 'Pending' ? 'Belum Lengkap' : 'Lengkap'),
    is_outlier: r.is_outlier,
  };
}

export const rasonService = {
  async list(): Promise<RasonObservation[]> {
    const rows = readStorage<RasonObservation[]>(
      STORAGE_KEYS.RASON,
      generateMockRasonData
    ).map(normalizeRasonRow);
    return [...rows].sort((a, b) => {
      if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
      return b.jam_utc.localeCompare(a.jam_utc);
    });
  },

  async create(
    payload: Omit<RasonObservation, 'id'>
  ): Promise<RasonObservation> {
    const rows = readStorage<RasonObservation[]>(
      STORAGE_KEYS.RASON,
      generateMockRasonData
    ).map(normalizeRasonRow);

    const validation = validateRasonRow(payload, rows);
    if (validation.cellErrors.no_tr === 'NO TRANSMITER SUDAH ADA, CEK LAGI.') {
      throw new Error('NO TRANSMITER SUDAH ADA, CEK LAGI.');
    }

    const created: RasonObservation = normalizeRasonRow({
      ...payload,
      status: validation.status,
      status_data: validation.status_data,
      id: `rason-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    });
    writeStorage(STORAGE_KEYS.RASON, [created, ...rows]);
    return created;
  },

  async update(
    id: string,
    patch: Partial<Omit<RasonObservation, 'id'>>
  ): Promise<RasonObservation> {
    const rows = readStorage<RasonObservation[]>(
      STORAGE_KEYS.RASON,
      generateMockRasonData
    ).map(normalizeRasonRow);
    const idx = rows.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error('Data RASON tidak ditemukan.');
    }
    const merged = normalizeRasonRow({
      ...rows[idx],
      ...patch,
      id: rows[idx].id,
    });
    const validation = validateRasonRow(merged, rows, id);
    if (validation.cellErrors.no_tr === 'NO TRANSMITER SUDAH ADA, CEK LAGI.') {
      throw new Error('NO TRANSMITER SUDAH ADA, CEK LAGI.');
    }
    const updated: RasonObservation = {
      ...merged,
      status: patch.status ?? validation.status,
      status_data: validation.status_data,
    };
    const next = [...rows];
    next[idx] = updated;
    writeStorage(STORAGE_KEYS.RASON, next);
    return updated;
  },

  async remove(id: string): Promise<void> {
    const rows = readStorage<RasonObservation[]>(
      STORAGE_KEYS.RASON,
      generateMockRasonData
    );
    writeStorage(
      STORAGE_KEYS.RASON,
      rows.filter((r) => r.id !== id)
    );
  },

  async bulkInsert(
    items: Array<Omit<RasonObservation, 'id'>>
  ): Promise<RasonObservation[]> {
    const rows = readStorage<RasonObservation[]>(
      STORAGE_KEYS.RASON,
      generateMockRasonData
    ).map(normalizeRasonRow);
    const created: RasonObservation[] = [];
    for (let i = 0; i < items.length; i++) {
      const candidate = normalizeRasonRow({
        ...items[i],
        id: `rason-imp-${Date.now()}-${i}`,
      });
      const validation = validateRasonRow(candidate, [...created, ...rows]);
      created.push({
        ...candidate,
        status: items[i].status ?? validation.status,
        status_data: validation.status_data,
      });
    }
    writeStorage(STORAGE_KEYS.RASON, [...created, ...rows]);
    return created;
  },

  async resetDemo(): Promise<RasonObservation[]> {
    const fresh = generateMockRasonData();
    writeStorage(STORAGE_KEYS.RASON, fresh);
    return fresh;
  },
};
