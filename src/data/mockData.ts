import {
  ActivityLog,
  JamUtc,
  ObservationStatus,
  PibalObservation,
  RasonObservation,
  StationSettings,
  UserAccount,
} from '@/src/types/aerologi';
import { getTodayUtcDateString, shiftUtcDate } from '@/src/lib/utils';

// PRNG deterministik agar data demo stabil dan realistis setiap kali di-seed
function createSeededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const PETUGAS_FIKTIF = ['Petugas A', 'Petugas B', 'Petugas C'];
const AWAN_L_OPSI = ['Cu 2/8', 'Cu 3/8', 'Sc 2/8', 'Cb 1/8', 'Nihil'];
const AWAN_M_OPSI = ['Ac 1/8', 'Ac 2/8', 'As 2/8', 'Nihil'];
const AWAN_H_OPSI = ['Ci 1/8', 'Ci 2/8', 'Cs 1/8', 'Nihil'];
const WEATHER_OPSI = [
  '02 - Cerah Berawan',
  '03 - Berawan',
  '15 - Hujan Terlihat Jauh',
  '21 - Hujan Ringan',
  '01 - Cerah',
];

export const INITIAL_USERS: UserAccount[] = [
  {
    id: 'usr-admin-01',
    username: 'admin',
    password: 'admin123',
    nama: 'Administrator Stasiun (Demo)',
    nip: '198801012010121001',
    role: 'ADMIN',
    aktif: true,
    dibuat_pada: '2026-01-10T00:00:00Z',
  },
  {
    id: 'usr-tek-01',
    username: 'teknisi',
    password: 'teknisi123',
    nama: 'Teknisi Aerologi (Demo)',
    nip: '199405152018011002',
    role: 'TEKNISI',
    aktif: true,
    dibuat_pada: '2026-01-15T00:00:00Z',
  },
  {
    id: 'usr-tek-02',
    username: 'petugas_a',
    password: 'petugas123',
    nama: 'Petugas A',
    nip: '199608202020122003',
    role: 'TEKNISI',
    aktif: true,
    dibuat_pada: '2026-02-01T00:00:00Z',
  },
];

export const INITIAL_SETTINGS: StationSettings = {
  nama_stasiun: 'Stasiun Meteorologi Kelas II Minangkabau',
  kode_wmo: '96163',
  lokasi: 'Padang Pariaman, Sumatera Barat',
  elevasi_m: 5,
  ambang_iqr: 1.5,
  default_k: 3,
  petugas_daftar: PETUGAS_FIKTIF,
};

export function generateMockRasonData(): RasonObservation[] {
  const rand = createSeededRandom(9616301);
  const todayUtc = getTodayUtcDateString();
  const rows: RasonObservation[] = [];

  for (let dayOffset = 59; dayOffset >= 0; dayOffset--) {
    const tanggal = shiftUtcDate(todayUtc, -dayOffset);
    const jamList: JamUtc[] = ['00 UTC', '12 UTC'];

    jamList.forEach((jam_utc, jamIdx) => {
      const idx = (59 - dayOffset) * 2 + jamIdx;
      const petugas = PETUGAS_FIKTIF[(dayOffset + jamIdx) % PETUGAS_FIKTIF.length];

      const baseTemp = jam_utc === '00 UTC' ? 24.4 : 27.6;
      let bk = Number((baseTemp + (rand() * 4.4 - 1.4)).toFixed(1));
      let bb = Number((bk - (0.6 + rand() * 2.1)).toFixed(1));
      let rh = Math.round(
        jam_utc === '00 UTC' ? 84 + rand() * 14 : 68 + rand() * 22
      );
      let pressure = Number((1007.2 + rand() * 4.2).toFixed(1));
      const arah_angin = Math.round(rand() * 355);
      let kecepatan_angin = Number((1.5 + rand() * 11.5).toFixed(1));

      bk = Math.min(32, Math.max(22, bk));
      bb = Math.min(bk - 0.3, Math.max(22, bb));
      rh = Math.min(98, Math.max(60, rh));
      pressure = Math.min(1012, Math.max(1005, pressure));

      let status: ObservationStatus = 'Completed';
      let is_outlier = false;
      let keterangan = 'Peluncuran radiosonde berjalan normal (data demo).';
      let ket_harian = 'Kondisi permukaan terpantau baik.';

      if (dayOffset === 0 && jam_utc === '12 UTC') {
        status = 'Pending';
        keterangan = 'Menunggu verifikasi data sounding 12 UTC.';
        ket_harian = 'Persiapan instrumen ground check.';
      } else if (dayOffset === 2 && jam_utc === '12 UTC') {
        status = 'Trouble';
        keterangan = 'Gangguan penerimaan sinyal telemetri pada ketinggian menengah.';
        ket_harian = 'Terdeteksi interferensi frekuensi awal.';
      } else if (dayOffset === 9 && jam_utc === '00 UTC') {
        status = 'Trouble';
        keterangan = 'Balon pecah dini sebelum mencapai level standar.';
      } else if (dayOffset === 18 && jam_utc === '12 UTC') {
        status = 'Trouble';
        keterangan = 'Kendala kalibrasi sensor ground check.';
      } else if (dayOffset === 27 && jam_utc === '00 UTC') {
        status = 'Pending';
        keterangan = 'Arsip rekaman sedang dilengkapi petugas.';
      } else if (dayOffset === 39 && jam_utc === '12 UTC') {
        status = 'Trouble';
        keterangan = 'Hujan lebat disertai angin kencang saat persiapan peluncuran.';
      }

      if (idx === 14 || idx === 47 || idx === 78 || idx === 103) {
        is_outlier = true;
        if (idx === 14) {
          pressure = 1001.4;
          kecepatan_angin = 19.8;
          keterangan = 'Anomali tekanan rendah & hembusan angin kencang (outlier demo).';
        } else if (idx === 47) {
          bk = 34.6;
          rh = 48;
          keterangan = 'Anomali suhu tinggi & kelembaban rendah (outlier demo).';
        } else if (idx === 78) {
          pressure = 1015.3;
          bb = 20.1;
          keterangan = 'Anomali tekanan permukaan tinggi (outlier demo).';
        } else {
          kecepatan_angin = 22.4;
          rh = 99;
          keterangan = 'Outlier kecepatan angin permukaan saat sistem konvektif.';
        }
      }

      const frek = Number((403.05 + rand() * 0.42).toFixed(5));
      const delta_t = Number(((rand() - 0.5) * 0.6).toFixed(2));
      const delta_rh = Number(((rand() - 0.3) * 8.0).toFixed(2));
      const delta_h = Number(((rand() - 0.6) * 7.5).toFixed(2));
      const opsEnd = 96500 + Math.round(rand() * 3200);
      const press_akhir = Number((9.5 + rand() * 6.5).toFixed(1));
      const no_tr = `TR-DEMO-${String(1001 + idx).padStart(4, '0')}`;

      rows.push({
        id: `rason-${tanggal}-${jamIdx === 0 ? '00' : '12'}`,
        tanggal,
        jam_utc,
        tab_pab: idx % 2 === 0 ? 'TAB-01' : 'PAB-02',
        tcd_pcd: idx % 3 === 0 ? 'TCD-01' : 'PCD-01',
        b_putih: '200 gr (Demo)',
        trf: status === 'Trouble' ? 'Cek Sinyal' : 'Normal',
        parasut: 'Standar Baik',
        ket_harian,
        pressure,
        bk,
        bb,
        rh,
        arah_angin,
        kecepatan_angin,
        awan_l: AWAN_L_OPSI[idx % AWAN_L_OPSI.length],
        awan_m: AWAN_M_OPSI[idx % AWAN_M_OPSI.length],
        awan_h: AWAN_H_OPSI[idx % AWAN_H_OPSI.length],
        present_weather: WEATHER_OPSI[idx % WEATHER_OPSI.length],
        frek,
        delta_t,
        delta_rh,
        delta_h,
        ops: `s/d ${opsEnd}`,
        press_akhir,
        no_tr,
        foto_no_tr: null,
        petugas,
        status,
        status_data: status === 'Pending' ? 'Belum Lengkap' : 'Lengkap',
        keterangan,
        is_outlier,
      });
    });
  }

  return rows;
}

export function generateMockPibalData(): PibalObservation[] {
  const rand = createSeededRandom(9616302);
  const todayUtc = getTodayUtcDateString();
  const rows: PibalObservation[] = [];

  for (let dayOffset = 59; dayOffset >= 0; dayOffset--) {
    const tanggal = shiftUtcDate(todayUtc, -dayOffset);
    const jamList: JamUtc[] = ['00 UTC', '12 UTC'];

    jamList.forEach((jam_utc, jamIdx) => {
      const idx = (59 - dayOffset) * 2 + jamIdx;
      const petugas = PETUGAS_FIKTIF[(dayOffset + jamIdx + 1) % PETUGAS_FIKTIF.length];

      let status: ObservationStatus = 'Completed';
      let keterangan = 'Pengamatan balon pilot selesai dicatat (data demo).';

      if (dayOffset === 0 && jam_utc === '00 UTC') {
        status = 'Completed';
        keterangan = 'Pengamatan pagi hari terlaksana sesuai jadwal UTC.';
      } else if (dayOffset === 0 && jam_utc === '12 UTC') {
        status = 'Trouble';
        keterangan = 'Awan rendah menghalangi pelacakan visual teodolit.';
      } else if (dayOffset === 4 && jam_utc === '12 UTC') {
        status = 'Pending';
        keterangan = 'Menunggu unggahan berkas catatan lapangan.';
      } else if (dayOffset === 12 && jam_utc === '00 UTC') {
        status = 'Trouble';
        keterangan = 'Hujan sedang saat jadwal pengamatan 00 UTC.';
      } else if (dayOffset === 23 && jam_utc === '12 UTC') {
        status = 'Trouble';
        keterangan = 'Visibilitas terbatas pada sektor pengamatan.';
      } else if (dayOffset === 34 && jam_utc === '00 UTC') {
        status = 'Pending';
        keterangan = 'Dalam peninjauan petugas jaga.';
      } else if (dayOffset === 48 && jam_utc === '12 UTC') {
        status = 'Trouble';
        keterangan = 'Kendala teknis pencatatan instrumen.';
      }

      const demoA = Number((10 + rand() * 35).toFixed(1));
      const demoB = Math.round(100 + rand() * 250);
      const demoC = status === 'Completed' ? 'Valid (Demo)' : 'Perlu Cek (Demo)';

      rows.push({
        id: `pibal-${tanggal}-${jamIdx === 0 ? '00' : '12'}`,
        tanggal,
        jam_utc,
        status,
        status_data: status === 'Pending' ? 'Belum Lengkap' : 'Lengkap',
        petugas,
        keterangan,
        dokumen: `PIBAL_DEMO_${tanggal.replace(/-/g, '')}_${jamIdx === 0 ? '00Z' : '12Z'}.pdf`,
        dokumen_lampiran: null,
        parameter_dinamis: [
          { id: `p1-${idx}`, nama: 'Parameter Demo 1', nilai: `${demoA}` },
          { id: `p2-${idx}`, nama: 'Parameter Demo 2', nilai: `${demoB}` },
          { id: `p3-${idx}`, nama: 'Parameter Demo 3', nilai: demoC },
        ],
      });
    });
  }

  return rows;
}

export function generateInitialActivityLogs(): ActivityLog[] {
  const todayUtc = getTodayUtcDateString();
  return [
    {
      id: 'log-01',
      waktu_utc: `${todayUtc}T00:45:00Z`,
      pengguna: 'Petugas A',
      role: 'TEKNISI',
      modul: 'Monitoring RASON',
      aksi: 'Menambahkan pengamatan',
      detail: `Peluncuran RASON ${todayUtc} 00 UTC ditandai Completed.`,
      status: 'Success',
    },
    {
      id: 'log-02',
      waktu_utc: `${todayUtc}T01:10:00Z`,
      pengguna: 'Teknisi Aerologi (Demo)',
      role: 'TEKNISI',
      modul: 'Monitoring PIBAL',
      aksi: 'Menambahkan pengamatan',
      detail: `Pengamatan PIBAL ${todayUtc} 00 UTC selesai diarsipkan.`,
      status: 'Success',
    },
    {
      id: 'log-03',
      waktu_utc: `${shiftUtcDate(todayUtc, -1)}T12:30:00Z`,
      pengguna: 'Administrator Stasiun (Demo)',
      role: 'ADMIN',
      modul: 'Data Mining',
      aksi: 'Simpan Konfigurasi',
      detail: 'Parameter awal K-Means (K=3) disiapkan untuk evaluasi berkala.',
      status: 'Success',
    },
  ];
}
