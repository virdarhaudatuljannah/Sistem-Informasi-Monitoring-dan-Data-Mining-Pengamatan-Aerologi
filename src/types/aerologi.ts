export type UserRole = 'ADMIN' | 'TEKNISI';

export type RasonJam = '00' | '12';
export type PibalJam = '06' | '18';
export type JamUtc = RasonJam | PibalJam;

export type ObservationStatus = 'Completed' | 'Pending' | 'Trouble';

export type DataCompletenessStatus = 'Lengkap' | 'Belum Lengkap';

export type ActivityStatus = 'Success' | 'Failed' | 'Warning';

export interface UploadedMedia {
  name: string;
  type: string;
  size: number;
  dataUrl: string;
}

export interface UserAccount {
  id: string;
  username: string;
  password?: string;
  nama: string;
  nip: string;
  role: UserRole;
  aktif: boolean;
  dibuat_pada: string;
  is_simulasi?: boolean;
}

export interface AuthSession {
  user: Omit<UserAccount, 'password'>;
  login_pada: string;
}

export interface RasonObservation {
  id: string;
  tanggal: string; // YYYY-MM-DD (UTC, tidak pernah dikonversi ke WIB)
  jam_utc: RasonJam; // '00' | '12'
  // Monitoring Harian
  tab_pab: string; // format jj.mm.dd
  tcd_pcd: string; // format jj.mm.dd
  b_putih: number; // angka bulat >= 0
  trf: number; // angka bulat >= 0
  parasut: number; // angka bulat >= 0
  ket_harian: string; // teks, boleh kosong
  pressure: number | null; // TEKANAN hPa (1 desimal, 900-1100)
  bk: number | null; // Bola Kering (°C, 1 desimal)
  bb: number | null; // Bola Basah (°C, 1 desimal)
  rh: number | null; // Relative Humidity (%, 0-100)
  arah_angin: number | null; // ARAH Derajat (0-360)
  kecepatan_angin: number | null; // KEC Knot
  awan_l: string; // e.g. 3CuSc, /, -
  awan_m: string; // e.g. 2As, /, -
  awan_h: string; // e.g. 1Ci, /, -
  present_weather: string; // kode angka e.g. 1, 2, 3, 21, 60, 61, 63, 96
  // Monitoring Balon RASON
  frek: number | null; // FREK MHz (5 desimal, e.g. 403.10024)
  delta_t: number | null; // ΔT (2 desimal, boleh negatif)
  delta_rh: number | null; // ΔRH (1 desimal)
  delta_h: number | null; // ΔH (1 desimal, boleh negatif)
  ops: string; // OPS s/d angka bulat (ft) atau 'NIL'
  press_akhir: number | null; // Press (hPa, 1 desimal, boleh null jika OPS='NIL')
  keterangan: string; // KET kode teks dropdown (I.P, M.T, N.S, dll.)
  no_tr: string; // 7 digit angka unik
  foto_no_tr?: UploadedMedia | null;
  petugas: string; // format Nama1/Nama2
  status: ObservationStatus;
  status_data: DataCompletenessStatus;
  is_outlier?: boolean;
  is_simulasi?: boolean;
}

export interface PibalObservation {
  id: string;
  tanggal: string; // YYYY-MM-DD (UTC)
  jam_utc: PibalJam; // '06' | '18'
  b_merah: number; // FASILITAS -> B.MERAH (angka bulat >= 0)
  lampion: number; // FASILITAS -> LAMPION (angka bulat >= 0)
  ops: string; // OPS s/d angka bulat (ft) atau 'NIL'
  ket_kode: string; // KET kode teks dropdown (LIC, RA, BB, MLC, LL, dll.)
  bmkg_soft: string; // BMKG Soft waktu format jj.mm.dd
  petugas: string; // satu nama
  keterangan: string; // KET (catatan), teks bebas boleh kosong
  dokumen_lampiran?: UploadedMedia | null;
  status: ObservationStatus;
  status_data: DataCompletenessStatus;
  is_simulasi?: boolean;
}

export interface ActivityLog {
  id: string;
  waktu_utc: string; // ISO string UTC
  pengguna: string;
  role: UserRole;
  modul: string;
  aksi: string;
  detail: string;
  status: ActivityStatus;
  is_simulasi?: boolean;
}

export type MissingStrategy = 'mean' | 'median' | 'drop';
export type ScalingMethod = 'zscore' | 'minmax';

export interface PipelineStageMetric {
  tahap: string;
  deskripsi: string;
  jumlah_sebelum: number;
  jumlah_sesudah: number;
}

export interface MiningPreprocessingResult {
  total_awal: number;
  total_bersih: number;
  jumlah_duplikat: number;
  jumlah_outlier_terdeteksi: number;
  outlier_ids: string[];
  hapus_outlier: boolean;
  hapus_duplikat: boolean;
  strategi_missing: MissingStrategy;
  pipeline_stages: PipelineStageMetric[];
  dijalankan_pada: string;
}

export interface MiningFeatureEngineeringResult {
  metode_skala: ScalingMethod;
  fitur_turunan_aktif: boolean;
  fitur_tersedia: Array<{
    key: string;
    label: string;
    satuan: string;
    turunan?: boolean;
  }>;
  dijalankan_pada: string;
}

export interface MiningFeatureSelectionResult {
  fitur_terpilih: string[];
  ambang_variansi: number;
  skor_fitur: Array<{
    key: string;
    label: string;
    variansi: number;
    korelasi_rata: number;
    terpilih: boolean;
  }>;
  dijalankan_pada: string;
}

export interface ClusterProfile {
  cluster_id: number;
  nama_cluster: string;
  warna: string;
  jumlah_anggota: number;
  persentase: number;
  centroid: Record<string, number>;
  ringkasan: string;
}

export interface ClusteredRow {
  rason_id: string;
  tanggal: string;
  jam_utc: RasonJam;
  pressure: number;
  temperature: number;
  rh: number;
  wind_speed: number;
  cluster_id: number;
  jarak_centroid: number;
  pc1: number;
  pc2: number;
  fitur_nilai: Record<string, number>;
  fitur_skala: Record<string, number>;
}

export interface MiningClusteringResult {
  k: number;
  max_iter: number;
  iterasi_selesai: number;
  silhouette_score: number;
  inertia_wcss: number;
  metode_skala: ScalingMethod;
  periode_awal: string;
  periode_akhir: string;
  menggunakan_pca: boolean;
  elbow_points: Array<{ k: number; wcss: number; silhouette: number }>;
  fitur_digunakan: string[];
  profil_cluster: ClusterProfile[];
  anggota: ClusteredRow[];
  dijalankan_pada: string;
}

export interface MiningWorkspaceState {
  preprocessing: MiningPreprocessingResult | null;
  feature_engineering: MiningFeatureEngineeringResult | null;
  feature_selection: MiningFeatureSelectionResult | null;
  clustering: MiningClusteringResult | null;
}

export interface SignatoryPair {
  kiri_jabatan: string;
  kiri_nama: string;
  kiri_nip: string;
  kanan_jabatan: string;
  kanan_nama: string;
  kanan_nip: string;
}

export interface StationSettings {
  nama_instansi: string;
  nama_stasiun: string;
  kode_wmo: string;
  lokasi: string;
  alamat_stasiun: string;
  telepon_fax: string;
  email_stasiun: string;
  elevasi_m: number;
  ambang_iqr: number;
  default_k: number;
  petugas_daftar: string[];
  ket_rason_opsi: string[];
  ket_pibal_opsi: string[];
  ttd_rason: SignatoryPair;
  ttd_pibal: SignatoryPair;
  ttd_gabungan: SignatoryPair;
}
