import { generateMockPibalData } from '@/src/data/mockData';
import { validatePibalRow } from '@/src/lib/aerologiValidation';
import { PibalObservation } from '@/src/types/aerologi';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';

function normalizePibalJam(val: unknown): '06' | '18' {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === '18' || s.startsWith('18')) return '18';
  return '06';
}

function normalizePibalRow(
  p: Partial<PibalObservation> & { id: string }
): PibalObservation {
  const ops = p.ops !== undefined ? String(p.ops) : '';
  const status = p.status ?? (ops.toUpperCase() === 'NIL' ? 'Trouble' : 'Completed');
  return {
    id: p.id,
    tanggal: p.tanggal ?? '',
    jam_utc: normalizePibalJam(p.jam_utc),
    b_merah: Number.isFinite(Number(p.b_merah)) ? Math.max(0, Math.round(Number(p.b_merah))) : 0,
    lampion: Number.isFinite(Number(p.lampion)) ? Math.max(0, Math.round(Number(p.lampion))) : 0,
    ops,
    ket_kode: p.ket_kode ?? '',
    bmkg_soft: p.bmkg_soft ?? '',
    petugas: p.petugas ?? '',
    keterangan: p.keterangan ?? '',
    dokumen_lampiran: p.dokumen_lampiran ?? null,
    status,
    status_data:
      p.status_data ?? (status === 'Pending' ? 'Belum Lengkap' : 'Lengkap'),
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
    ).map(normalizePibalRow);
    const validation = validatePibalRow(payload);
    const created: PibalObservation = normalizePibalRow({
      ...payload,
      status: payload.status ?? validation.status,
      status_data: validation.status_data,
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
    ).map(normalizePibalRow);
    const idx = rows.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error('Data PIBAL tidak ditemukan.');
    }
    const merged = normalizePibalRow({
      ...rows[idx],
      ...patch,
      id: rows[idx].id,
    });
    const validation = validatePibalRow(merged);
    const updated: PibalObservation = {
      ...merged,
      status: patch.status ?? validation.status,
      status_data: validation.status_data,
    };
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
    ).map(normalizePibalRow);
    const created = items.map((item, i) => {
      const candidate = normalizePibalRow({
        ...item,
        id: `pibal-imp-${Date.now()}-${i}`,
      });
      const validation = validatePibalRow(candidate);
      return {
        ...candidate,
        status: item.status ?? validation.status,
        status_data: validation.status_data,
      };
    });
    writeStorage(STORAGE_KEYS.PIBAL, [...created, ...rows]);
    return created;
  },

  async resetDemo(): Promise<PibalObservation[]> {
    const fresh = generateMockPibalData();
    writeStorage(STORAGE_KEYS.PIBAL, fresh);
    return fresh;
  },
};
