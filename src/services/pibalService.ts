import { generateMockPibalData } from '@/src/data/mockData';
import { PibalObservation } from '@/src/types/aerologi';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';

function normalizePibalRow(
  p: Partial<PibalObservation> & { id: string }
): PibalObservation {
  const status = p.status ?? 'Completed';
  return {
    id: p.id,
    tanggal: p.tanggal ?? '',
    jam_utc: p.jam_utc ?? '00 UTC',
    status,
    status_data:
      p.status_data ?? (status === 'Pending' ? 'Belum Lengkap' : 'Lengkap'),
    petugas: p.petugas ?? 'Petugas B',
    keterangan: p.keterangan ?? '-',
    dokumen: p.dokumen ?? '-',
    dokumen_lampiran: p.dokumen_lampiran ?? null,
    parameter_dinamis: p.parameter_dinamis ?? [],
  };
}

export const pibalService = {
  async list(): Promise<PibalObservation[]> {
    const rows = readStorage<PibalObservation[]>(
      STORAGE_KEYS.PIBAL,
      generateMockPibalData
    ).map(normalizePibalRow);
    return [...rows].sort((a, b) => {
      if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
      return b.jam_utc.localeCompare(a.jam_utc);
    });
  },

  async create(
    payload: Omit<PibalObservation, 'id'>
  ): Promise<PibalObservation> {
    const rows = readStorage<PibalObservation[]>(
      STORAGE_KEYS.PIBAL,
      generateMockPibalData
    );
    const created: PibalObservation = normalizePibalRow({
      ...payload,
      id: `pibal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    });
    writeStorage(STORAGE_KEYS.PIBAL, [created, ...rows]);
    return created;
  },

  async update(
    id: string,
    patch: Partial<Omit<PibalObservation, 'id'>>
  ): Promise<PibalObservation> {
    const rows = readStorage<PibalObservation[]>(
      STORAGE_KEYS.PIBAL,
      generateMockPibalData
    );
    const idx = rows.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error('Data PIBAL tidak ditemukan.');
    }
    const updated: PibalObservation = normalizePibalRow({
      ...rows[idx],
      ...patch,
      id: rows[idx].id,
    });
    const next = [...rows];
    next[idx] = updated;
    writeStorage(STORAGE_KEYS.PIBAL, next);
    return updated;
  },

  async remove(id: string): Promise<void> {
    const rows = readStorage<PibalObservation[]>(
      STORAGE_KEYS.PIBAL,
      generateMockPibalData
    );
    writeStorage(
      STORAGE_KEYS.PIBAL,
      rows.filter((r) => r.id !== id)
    );
  },

  async bulkInsert(
    items: Array<Omit<PibalObservation, 'id'>>
  ): Promise<PibalObservation[]> {
    const rows = readStorage<PibalObservation[]>(
      STORAGE_KEYS.PIBAL,
      generateMockPibalData
    );
    const created = items.map((item, i) =>
      normalizePibalRow({
        ...item,
        id: `pibal-imp-${Date.now()}-${i}`,
      })
    );
    writeStorage(STORAGE_KEYS.PIBAL, [...created, ...rows]);
    return created;
  },

  async resetDemo(): Promise<PibalObservation[]> {
    const fresh = generateMockPibalData();
    writeStorage(STORAGE_KEYS.PIBAL, fresh);
    return fresh;
  },
};
