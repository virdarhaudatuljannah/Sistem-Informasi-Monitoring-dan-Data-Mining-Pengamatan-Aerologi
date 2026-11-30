import { INITIAL_SETTINGS } from '@/src/data/initialData';
import { validatePibalRow, validateRasonRow } from '@/src/lib/aerologiValidation';
import {
  ActivityLog,
  PibalObservation,
  RasonObservation,
  StationSettings,
  UserAccount,
} from '@/src/types/aerologi';
import { apiRequest } from './apiClient';
import { STORAGE_KEYS } from './storageKeys';

export const SIMULATION_UPDATED_EVENT = 'bmkg-aerologi:simulation-updated';

export interface SimulationMetadata {
  startDate: string;
  endDate: string;
  rasonCount: number;
  pibalCount: number;
  createdAt: string;
}

export interface SimulationSeedResult {
  metadata: SimulationMetadata;
}

const SIMULATION_PERSONNEL = [
  'SIMULASI - Teknisi 01',
  'SIMULASI - Teknisi 02',
  'SIMULASI - Teknisi 03',
  'SIMULASI - Teknisi 04',
];

function readArray<T>(key: string): T[] {
  const raw = localStorage.getItem(key);
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Data tersimpan untuk "${key}" tidak dapat dibaca.`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`Data tersimpan untuk "${key}" tidak valid.`);
  }
  return parsed as T[];
}

function readSettings(): StationSettings {
  const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
  if (raw === null) return INITIAL_SETTINGS;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Pengaturan tersimpan tidak dapat dibaca.');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Pengaturan tersimpan tidak valid.');
  }

  const saved = parsed as Partial<StationSettings>;
  return {
    ...INITIAL_SETTINGS,
    ...saved,
    petugas_daftar: Array.isArray(saved.petugas_daftar)
      ? saved.petugas_daftar
      : INITIAL_SETTINGS.petugas_daftar,
    ttd_rason: { ...INITIAL_SETTINGS.ttd_rason, ...(saved.ttd_rason ?? {}) },
    ttd_pibal: { ...INITIAL_SETTINGS.ttd_pibal, ...(saved.ttd_pibal ?? {}) },
    ttd_gabungan: {
      ...INITIAL_SETTINGS.ttd_gabungan,
      ...(saved.ttd_gabungan ?? {}),
    },
  };
}

function readMetadata(): SimulationMetadata | null {
  const raw = localStorage.getItem(STORAGE_KEYS.SIMULATION);
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Metadata data simulasi tidak dapat dibaca.');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Metadata data simulasi tidak valid.');
  }
  return parsed as SimulationMetadata;
}

function commitStorage(entries: Array<[string, string | null]>): void {
  const previous = new Map(
    entries.map(([key]) => [key, localStorage.getItem(key)])
  );
  const written: string[] = [];

  try {
    for (const [key, value] of entries) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      written.push(key);
    }
  } catch (error) {
    const rollbackFailures: string[] = [];
    for (const key of written.reverse()) {
      try {
        const oldValue = previous.get(key);
        if (oldValue === null || oldValue === undefined) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, oldValue);
        }
      } catch {
        rollbackFailures.push(key);
      }
    }
    const reason =
      error instanceof Error ? error.message : 'Kesalahan penyimpanan lokal.';
    if (rollbackFailures.length > 0) {
      throw new Error(
        `Gagal menyimpan data simulasi (${reason}); pemulihan gagal untuk: ${rollbackFailures.join(', ')}.`
      );
    }
    throw new Error(`Gagal menyimpan data simulasi: ${reason}`);
  }
}

function randomGenerator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomInt(random: () => number, min: number, max: number): number {
  return Math.floor(random() * (max - min + 1)) + min;
}

function randomDecimal(
  random: () => number,
  min: number,
  max: number,
  precision = 1
): number {
  const scale = 10 ** precision;
  return Math.round((min + random() * (max - min)) * scale) / scale;
}

function makeDotTime(totalSeconds: number): string {
  const secondsInDay = 24 * 60 * 60;
  const normalized = ((totalSeconds % secondsInDay) + secondsInDay) % secondsInDay;
  const hours = Math.floor(normalized / 3600);
  const minutes = Math.floor((normalized % 3600) / 60);
  const seconds = normalized % 60;
  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, '0'))
    .join('.');
}

function dateList(startDate: string, endDate: string): Array<{ date: string; index: number }> {
  const start = Date.parse(`${startDate}T00:00:00.000Z`);
  const end = Date.parse(`${endDate}T00:00:00.000Z`);
  const dates: Array<{ date: string; index: number }> = [];
  for (let timestamp = start, index = 0; timestamp <= end; timestamp += 86_400_000, index += 1) {
    dates.push({ date: new Date(timestamp).toISOString().slice(0, 10), index });
  }
  return dates;
}

function makeRasonRows(
  dates: Array<{ date: string; index: number }>,
  existingRows: RasonObservation[]
): RasonObservation[] {
  const existingNoTr = new Set(existingRows.map((row) => row.no_tr));
  let nextNoTr = 8_100_000;
  const rows: RasonObservation[] = [];

  for (const { date, index } of dates) {
    for (const [slotIndex, jam] of (['00', '12'] as const).entries()) {
      const sequence = index * 2 + slotIndex;
      const random = randomGenerator(20260701 + sequence * 97);
      let noTr = String(nextNoTr);
      while (existingNoTr.has(noTr)) {
        nextNoTr += 1;
        noTr = String(nextNoTr);
      }
      existingNoTr.add(noTr);
      nextNoTr += 1;

      const trouble = sequence % 61 === 0;
      const pending = !trouble && sequence % 73 === 0;
      const opsFeet = randomInt(random, 56_000, 103_000);
      const ops = trouble ? 'NIL' : String(opsFeet);
      const hourStart = jam === '00' ? 45 * 60 : 12 * 60 * 60 + 45 * 60;
      const tabPab = makeDotTime(hourStart + randomInt(random, 0, 45 * 60));
      const tcdPcd = makeDotTime(
        hourStart + randomInt(random, 5 * 60, 55 * 60)
      );
      const pressure = randomDecimal(random, 1006.8, 1011.4);
      const dryBulb =
        jam === '00'
          ? randomDecimal(random, 22.8, 26.2)
          : randomDecimal(random, 27.1, 31.2);
      const wetBulb = randomDecimal(random, dryBulb - 2.2, dryBulb - 0.6);
      const clouds = [
        ['2Sc', '1As', '1Ci'],
        ['3Cu', '2Ac', '/'],
        ['4CuSc', '/', '2Cs'],
        ['2Sc', '3Ac', '1Ci'],
        ['/', '2As', '2Ci'],
      ][randomInt(random, 0, 4)];
      const row: RasonObservation = {
        id: `sim-rason-${date}-${jam}`,
        tanggal: date,
        jam_utc: jam,
        tab_pab: tabPab,
        tcd_pcd: tcdPcd,
        b_putih: randomInt(random, 1, 2),
        trf: 1,
        parasut: randomInt(random, 0, 1),
        ket_harian: '',
        pressure,
        bk: dryBulb,
        bb: wetBulb,
        rh: jam === '00' ? randomInt(random, 82, 97) : randomInt(random, 66, 89),
        arah_angin: randomInt(random, 0, 359),
        kecepatan_angin:
          jam === '00'
            ? randomDecimal(random, 0.3, 7.2)
            : randomDecimal(random, 1, 12.5),
        awan_l: clouds[0],
        awan_m: clouds[1],
        awan_h: clouds[2],
        present_weather: ['1', '2', '3', '21', '60', '61', '63', '96'][
          randomInt(random, 0, 7)
        ],
        frek: randomDecimal(random, jam === '00' ? 403.08 : 403.28, jam === '00' ? 403.29 : 403.53, 5),
        delta_t: randomDecimal(random, -0.42, 0.38, 2),
        delta_rh: randomDecimal(random, 2.4, 9.8),
        delta_h: randomDecimal(random, -8.8, 8.6),
        ops,
        press_akhir:
          trouble || pending
            ? null
            : randomDecimal(random, 11.2, 58.6),
        keterangan: trouble
          ? 'N.S'
          : ['I.P', 'I.P', 'M.T', 'M.T', 'N.S'][randomInt(random, 0, 4)],
        no_tr: noTr,
        foto_no_tr: null,
        petugas:
          `${SIMULATION_PERSONNEL[sequence % SIMULATION_PERSONNEL.length]}/` +
          `${SIMULATION_PERSONNEL[(sequence + 1) % SIMULATION_PERSONNEL.length]}`,
        status: 'Completed',
        status_data: 'Lengkap',
        is_simulasi: true,
      };
      const validation = validateRasonRow(row, [...existingRows, ...rows]);
      if (validation.errorMessages.length > 0) {
        throw new Error(
          `Data simulasi RASON ${date} ${jam} tidak valid: ${validation.errorMessages.join(' ')}`
        );
      }
      row.status = validation.status;
      row.status_data = validation.status_data;
      rows.push(row);
    }
  }

  return rows;
}

function makePibalRows(
  dates: Array<{ date: string; index: number }>
): PibalObservation[] {
  const rows: PibalObservation[] = [];
  const codes = ['LIC', 'RA', 'BB', 'MLC', 'LL'];

  for (const { date, index } of dates) {
    for (const [slotIndex, jam] of (['06', '18'] as const).entries()) {
      const sequence = index * 2 + slotIndex;
      const random = randomGenerator(20260731 + sequence * 131);
      const trouble = sequence % 67 === 0;
      const row: PibalObservation = {
        id: `sim-pibal-${date}-${jam}`,
        tanggal: date,
        jam_utc: jam,
        b_merah: randomInt(random, 1, 3),
        lampion: randomInt(random, 1, 2),
        ops: trouble ? 'NIL' : String(randomInt(random, 5_000, 26_000)),
        ket_kode: codes[randomInt(random, 0, codes.length - 1)],
        bmkg_soft: makeDotTime(
          Number(jam) * 3600 + randomInt(random, 0, 28 * 60)
        ),
        petugas: SIMULATION_PERSONNEL[sequence % SIMULATION_PERSONNEL.length],
        keterangan:
          sequence % 29 === 0
            ? 'SIMULASI: pembacaan balon mengalami keterlambatan ringan.'
            : '',
        dokumen_lampiran: null,
        status: 'Completed',
        status_data: 'Lengkap',
        is_simulasi: true,
      };
      const validation = validatePibalRow(row);
      if (validation.errorMessages.length > 0) {
        throw new Error(
          `Data simulasi PIBAL ${date} ${jam} tidak valid: ${validation.errorMessages.join(' ')}`
        );
      }
      row.status = validation.status;
      row.status_data = validation.status_data;
      rows.push(row);
    }
  }

  return rows;
}

function makeActivityLogs(createdAt: string): ActivityLog[] {
  return Array.from({ length: 12 }, (_, index) => {
    const isAdmin = index === 0;
    const month = Math.floor(index / 2) + 7;
    return {
      id: `sim-log-2026-${String(month).padStart(2, '0')}-${index + 1}`,
      waktu_utc: createdAt,
      pengguna: isAdmin
        ? 'SIMULASI - Administrator'
        : SIMULATION_PERSONNEL[(index - 1) % SIMULATION_PERSONNEL.length],
      role: isAdmin ? 'ADMIN' : 'TEKNISI',
      modul: 'Data Simulasi',
      aksi: index % 2 === 0 ? 'Tambah Data RASON' : 'Tambah Data PIBAL',
      detail: `Aktivitas contoh bulan ${month} 2026. Data ini dibuat untuk simulasi dan bukan catatan operasional.`,
      status: index % 5 === 0 ? 'Warning' : 'Success',
      is_simulasi: true,
    };
  });
}

function commitAndNotify(entries: Array<[string, string | null]>): void {
  commitStorage(entries);
  window.dispatchEvent(new Event(SIMULATION_UPDATED_EVENT));
}

export const simulationDataService = {
  getMetadata(): SimulationMetadata | null {
    return readMetadata();
  },

  seedJulDec2026(): SimulationSeedResult {
    if (readMetadata()) {
      throw new Error('Data simulasi sudah tersedia. Hapus data simulasi sebelum membuat ulang.');
    }

    const existingRason = readArray<RasonObservation>(STORAGE_KEYS.RASON);
    const existingPibal = readArray<PibalObservation>(STORAGE_KEYS.PIBAL);
    const existingActivity = readArray<ActivityLog>(STORAGE_KEYS.ACTIVITY);
    if (
      existingRason.some((row) => row.is_simulasi) ||
      existingPibal.some((row) => row.is_simulasi) ||
      existingActivity.some((activity) => activity.is_simulasi)
    ) {
      throw new Error(
        'Sebagian data simulasi sudah ada. Hapus data simulasi terlebih dahulu agar tidak terjadi duplikasi.'
      );
    }

    const createdAt = new Date().toISOString();
    const dates = dateList('2026-07-01', '2026-12-31');
    const rasonRows = makeRasonRows(dates, existingRason);
    const pibalRows = makePibalRows(dates);
    const activityRows = makeActivityLogs(createdAt);
    const settings = readSettings();
    const nextSettings: StationSettings = {
      ...settings,
      petugas_daftar: Array.from(
        new Set([...settings.petugas_daftar, ...SIMULATION_PERSONNEL])
      ),
    };
    const metadata: SimulationMetadata = {
      startDate: '2026-07-01',
      endDate: '2026-12-31',
      rasonCount: rasonRows.length,
      pibalCount: pibalRows.length,
      createdAt,
    };

    commitAndNotify([
      [STORAGE_KEYS.RASON, JSON.stringify([...rasonRows, ...existingRason])],
      [STORAGE_KEYS.PIBAL, JSON.stringify([...pibalRows, ...existingPibal])],
      [STORAGE_KEYS.ACTIVITY, JSON.stringify([...activityRows, ...existingActivity])],
      [STORAGE_KEYS.SETTINGS, JSON.stringify(nextSettings)],
      [STORAGE_KEYS.SIMULATION, JSON.stringify(metadata)],
    ]);

    return { metadata };
  },

  async clear(): Promise<SimulationMetadata | null> {
    const metadata = readMetadata();
    const rasonRows = readArray<RasonObservation>(STORAGE_KEYS.RASON);
    const pibalRows = readArray<PibalObservation>(STORAGE_KEYS.PIBAL);
    await Promise.all([
      ...rasonRows
        .filter((row) => row.is_simulasi)
        .map((row) =>
          apiRequest(`/api/rason/${encodeURIComponent(row.id)}`, {
            method: 'DELETE',
          })
        ),
      ...pibalRows
        .filter((row) => row.is_simulasi)
        .map((row) =>
          apiRequest(`/api/pibal/${encodeURIComponent(row.id)}`, {
            method: 'DELETE',
          })
        ),
    ]);
    const existingUsers = readArray<UserAccount>(STORAGE_KEYS.USERS);
    const activityRows = readArray<ActivityLog>(STORAGE_KEYS.ACTIVITY);
    const settings = readSettings();
    const nextSettings: StationSettings = {
      ...settings,
      petugas_daftar: settings.petugas_daftar.filter(
        (name) => !name.startsWith('SIMULASI - ')
      ),
    };

    commitAndNotify([
      [
        STORAGE_KEYS.RASON,
        JSON.stringify(rasonRows.filter((row) => !row.is_simulasi)),
      ],
      [
        STORAGE_KEYS.PIBAL,
        JSON.stringify(pibalRows.filter((row) => !row.is_simulasi)),
      ],
      [
        STORAGE_KEYS.USERS,
        JSON.stringify(existingUsers.filter((account) => !account.is_simulasi)),
      ],
      [
        STORAGE_KEYS.ACTIVITY,
        JSON.stringify(activityRows.filter((activity) => !activity.is_simulasi)),
      ],
      [STORAGE_KEYS.SETTINGS, JSON.stringify(nextSettings)],
      [STORAGE_KEYS.SIMULATION, null],
    ]);

    return metadata;
  },
};
