import { validateRasonRow } from '@/src/lib/aerologiValidation';
import { RasonObservation, UploadedMedia } from '@/src/types/aerologi';
import { apiRequest } from './apiClient';
import { STORAGE_KEYS } from './storageKeys';

function normalizeUploadedMedia(value: unknown): UploadedMedia | null {
  if (value === null || value === undefined || value === '') return null;

  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      throw new Error('Foto NO TR dari server memiliki format yang tidak valid.');
    }
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Foto NO TR dari server memiliki format yang tidak valid.');
  }

  const media = parsed as Partial<UploadedMedia>;
  if (
    typeof media.name !== 'string' ||
    typeof media.type !== 'string' ||
    typeof media.dataUrl !== 'string' ||
    typeof media.size !== 'number'
  ) {
    throw new Error('Foto NO TR dari server memiliki data yang tidak lengkap.');
  }
  return {
    name: media.name,
    type: media.type,
    size: media.size,
    dataUrl: media.dataUrl,
  };
}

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
    foto_no_tr: normalizeUploadedMedia(r.foto_no_tr),
    petugas: r.petugas ?? '',
    status,
    status_data: r.status_data ?? (status === 'Pending' ? 'Belum Lengkap' : 'Lengkap'),
    is_outlier: Boolean(r.is_outlier),
    is_simulasi:
      r.is_simulasi === undefined
        ? r.id.startsWith('sim-rason-') || (r.petugas ?? '').startsWith('SIMULASI -')
        : Boolean(r.is_simulasi),
  };
}

function readLocalRasonRows(): RasonObservation[] {
  const raw = localStorage.getItem(STORAGE_KEYS.RASON);
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Data RASON lokal tidak dapat dibaca untuk disinkronkan.');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('Data RASON lokal tidak valid untuk disinkronkan.');
  }
  return parsed.map((value, index) => {
    if (
      value === null ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      typeof (value as { id?: unknown }).id !== 'string'
    ) {
      throw new Error(`Data RASON lokal ke-${index + 1} tidak memiliki ID yang valid.`);
    }
    return normalizeRasonRow(value as Partial<RasonObservation> & { id: string });
  });
}

async function syncMissingLocalRasonRows(
  databaseRows: RasonObservation[]
): Promise<RasonObservation[]> {
  const existingSlots = new Set(
    databaseRows.map((row) => `${row.tanggal.slice(0, 10)}|${row.jam_utc}`)
  );
  const candidates = readLocalRasonRows().filter(
    (row) => !existingSlots.has(`${row.tanggal.slice(0, 10)}|${row.jam_utc}`)
  );
  if (candidates.length === 0) return databaseRows;

  const existingIds = new Set(databaseRows.map((row) => row.id));
  const existingTransmitters = new Set(
    databaseRows.map((row) => row.no_tr).filter(Boolean)
  );
  const candidateSlots = new Set<string>();
  const candidateIds = new Set<string>();
  const candidateTransmitters = new Set<string>();
  for (const row of candidates) {
    const slot = `${row.tanggal.slice(0, 10)}|${row.jam_utc}`;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(row.tanggal) ||
      existingIds.has(row.id) ||
      candidateIds.has(row.id) ||
      candidateSlots.has(slot)
    ) {
      throw new Error('Sinkronisasi RASON dihentikan karena ada tanggal atau ID duplikat.');
    }
    if (
      row.no_tr &&
      (existingTransmitters.has(row.no_tr) || candidateTransmitters.has(row.no_tr))
    ) {
      throw new Error(
        `Sinkronisasi RASON dihentikan: NO TR ${row.no_tr} sudah digunakan.`
      );
    }
    candidateIds.add(row.id);
    candidateSlots.add(slot);
    if (row.no_tr) candidateTransmitters.add(row.no_tr);
  }

  await Promise.all(
    candidates.map((row) =>
      apiRequest('/api/rason', {
        method: 'POST',
        body: JSON.stringify(row),
      })
    )
  );
  return [...databaseRows, ...candidates];
}

export const rasonService = {
  async list(): Promise<RasonObservation[]> {
    const databaseRows = (
      await apiRequest<Array<Partial<RasonObservation> & { id: string }>>('/api/rason')
    ).map(normalizeRasonRow);
    const rows = await syncMissingLocalRasonRows(databaseRows);
    return [...rows].sort((a, b) => {
      if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
      return b.jam_utc.localeCompare(a.jam_utc);
    });
  },

  async create(
    payload: Omit<RasonObservation, 'id'>
  ): Promise<RasonObservation> {
    const rows = await this.list();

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
    await apiRequest('/api/rason', {
      method: 'POST',
      body: JSON.stringify(created),
    });
    return created;
  },

  async update(
    id: string,
    patch: Partial<Omit<RasonObservation, 'id'>>
  ): Promise<RasonObservation> {
    const rows = await this.list();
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
    await apiRequest('/api/rason', {
      method: 'POST',
      body: JSON.stringify(updated),
    });
    return updated;
  },

  async remove(id: string): Promise<void> {
    await apiRequest(`/api/rason/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async bulkInsert(
    items: Array<Omit<RasonObservation, 'id'>>
  ): Promise<RasonObservation[]> {
    const rows = await this.list();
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
    await Promise.all(
      created.map((row) =>
        apiRequest('/api/rason', {
          method: 'POST',
          body: JSON.stringify(row),
        })
      )
    );
    return created;
  },
};
