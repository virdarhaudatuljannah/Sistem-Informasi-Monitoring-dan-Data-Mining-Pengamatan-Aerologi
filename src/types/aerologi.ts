export type UserRole = 'ADMIN' | 'TEKNISI';

export type JamUtc = '00 UTC' | '12 UTC';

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
}

export interface AuthSession {
  user: Omit<UserAccount, 'password'>;
  login_pada: string;
}

export interface RasonObservation {
  id: string;
  tanggal: string; // YYYY-MM-DD (UTC, tidak pernah dikonversi ke WIB)
  jam_utc: JamUtc;
  // Monitoring Harian
  tab_pab: string;
  tcd_pcd: string;
  b_putih: string;
  trf: string;
  parasut: string;
  ket_harian: string;
  pressure: number; // TEKANAN hPa (1005 - 1012 normal)
  bk: number; // Bola Kering (°C, 22 - 32)
  bb: number; // Bola Basah (°C, 22 - 32)
  rh: number; // Relative Humidity (%, 60 - 98)
  arah_angin: number; // ARAH Derajat (0 - 360)
  kecepatan_angin: number; // KEC Knot (0 - 15)
  awan_l: string;
  awan_m: string;
  awan_h: string;
  present_weather: string;
  // Monitoring Balon RASON
  frek: number; // FREK MHz (~403.10024)
  delta_t: number; // ΔT °C
  delta_rh: number; // ΔRH %
  delta_h: number; // ΔH gpm
  ops: string; // OPS s/d mis. "s/d 98603"
  press_akhir: number; // Press hPa atas, mis. 11.7
  no_tr: string; // Kode fiktif, mis. "TR-DEMO-1001"
  foto_no_tr?: UploadedMedia | null;
  petugas: string; // "Petugas A" | "Petugas B" | "Petugas C"
  status: ObservationStatus;
  status_data: DataCompletenessStatus;
  keterangan: string; // KET Balon RASON
  is_outlier?: boolean;
}

export interface PibalDynamicParam {
  id: string;
  nama: string; // Berlabel demo generik / menyesuaikan kolom Excel
  nilai: string;
}

export interface PibalObservation {
  id: string;
  tanggal: string; // YYYY-MM-DD (UTC)
  jam_utc: JamUtc;
  status: ObservationStatus;
  status_data: DataCompletenessStatus;
  petugas: string;
  keterangan: string;
  dokumen: string;
  dokumen_lampiran?: UploadedMedia | null;
  parameter_dinamis: PibalDynamicParam[];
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
  jam_utc: JamUtc;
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

export interface StationSettings {
  nama_stasiun: string;
  kode_wmo: string;
  lokasi: string;
  elevasi_m: number;
  ambang_iqr: number;
  default_k: number;
  petugas_daftar: string[];
}
