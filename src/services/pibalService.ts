import { validatePibalRow } from '@/src/lib/aerologiValidation';
import { PibalObservation, UploadedMedia } from '@/src/types/aerologi';
import { apiRequest } from './apiClient';
import { STORAGE_KEYS } from './storageKeys';

function normalizeUploadedMedia(value: unknown): UploadedMedia | null {
  if (value === null || value === undefined || value === '') return null;

  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      throw new Error('Lampiran PIBAL dari server memiliki format yang tidak valid.');
    }
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Lampiran PIBAL dari server memiliki format yang tidak valid.');
  }

  const media = parsed as Partial<UploadedMedia>;
  if (
    typeof media.name !== 'string' ||
    typeof media.type !== 'string' ||
    typeof media.dataUrl !== 'string' ||
    typeof media.size !== 'number'
  ) {
    throw new Error('Lampiran PIBAL dari server memiliki data yang tidak lengkap.');
  }
  return {
    name: media.name,
    type: media.type,
    size: media.size,
    dataUrl: media.dataUrl,
  };
}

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
    dokumen_lampiran: normalizeUploadedMedia(p.dokumen_lampiran),
    status,
    status_data:
      p.status_data ?? (status === 'Pending' ? 'Belum Lengkap' : 'Lengkap'),
    is_simulasi:
      p.is_simulasi === undefined
        ? p.id.startsWith('sim-pibal-') || (p.petugas ?? '').startsWith('SIMULASI -')
        : Boolean(p.is_simulasi),
  };
}

function readLocalPibalRows(): PibalObservation[] {
  const raw = localStorage.getItem(STORAGE_KEYS.PIBAL);
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Data PIBAL lokal tidak dapat dibaca untuk disinkronkan.');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('Data PIBAL lokal tidak valid untuk disinkronkan.');
  }
  return parsed.map((value, index) => {
    if (
      value === null ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      typeof (value as { id?: unknown }).id !== 'string'
    ) {
      throw new Error(`Data PIBAL lokal ke-${index + 1} tidak memiliki ID yang valid.`);
    }
    return normalizePibalRow(value as Partial<PibalObservation> & { id: string });
  });
}

async function syncMissingLocalPibalRows(
  databaseRows: PibalObservation[]
): Promise<PibalObservation[]> {
  const existingSlots = new Set(
    databaseRows.map((row) => `${row.tanggal.slice(0, 10)}|${row.jam_utc}`)
  );
  const candidates = readLocalPibalRows().filter(
    (row) => !existingSlots.has(`${row.tanggal.slice(0, 10)}|${row.jam_utc}`)
  );
  if (candidates.length === 0) return databaseRows;

  const existingIds = new Set(databaseRows.map((row) => row.id));
  const candidateIds = new Set<string>();
  const candidateSlots = new Set<string>();
  for (const row of candidates) {
    const slot = `${row.tanggal.slice(0, 10)}|${row.jam_utc}`;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(row.tanggal) ||
      existingIds.has(row.id) ||
      candidateIds.has(row.id) ||
      candidateSlots.has(slot)
    ) {
      throw new Error('Sinkronisasi PIBAL dihentikan karena ada tanggal atau ID duplikat.');
    }
    candidateIds.add(row.id);
    candidateSlots.add(slot);
  }

  await Promise.all(
    candidates.map((row) =>
      apiRequest('/api/pibal', {
        method: 'POST',
        body: JSON.stringify(row),
      })
    )
  );
  return [...databaseRows, ...candidates];
}

export const pibalService = {
  async list(): Promise<PibalObservation[]> {
    const databaseRows = (
      await apiRequest<Array<Partial<PibalObservation> & { id: string }>>('/api/pibal')
    ).map(normalizePibalRow);
    const rows = await syncMissingLocalPibalRows(databaseRows);
    return [...rows].sort((a, b) => {
      if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
      return b.jam_utc.localeCompare(a.jam_utc);
    });
  },

  async create(
    payload: Omit<PibalObservation, 'id'>
  ): Promise<PibalObservation> {
    const validation = validatePibalRow(payload);
    const created: PibalObservation = normalizePibalRow({
      ...payload,
      status: payload.status ?? validation.status,
      status_data: validation.status_data,
      id: `pibal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    });
    await apiRequest('/api/pibal', {
      method: 'POST',
      body: JSON.stringify(created),
    });
    return created;
  },

  async update(
    id: string,
    patch: Partial<Omit<PibalObservation, 'id'>>
  ): Promise<PibalObservation> {
    const rows = await this.list();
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
    await apiRequest('/api/pibal', {
      method: 'POST',
      body: JSON.stringify(updated),
    });
    return updated;
  },

  async remove(id: string): Promise<void> {
    await apiRequest(`/api/pibal/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async bulkInsert(
    items: Array<Omit<PibalObservation, 'id'>>
  ): Promise<PibalObservation[]> {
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
    await Promise.all(
      created.map((row) =>
        apiRequest('/api/pibal', {
          method: 'POST',
          body: JSON.stringify(row),
        })
      )
    );
    return created;
  },
};
