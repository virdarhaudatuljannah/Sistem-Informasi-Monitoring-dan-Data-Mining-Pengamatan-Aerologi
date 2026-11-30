import { StationSettings } from '@/src/types/aerologi';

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
  petugas_daftar: [],
  ket_rason_opsi: ['I.P', 'M.T', 'N.S'],
  ket_pibal_opsi: ['LIC', 'RA', 'BB', 'MLC', 'LL'],
  ttd_rason: {
    kiri_jabatan: 'Kepala Stasiun Meteorologi Kelas II Minangkabau Padang Pariaman',
    kiri_nama: '',
    kiri_nip: '',
    kanan_jabatan: 'Ketua Tim Aerologi',
    kanan_nama: '',
    kanan_nip: '',
  },
  ttd_pibal: {
    kiri_jabatan: 'Kepala Stasiun Meteorologi Kelas II Minangkabau Padang Pariaman',
    kiri_nama: '',
    kiri_nip: '',
    kanan_jabatan: 'Ketua Tim Aerologi',
    kanan_nama: '',
    kanan_nip: '',
  },
  ttd_gabungan: {
    kiri_jabatan: 'Koordinator Observasi dan Informasi Stamet Minangkabau Padang',
    kiri_nama: '',
    kiri_nip: '',
    kanan_jabatan: 'Sub Koordinator Aerologi',
    kanan_nama: '',
    kanan_nip: '',
  },
};
