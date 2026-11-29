import {
  ActivityLog,
  PibalJam,
  PibalObservation,
  RasonJam,
  RasonObservation,
  StationSettings,
  UserAccount,
} from '@/src/types/aerologi';

// Akun simulasi lokal (untuk keperluan demo/pengujian UI, bukan autentikasi produksi)
export const INITIAL_USERS: UserAccount[] = [
  {
    id: 'usr-admin-01',
    username: 'admin',
    password: 'demo_admin_password',
    nama: 'Administrator Aerologi (Demo)',
    nip: '000000000000000001',
    role: 'ADMIN',
    aktif: true,
    dibuat_pada: '2026-09-01T00:00:00Z',
  },
  {
    id: 'usr-tek-01',
    username: 'teknisi',
    password: 'demo_teknisi_password',
    nama: 'Petugas A',
    nip: '000000000000000002',
    role: 'TEKNISI',
    aktif: true,
    dibuat_pada: '2026-09-01T00:00:00Z',
  },
  {
    id: 'usr-tek-02',
    username: 'petugasb',
    password: 'demo_petugasb_password',
    nama: 'Petugas B',
    nip: '000000000000000003',
    role: 'TEKNISI',
    aktif: true,
    dibuat_pada: '2026-09-01T00:00:00Z',
  },
];

export const INITIAL_SETTINGS: StationSettings = {
  nama_instansi: 'BADAN METEOROLOGI, KLIMATOLOGI, DAN GEOFISIKA',
  nama_stasiun: 'STASIUN METEOROLOGI KELAS II MINANGKABAU PADANG',
  kode_wmo: '96163',
  lokasi: 'Padang Pariaman, Sumatera Barat',
  alamat_stasiun:
    'Bandara Internasional Minangkabau, Kataping, Kec. Batang Anai, Kab. Padang Pariaman, Sumatera Barat',
  telepon_fax: 'Telp. (0751) 483000 · Fax. (0751) 483001',
  email_stasiun: 'stamet.minangkabau@bmkg.go.id',
  elevasi_m: 6,
  ambang_iqr: 1.5,
  default_k: 3,
  petugas_daftar: ['Petugas A', 'Petugas B', 'Petugas C'],
  ket_rason_opsi: ['I.P', 'M.T', 'N.S'],
  ket_pibal_opsi: ['LIC', 'RA', 'BB', 'MLC', 'LL'],
  ttd_rason: {
    kiri_jabatan: 'Kepala Stasiun Meteorologi Kelas II Minangkabau Padang Pariaman',
    kiri_nama: 'Nama Kepala Stasiun (Demo)',
    kiri_nip: 'NIP : 000000000000000000',
    kanan_jabatan: 'Ketua Tim Aerologi',
    kanan_nama: 'Nama Ketua Tim (Demo)',
    kanan_nip: 'NIP : 000000000000000001',
  },
  ttd_pibal: {
    kiri_jabatan: 'Kepala Stasiun Meteorologi Kelas II Minangkabau Padang Pariaman',
    kiri_nama: 'Nama Kepala Stasiun (Demo)',
    kiri_nip: 'NIP : 000000000000000000',
    kanan_jabatan: 'Ketua Tim Aerologi',
    kanan_nama: 'Nama Ketua Tim (Demo)',
    kanan_nip: 'NIP : 000000000001',
  },
  ttd_gabungan: {
    kiri_jabatan: 'Koordinator Observasi dan Informasi Stamet Minangkabau Padang',
    kiri_nama: 'Nama Koordinator (Demo)',
    kiri_nip: 'NIP : 000000000000000002',
    kanan_jabatan: 'Sub Koordinator Aerologi',
    kanan_nama: 'Nama Sub Koordinator (Demo)',
    kanan_nip: 'NIP : 000000000000000003',
  },
};

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getSepNov2026Dates(): string[] {
  const dates: string[] = [];
  const start = Date.UTC(2026, 8, 1); // 2026-09-01
  const end = Date.UTC(2026, 10, 30); // 2026-11-30
  for (let t = start; t <= end; t += 86400000) {
    const dt = new Date(t);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
  }
  return dates;
}

function formatDotTime(totalSeconds: number): string {
  const norm = ((totalSeconds % 86400) + 86400) % 86400;
  const hh = String(Math.floor(norm / 3600)).padStart(2, '0');
  const mm = String(Math.floor((norm % 3600) / 60)).padStart(2, '0');
  const ss = String(norm % 60).padStart(2, '0');
  return `${hh}.${mm}.${ss}`;
}

export function generateMockRasonData(): RasonObservation[] {
  const rng = mulberry32(20260901);
  const dates = getSepNov2026Dates();
  const pairs = ['Petugas A/Petugas B', 'Petugas B/Petugas C', 'Petugas A/Petugas C'];
  const ketCodes = ['I.P', 'I.P', 'I.P', 'M.T', 'N.S'];
  const awanLList = ['2CuSc', '3CuSc', '1Cu', '2Sc', '3Cu', '/'];
  const awanMList = ['2As', '1Ac', '2Ac', '/', '-'];
  const awanHList = ['1Ci', '2Cs', '/', '-'];
  const wxCodes = ['1', '2', '2', '3', '21', '60', '61', '63', '96'];

  // Indeks outlier tiap bulan (~6 outlier per bulan = ~18 total across 182 rows)
  const outlierIndices = new Set([
    7, 16, 25, 34, 44, 53, // Sep
    67, 78, 89, 101, 111, 118, // Okt
    129, 139, 149, 158, 168, 174, // Nov
  ]);

  // Indeks NIL (~2% = 4 rows across 182 rows)
  const nilIndices = new Set([21, 74, 135, 164]);

  // Indeks Trouble non-NIL (~5 rows) so ~5% total Trouble
  const troubleIndices = new Set([12, 48, 86, 122, 154]);

  // Indeks Pending (~10% = ~18 rows) + wajib index terakhir (30 Nov 2026 12 UTC)
  const pendingIndices = new Set([
    9, 19, 29, 39, 51, 63, 75, 83, 95, 107, 115, 125, 137, 145, 157, 169, 177,
    dates.length * 2 - 1, // 2026-11-30 jam 12 Pending
  ]);

  const rows: RasonObservation[] = [];
  let idx = 0;

  for (const tanggal of dates) {
    const slots: RasonJam[] = ['00', '12'];
    for (const jam of slots) {
      const i = idx++;
      const isLastDay00 = tanggal === '2026-11-30' && jam === '00';
      const isLastDay12 = tanggal === '2026-11-30' && jam === '12';

      const isNil = !isLastDay00 && !isLastDay12 && nilIndices.has(i);
      const isPending = isLastDay12 || (!isLastDay00 && !isNil && pendingIndices.has(i));
      const isOutlier = !isLastDay00 && !isPending && !isNil && outlierIndices.has(i);
      const isTrouble = isNil || (!isLastDay00 && !isPending && troubleIndices.has(i));

      const petugas = pairs[i % pairs.length];
      const noTrNum = 9102001 + i;

      // Waktu peluncuran TAB/PAB & TCD/PCD
      const baseSec = jam === '00' ? 23 * 3600 + 25 * 60 : 11 * 3600 + 25 * 60;
      const offsetSec = Math.floor(rng() * 1800);
      const tabSec = baseSec + offsetSec;
      const tcdSec = tabSec + 22 * 60 + Math.floor(rng() * 480);

      // Nilai dasar meteorologi Minangkabau
      let pressure = Number((1007.5 + rng() * 5.2).toFixed(1));
      let bk = Number((jam === '00' ? 24.0 + rng() * 3.0 : 26.8 + rng() * 3.8).toFixed(1));
      let bb = Number((bk - (0.6 + rng() * 1.9)).toFixed(1));
      let rh = Math.round(74 + rng() * 22);
      const arah = Math.round(rng() * 360) % 360;
      let kec = Number((2 + rng() * 10).toFixed(1));

      let opsNum = Math.round(58000 + rng() * 54000);
      let pressAkhir: number | null = Number(
        opsNum >= 78000 ? (11.2 + rng() * 17.5).toFixed(1) : (32.0 + rng() * 55.0).toFixed(1)
      );

      if (isOutlier) {
        if (i % 3 === 0) {
          // Balon pecah rendah + Press tinggi > 100 hPa
          opsNum = 13070 + Math.round(rng() * 14000);
          pressAkhir = Number((320.0 + rng() * 320.0).toFixed(1));
          pressure = Number((1015.5 + rng() * 2.5).toFixed(1));
          kec = Number((18 + rng() * 7).toFixed(1));
        } else if (i % 3 === 1) {
          // Selisih BB/BK ekstrem & RH rendah ekstrem
          bk = Number((33.5 + rng() * 2.2).toFixed(1));
          bb = Number((bk - 9.5).toFixed(1));
          rh = Math.round(38 + rng() * 10);
          opsNum = 24500 + Math.round(rng() * 12000);
          pressAkhir = Number((145.0 + rng() * 90.0).toFixed(1));
        } else {
          // Press > 100 hPa & kecepatan angin tinggi
          opsNum = 34200 + Math.round(rng() * 9000);
          pressAkhir = Number((118.4 + rng() * 80.0).toFixed(1));
          kec = Number((21 + rng() * 6).toFixed(1));
        }
      }

      if (isPending) {
        rows.push({
          id: `rason-${tanggal}-${jam}`,
          tanggal,
          jam_utc: jam,
          tab_pab: '',
          tcd_pcd: '',
          b_putih: 0,
          trf: 0,
          parasut: 0,
          ket_harian: '',
          pressure,
          bk,
          bb,
          rh,
          arah_angin: arah,
          kecepatan_angin: kec,
          awan_l: awanLList[i % awanLList.length],
          awan_m: awanMList[i % awanMList.length],
          awan_h: awanHList[i % awanHList.length],
          present_weather: wxCodes[i % wxCodes.length],
          frek: null,
          delta_t: null,
          delta_rh: null,
          delta_h: null,
          ops: '',
          press_akhir: null,
          keterangan: '',
          no_tr: '',
          foto_no_tr: null,
          petugas,
          status: 'Pending',
          status_data: 'Belum Lengkap',
          is_outlier: false,
        });
        continue;
      }

      if (isTrouble && !isNil) {
        opsNum = Math.round(11500 + rng() * 8000);
        pressAkhir = Number((240.0 + rng() * 380.0).toFixed(1));
      }

      const ket = isNil ? 'N.S' : isTrouble ? 'M.T' : ketCodes[i % ketCodes.length];

      rows.push({
        id: `rason-${tanggal}-${jam}`,
        tanggal,
        jam_utc: jam,
        tab_pab: formatDotTime(tabSec),
        tcd_pcd: formatDotTime(tcdSec),
        b_putih: isTrouble && !isNil ? 2 : 1,
        trf: isTrouble && !isNil ? 2 : 1,
        parasut: 1,
        ket_harian: isNil ? 'Sinyal transmitter tidak terbaca' : '',
        pressure,
        bk,
        bb,
        rh,
        arah_angin: arah,
        kecepatan_angin: kec,
        awan_l: awanLList[i % awanLList.length],
        awan_m: awanMList[i % awanMList.length],
        awan_h: awanHList[i % awanHList.length],
        present_weather: wxCodes[i % wxCodes.length],
        frek: Number((403.05 + rng() * 0.25).toFixed(5)),
        delta_t: Number(((rng() - 0.5) * 2.2).toFixed(2)),
        delta_rh: Number((0.4 + rng() * 6.5).toFixed(1)),
        delta_h: Number(((rng() - 0.5) * 18).toFixed(1)),
        ops: isNil ? 'NIL' : String(opsNum),
        press_akhir: isNil ? null : pressAkhir,
        keterangan: ket,
        no_tr: String(noTrNum),
        foto_no_tr: null,
        petugas,
        status: isTrouble ? 'Trouble' : 'Completed',
        status_data: 'Lengkap',
        is_outlier: isOutlier,
      });
    }
  }

  return rows;
}

export function generateMockPibalData(): PibalObservation[] {
  const rng = mulberry32(20261015);
  const dates = getSepNov2026Dates();
  const petugasPool = ['Petugas A', 'Petugas B', 'Petugas C'];
  const ketList = ['LIC', 'LIC', 'RA', 'BB', 'MLC', 'LL'];
  const notes = [
    '',
    '',
    'Banyak awan rendah',
    'Angin permukaan cukup kencang',
    'Tertutup awan kumulus',
    'Jarak pandang baik',
  ];

  const nilIndices = new Set([15, 79, 138, 165]);
  const troubleIndices = new Set([27, 94, 152]);
  const pendingIndices = new Set([
    11, 23, 35, 47, 59, 71, 87, 99, 111, 123, 133, 143, 153, 161, 171,
    dates.length * 2 - 1, // 2026-11-30 jam 18 Pending
  ]);

  const rows: PibalObservation[] = [];
  let idx = 0;

  for (const tanggal of dates) {
    const slots: PibalJam[] = ['06', '18'];
    for (const jam of slots) {
      const i = idx++;
      const isLast06 = tanggal === '2026-11-30' && jam === '06';
      const isLast18 = tanggal === '2026-11-30' && jam === '18';

      const isNil = !isLast06 && !isLast18 && nilIndices.has(i);
      const isPending = isLast18 || (!isLast06 && !isNil && pendingIndices.has(i));
      const isTrouble = isNil || (!isLast06 && !isPending && troubleIndices.has(i));

      const petugas = petugasPool[i % petugasPool.length];
      const baseHour = jam === '06' ? 6 : 18;
      const bmkgSec = baseHour * 3600 + 300 + Math.floor(rng() * 1400);

      if (isPending) {
        rows.push({
          id: `pibal-${tanggal}-${jam}`,
          tanggal,
          jam_utc: jam,
          b_merah: 0,
          lampion: 0,
          ops: '',
          ket_kode: '',
          bmkg_soft: '',
          petugas,
          keterangan: '',
          dokumen_lampiran: null,
          status: 'Pending',
          status_data: 'Belum Lengkap',
        });
        continue;
      }

      let opsNum = Math.round(7000 + rng() * 17000);
      if (isLast06) {
        opsNum = 19500;
      }
      if (isTrouble && !isNil) {
        opsNum = Math.round(2500 + rng() * 3500);
      }

      const ketKode = isNil
        ? 'RA'
        : isTrouble
          ? 'BB'
          : opsNum < 10000
            ? 'LIC'
            : ketList[i % ketList.length];

      rows.push({
        id: `pibal-${tanggal}-${jam}`,
        tanggal,
        jam_utc: jam,
        b_merah: isTrouble && !isNil ? 2 : 1,
        lampion: jam === '18' ? 1 : 0,
        ops: isNil ? 'NIL' : String(opsNum),
        ket_kode: ketKode,
        bmkg_soft: formatDotTime(bmkgSec),
        petugas,
        keterangan: isNil
          ? 'Hujan deras menghalangi pengamatan'
          : notes[i % notes.length],
        dokumen_lampiran: null,
        status: isTrouble ? 'Trouble' : 'Completed',
        status_data: 'Lengkap',
      });
    }
  }

  return rows;
}

export const INITIAL_ACTIVITY_LOGS: ActivityLog[] = [
  {
    id: 'log-init-01',
    waktu_utc: '2026-11-30T00:35:00Z',
    pengguna: 'Petugas A',
    role: 'TEKNISI',
    modul: 'Monitoring RASON',
    aksi: 'Simpan Pengamatan RASON',
    detail: 'Peluncuran 2026-11-30 00 UTC (NO TR 9102181) selesai dicatat.',
    status: 'Success',
  },
  {
    id: 'log-init-02',
    waktu_utc: '2026-11-30T06:20:00Z',
    pengguna: 'Petugas B',
    role: 'TEKNISI',
    modul: 'Monitoring PIBAL',
    aksi: 'Simpan Pengamatan PIBAL',
    detail: 'Pengamatan PIBAL 2026-11-30 06 UTC (OPS 19500 ft) selesai dicatat.',
    status: 'Success',
  },
  {
    id: 'log-init-03',
    waktu_utc: '2026-11-29T12:15:00Z',
    pengguna: 'Administrator Aerologi (Demo)',
    role: 'ADMIN',
    modul: 'Data Mining · K-Means',
    aksi: 'Evaluasi Clustering RASON',
    detail: 'Menjalankan pengelompokan K-Means (K=3) untuk periode Sep–Nov 2026.',
    status: 'Success',
  },
];
