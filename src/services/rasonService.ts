import { generateMockRasonData } from '@/src/data/mockData';
import { RasonObservation } from '@/src/types/aerologi';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';

function normalizeRasonRow(r: Partial<RasonObservation> & { id: string }): RasonObservation {
  const status = r.status ?? 'Completed';
  return {
    id: r.id,
    tanggal: r.tanggal ?? '',
    jam_utc: r.jam_utc ?? '00 UTC',
    tab_pab: r.tab_pab ?? 'TAB-01',
    tcd_pcd: r.tcd_pcd ?? 'TCD-01',
    b_putih: r.b_putih ?? '200 gr (Demo)',
    trf: r.trf ?? 'Normal',
    parasut: r.parasut ?? 'Standar Baik',
    ket_harian: r.ket_harian ?? 'Kondisi permukaan terpantau baik.',
    pressure: r.pressure ?? 1009.0,
    bk: r.bk ?? 25.0,
    bb: r.bb ?? 24.0,
    rh: r.rh ?? 85,
    arah_angin: r.arah_angin ?? 90,
    kecepatan_angin: r.kecepatan_angin ?? 4,
    awan_l: r.awan_l ?? 'Cu 2/8',
    awan_m: r.awan_m ?? 'Ac 1/8',
    awan_h: r.awan_h ?? 'Ci 1/8',
    present_weather: r.present_weather ?? '02 - Cerah Berawan',
    frek: r.frek ?? 403.10024,
    delta_t: r.delta_t ?? 0.05,
    delta_rh: r.delta_rh ?? 2.5,
    delta_h: r.delta_h ?? -1.5,
    ops: r.ops ?? 's/d 98603',
    press_akhir: r.press_akhir ?? 11.7,
    no_tr: r.no_tr ?? 'TR-DEMO-0001',
    foto_no_tr: r.foto_no_tr ?? null,
    petugas: r.petugas ?? 'Petugas A',
    status,
    status_data: r.status_data ?? (status === 'Pending' ? 'Belum Lengkap' : 'Lengkap'),
    keterangan: r.keterangan ?? '-',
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
    );
    const created: RasonObservation = normalizeRasonRow({
      ...payload,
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
    );
    const idx = rows.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error('Data RASON tidak ditemukan.');
    }
    const updated: RasonObservation = normalizeRasonRow({
      ...rows[idx],
      ...patch,
      id: rows[idx].id,
    });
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
    );
    const created = items.map((item, i) =>
      normalizeRasonRow({
        ...item,
        id: `rason-imp-${Date.now()}-${i}`,
      })
    );
    writeStorage(STORAGE_KEYS.RASON, [...created, ...rows]);
    return created;
  },

  async resetDemo(): Promise<RasonObservation[]> {
    const fresh = generateMockRasonData();
    writeStorage(STORAGE_KEYS.RASON, fresh);
    return fresh;
  },
};
