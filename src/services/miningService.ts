import {
  ClusteredRow,
  ClusterProfile,
  MiningClusteringResult,
  MiningFeatureEngineeringResult,
  MiningFeatureSelectionResult,
  MiningPreprocessingResult,
  MiningWorkspaceState,
  MissingStrategy,
  PipelineStageMetric,
  RasonObservation,
  ScalingMethod,
} from '@/src/types/aerologi';
import { readStorage, STORAGE_KEYS, writeStorage } from './storageKeys';

export interface FeatureMeta {
  key: string;
  label: string;
  satuan: string;
  turunan?: boolean;
}

export const ALL_MINING_FEATURES: FeatureMeta[] = [
  { key: 'pressure', label: 'Pressure (Tekanan)', satuan: 'hPa' },
  { key: 'bk', label: 'Temperature (BK)', satuan: '°C' },
  { key: 'rh', label: 'Relative Humidity (RH)', satuan: '%' },
  { key: 'kecepatan_angin', label: 'Wind Speed (Kecepatan Angin)', satuan: 'knot' },
  {
    key: 'sin_arah',
    label: 'Wind Direction sin(Arah)',
    satuan: 'sin(θ)',
    turunan: true,
  },
  {
    key: 'cos_arah',
    label: 'Wind Direction cos(Arah)',
    satuan: 'cos(θ)',
    turunan: true,
  },
];

export const EDA_VARIABLES: FeatureMeta[] = [
  { key: 'pressure', label: 'Pressure', satuan: 'hPa' },
  { key: 'bk', label: 'Temperature', satuan: '°C' },
  { key: 'rh', label: 'Relative Humidity', satuan: '%' },
  { key: 'kecepatan_angin', label: 'Wind Speed', satuan: 'knot' },
  { key: 'arah_angin', label: 'Wind Direction', satuan: '°' },
];

const CLUSTER_COLORS = [
  '#0057B8',
  '#16A34A',
  '#F59E0B',
  '#DC2626',
  '#0EA5E9',
  '#7C3AED',
];

function hasCompleteNumericFeatures(row: RasonObservation): boolean {
  return (
    row.pressure !== null &&
    Number.isFinite(row.pressure) &&
    row.bk !== null &&
    Number.isFinite(row.bk) &&
    row.bb !== null &&
    Number.isFinite(row.bb) &&
    row.rh !== null &&
    Number.isFinite(row.rh) &&
    row.arah_angin !== null &&
    Number.isFinite(row.arah_angin) &&
    row.kecepatan_angin !== null &&
    Number.isFinite(row.kecepatan_angin)
  );
}

function getNumericCleanRows(rows: RasonObservation[]): RasonObservation[] {
  const valid = rows.filter(hasCompleteNumericFeatures);
  return valid.length > 0 ? valid : rows;
}

export function extractNumericValue(row: RasonObservation, key: string): number {
  const arah = row.arah_angin ?? 0;
  const rad = (arah * Math.PI) / 180;
  switch (key) {
    case 'pressure':
      return row.pressure ?? 1010;
    case 'bk':
      return row.bk ?? 26;
    case 'bb':
      return row.bb ?? 24.5;
    case 'rh':
      return row.rh ?? 85;
    case 'kecepatan_angin':
      return row.kecepatan_angin ?? 5;
    case 'arah_angin':
      return arah;
    case 'sin_arah':
      return Number(Math.sin(rad).toFixed(4));
    case 'cos_arah':
      return Number(Math.cos(rad).toFixed(4));
    default:
      return 0;
  }
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function computeStats(values: number[]) {
  if (values.length === 0) {
    return { min: 0, max: 0, mean: 0, median: 0, std: 0, q1: 0, q3: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return {
    min: Number(sorted[0].toFixed(2)),
    max: Number(sorted[sorted.length - 1].toFixed(2)),
    mean: Number(mean.toFixed(2)),
    median: Number(quantile(sorted, 0.5).toFixed(2)),
    std: Number(Math.sqrt(variance).toFixed(2)),
    q1: Number(quantile(sorted, 0.25).toFixed(2)),
    q3: Number(quantile(sorted, 0.75).toFixed(2)),
  };
}

export function pearsonCorrelation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  const meanA = a.reduce((s, v) => s + v, 0) / n;
  const meanB = b.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const denom = Math.sqrt(denA * denB);
  return denom === 0 ? 0 : Number((num / denom).toFixed(3));
}

export function detectIqrOutliers(
  rows: RasonObservation[],
  iqrMultiplier = 1.5
): string[] {
  const validRows = getNumericCleanRows(rows);
  const keys = ['pressure', 'bk', 'rh', 'kecepatan_angin'] as const;
  const bounds = new Map<string, { low: number; high: number }>();

  for (const key of keys) {
    const vals = validRows
      .map((r) => extractNumericValue(r, key))
      .sort((a, b) => a - b);
    const q1 = quantile(vals, 0.25);
    const q3 = quantile(vals, 0.75);
    const iqr = q3 - q1;
    bounds.set(key, {
      low: q1 - iqrMultiplier * iqr,
      high: q3 + iqrMultiplier * iqr,
    });
  }

  return validRows
    .filter((row) =>
      keys.some((key) => {
        const b = bounds.get(key)!;
        const val = extractNumericValue(row, key);
        return val < b.low || val > b.high || Boolean(row.is_outlier);
      })
    )
    .map((r) => r.id);
}

function scaleVectors(matrix: number[][], method: ScalingMethod): number[][] {
  if (matrix.length === 0) return [];
  const cols = matrix[0].length;
  const scaled = matrix.map((row) => [...row]);

  for (let c = 0; c < cols; c++) {
    const colVals = matrix.map((r) => r[c]);
    if (method === 'zscore') {
      const mean = colVals.reduce((s, v) => s + v, 0) / colVals.length;
      const std = Math.sqrt(
        colVals.reduce((s, v) => s + (v - mean) ** 2, 0) / colVals.length
      );
      for (let r = 0; r < matrix.length; r++) {
        scaled[r][c] = std === 0 ? 0 : (matrix[r][c] - mean) / std;
      }
    } else {
      const min = Math.min(...colVals);
      const max = Math.max(...colVals);
      const span = max - min;
      for (let r = 0; r < matrix.length; r++) {
        scaled[r][c] = span === 0 ? 0 : (matrix[r][c] - min) / span;
      }
    }
  }
  return scaled;
}

function computePca2D(matrix: number[][]): Array<{ pc1: number; pc2: number }> {
  const n = matrix.length;
  if (n === 0) return [];
  const d = matrix[0].length;
  if (d <= 2) {
    return matrix.map((r) => ({
      pc1: Number((r[0] ?? 0).toFixed(3)),
      pc2: Number((r[1] ?? 0).toFixed(3)),
    }));
  }

  const means = new Array<number>(d).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) means[j] += matrix[i][j];
  }
  for (let j = 0; j < d; j++) means[j] /= n;

  const centered = matrix.map((row) => row.map((v, j) => v - means[j]));

  const cov: number[][] = Array.from({ length: d }, () =>
    new Array<number>(d).fill(0)
  );
  for (let i = 0; i < d; i++) {
    for (let j = i; j < d; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) {
        sum += centered[k][i] * centered[k][j];
      }
      const val = sum / Math.max(1, n - 1);
      cov[i][j] = val;
      cov[j][i] = val;
    }
  }

  const V: number[][] = Array.from({ length: d }, (_, i) =>
    Array.from({ length: d }, (__, j) => (i === j ? 1 : 0))
  );
  const A = cov.map((row) => [...row]);

  for (let iter = 0; iter < 50; iter++) {
    let p = 0;
    let q = 1;
    let maxOff = 0;
    for (let i = 0; i < d; i++) {
      for (let j = i + 1; j < d; j++) {
        if (Math.abs(A[i][j]) > maxOff) {
          maxOff = Math.abs(A[i][j]);
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-8) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const phi = 0.5 * Math.atan2(2 * apq, aqq - app);
    const c = Math.cos(phi);
    const s = Math.sin(phi);

    for (let i = 0; i < d; i++) {
      if (i !== p && i !== q) {
        const aip = A[i][p];
        const aiq = A[i][q];
        A[i][p] = c * aip - s * aiq;
        A[p][i] = A[i][p];
        A[i][q] = s * aip + c * aiq;
        A[q][i] = A[i][q];
      }
    }
    A[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
    A[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let i = 0; i < d; i++) {
      const vip = V[i][p];
      const viq = V[i][q];
      V[i][p] = c * vip - s * viq;
      V[i][q] = s * vip + c * viq;
    }
  }

  const eigenIndices = Array.from({ length: d }, (_, i) => i).sort(
    (a, b) => A[b][b] - A[a][a]
  );
  const idx1 = eigenIndices[0] ?? 0;
  const idx2 = eigenIndices[1] ?? 1;

  return centered.map((row) => {
    let pc1 = 0;
    let pc2 = 0;
    for (let j = 0; j < d; j++) {
      pc1 += row[j] * V[j][idx1];
      pc2 += row[j] * V[j][idx2];
    }
    return {
      pc1: Number(pc1.toFixed(3)),
      pc2: Number(pc2.toFixed(3)),
    };
  });
}

function sqDist(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return sum;
}

function runSingleKMeans(vectors: number[][], k: number, maxIter = 60) {
  const n = vectors.length;
  if (n === 0 || k <= 0) {
    return {
      assignments: [] as number[],
      centroids: [] as number[][],
      wcss: 0,
      iter: 0,
    };
  }
  const actualK = Math.min(k, n);

  const centroids: number[][] = [[...vectors[0]]];
  while (centroids.length < actualK) {
    let bestIdx = 0;
    let bestDist = -1;
    for (let i = 0; i < n; i++) {
      const minD = Math.min(...centroids.map((c) => sqDist(vectors[i], c)));
      if (minD > bestDist) {
        bestDist = minD;
        bestIdx = i;
      }
    }
    centroids.push([...vectors[bestIdx]]);
  }

  const assignments = new Array<number>(n).fill(0);
  let iter = 0;

  for (iter = 1; iter <= maxIter; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let minD = Infinity;
      for (let c = 0; c < actualK; c++) {
        const d = sqDist(vectors[i], centroids[c]);
        if (d < minD) {
          minD = d;
          bestC = c;
        }
      }
      if (assignments[i] !== bestC) {
        assignments[i] = bestC;
        changed = true;
      }
    }

    const dims = vectors[0].length;
    const sums = Array.from({ length: actualK }, () =>
      new Array<number>(dims).fill(0)
    );
    const counts = new Array<number>(actualK).fill(0);

    for (let i = 0; i < n; i++) {
      const c = assignments[i];
      counts[c]++;
      for (let d = 0; d < dims; d++) {
        sums[c][d] += vectors[i][d];
      }
    }

    for (let c = 0; c < actualK; c++) {
      if (counts[c] > 0) {
        for (let d = 0; d < dims; d++) {
          centroids[c][d] = sums[c][d] / counts[c];
        }
      }
    }

    if (!changed) break;
  }

  let wcss = 0;
  for (let i = 0; i < n; i++) {
    wcss += sqDist(vectors[i], centroids[assignments[i]]);
  }

  return { assignments, centroids, wcss: Number(wcss.toFixed(2)), iter };
}

function computeSilhouette(
  vectors: number[][],
  assignments: number[],
  k: number
): number {
  const n = vectors.length;
  if (n <= k || k < 2) return 0;

  let totalSil = 0;
  for (let i = 0; i < n; i++) {
    const ci = assignments[i];
    let intraSum = 0;
    let intraCount = 0;
    const interSums = new Array<number>(k).fill(0);
    const interCounts = new Array<number>(k).fill(0);

    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const dist = Math.sqrt(sqDist(vectors[i], vectors[j]));
      const cj = assignments[j];
      if (cj === ci) {
        intraSum += dist;
        intraCount++;
      } else {
        interSums[cj] += dist;
        interCounts[cj]++;
      }
    }

    const a = intraCount > 0 ? intraSum / intraCount : 0;
    let b = Infinity;
    for (let c = 0; c < k; c++) {
      if (c === ci || interCounts[c] === 0) continue;
      const avg = interSums[c] / interCounts[c];
      if (avg < b) b = avg;
    }
    if (!Number.isFinite(b)) b = 0;
    const denom = Math.max(a, b);
    totalSil += denom === 0 ? 0 : (b - a) / denom;
  }

  return Number((totalSil / n).toFixed(3));
}

function describeClusterProfile(centroid: Record<string, number>): string {
  const bk = centroid.bk ?? 26;
  const rh = centroid.rh ?? 80;
  const kec = centroid.kecepatan_angin ?? 5;

  const tempDesc =
    bk >= 28 ? 'Suhu udara hangat' : bk <= 25 ? 'Suhu relatif sejuk' : 'Suhu moderat';
  const humDesc =
    rh >= 85
      ? 'kelembaban tinggi'
      : rh <= 72
        ? 'kelembaban lebih kering'
        : 'kelembaban sedang';
  const windDesc =
    kec >= 9 ? 'kecepatan angin tinggi' : 'angin tenang hingga sedang';
  return `${tempDesc}, ${humDesc}, serta ${windDesc}.`;
}

const DEFAULT_MINING_STATE: MiningWorkspaceState = {
  preprocessing: null,
  feature_engineering: null,
  feature_selection: null,
  clustering: null,
};

export const miningService = {
  getWorkspace(): MiningWorkspaceState {
    return readStorage<MiningWorkspaceState>(
      STORAGE_KEYS.MINING,
      () => DEFAULT_MINING_STATE
    );
  },

  saveWorkspace(state: MiningWorkspaceState): MiningWorkspaceState {
    writeStorage(STORAGE_KEYS.MINING, state);
    return state;
  },

  runPreprocessing(
    rows: RasonObservation[],
    options: {
      hapus_outlier: boolean;
      hapus_duplikat?: boolean;
      strategi_missing: MissingStrategy;
      ambang_iqr?: number;
    }
  ): MiningPreprocessingResult {
    const rawCount = rows.length;

    const completeRows =
      options.strategi_missing === 'drop'
        ? rows.filter(hasCompleteNumericFeatures)
        : rows.map((r) => ({
            ...r,
            pressure: extractNumericValue(r, 'pressure'),
            bk: extractNumericValue(r, 'bk'),
            bb: extractNumericValue(r, 'bb'),
            rh: extractNumericValue(r, 'rh'),
            arah_angin: extractNumericValue(r, 'arah_angin'),
            kecepatan_angin: extractNumericValue(r, 'kecepatan_angin'),
          }));
    const afterMissing = completeRows.length;

    const seen = new Set<string>();
    const nonDuplicateRows: RasonObservation[] = [];
    let duplicateCount = 0;
    for (const r of completeRows) {
      const key = `${r.tanggal}_${r.jam_utc}`;
      if (seen.has(key)) {
        duplicateCount++;
        if (!options.hapus_duplikat) nonDuplicateRows.push(r);
      } else {
        seen.add(key);
        nonDuplicateRows.push(r);
      }
    }

    const afterDuplicate = nonDuplicateRows.length;
    const outlierIds = detectIqrOutliers(
      nonDuplicateRows,
      options.ambang_iqr ?? 1.5
    );
    const afterOutlier = options.hapus_outlier
      ? Math.max(0, afterDuplicate - outlierIds.length)
      : afterDuplicate;

    const ws = this.getWorkspace();
    const featCount =
      ws.feature_selection?.fitur_terpilih.length ?? 5;

    const pipeline_stages: PipelineStageMetric[] = [
      {
        tahap: 'Raw Data',
        deskripsi: 'Data pengamatan RASON mentah dari penyimpanan',
        jumlah_sebelum: rawCount,
        jumlah_sesudah: rawCount,
      },
      {
        tahap: 'Cleaning',
        deskripsi: 'Normalisasi tipe angka & pembersihan spasi',
        jumlah_sebelum: rawCount,
        jumlah_sesudah: rawCount,
      },
      {
        tahap: 'Missing Value',
        deskripsi: `Penanganan nilai kosong (${options.strategi_missing})`,
        jumlah_sebelum: rawCount,
        jumlah_sesudah: afterMissing,
      },
      {
        tahap: 'Duplicate',
        deskripsi: 'Pemeriksaan kombinasi Tanggal + Jam UTC ganda',
        jumlah_sebelum: afterMissing,
        jumlah_sesudah: afterDuplicate,
      },
      {
        tahap: 'Outlier (IQR)',
        deskripsi: `Deteksi outlier IQR × ${options.ambang_iqr ?? 1.5}`,
        jumlah_sebelum: afterDuplicate,
        jumlah_sesudah: afterOutlier,
      },
      {
        tahap: 'Encoding',
        deskripsi: 'Transformasi arah angin menjadi sin(θ) & cos(θ)',
        jumlah_sebelum: afterOutlier,
        jumlah_sesudah: afterOutlier,
      },
      {
        tahap: 'Feature Engineering',
        deskripsi: 'Pembentukan fitur numerik siap analisis',
        jumlah_sebelum: afterOutlier,
        jumlah_sesudah: afterOutlier,
      },
      {
        tahap: 'Feature Selection',
        deskripsi: `Menggunakan ${featCount} fitur atmosfer terpilih`,
        jumlah_sebelum: afterOutlier,
        jumlah_sesudah: afterOutlier,
      },
      {
        tahap: 'Scaling',
        deskripsi: `Standardisasi vektor (${ws.feature_engineering?.metode_skala ?? 'zscore'})`,
        jumlah_sebelum: afterOutlier,
        jumlah_sesudah: afterOutlier,
      },
      {
        tahap: 'Ready for K-Means',
        deskripsi: 'Dataset bersih siap dikelompokkan',
        jumlah_sebelum: afterOutlier,
        jumlah_sesudah: afterOutlier,
      },
    ];

    const result: MiningPreprocessingResult = {
      total_awal: rawCount,
      total_bersih: afterOutlier,
      jumlah_duplikat: duplicateCount,
      jumlah_outlier_terdeteksi: outlierIds.length,
      outlier_ids: outlierIds,
      hapus_outlier: options.hapus_outlier,
      hapus_duplikat: Boolean(options.hapus_duplikat),
      strategi_missing: options.strategi_missing,
      pipeline_stages,
      dijalankan_pada: new Date().toISOString(),
    };

    this.saveWorkspace({ ...ws, preprocessing: result });
    return result;
  },

  runFeatureEngineering(options: {
    metode_skala: ScalingMethod;
    fitur_turunan_aktif: boolean;
  }): MiningFeatureEngineeringResult {
    const fitur_tersedia = ALL_MINING_FEATURES.filter(
      (f) => options.fitur_turunan_aktif || !f.turunan
    );
    const result: MiningFeatureEngineeringResult = {
      metode_skala: options.metode_skala,
      fitur_turunan_aktif: options.fitur_turunan_aktif,
      fitur_tersedia,
      dijalankan_pada: new Date().toISOString(),
    };
    const ws = this.getWorkspace();
    this.saveWorkspace({ ...ws, feature_engineering: result });
    return result;
  },

  runFeatureSelection(
    rows: RasonObservation[],
    selectedKeys: string[],
    ambangVariansi = 0.05
  ): MiningFeatureSelectionResult {
    const ws = this.getWorkspace();
    const validRows = getNumericCleanRows(rows);
    const available = ALL_MINING_FEATURES;

    const vectorsByFeat: Record<string, number[]> = {};
    for (const feat of available) {
      vectorsByFeat[feat.key] = validRows.map((r) => extractNumericValue(r, feat.key));
    }

    const skor_fitur = available.map((feat) => {
      const vals = vectorsByFeat[feat.key];
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const span = max - min || 1;
      const norm = vals.map((v) => (v - min) / span);
      const mean = norm.reduce((s, v) => s + v, 0) / (norm.length || 1);
      const variansi = Number(
        (
          norm.reduce((s, v) => s + (v - mean) ** 2, 0) / (norm.length || 1)
        ).toFixed(4)
      );
      const otherCorrs = available
        .filter((o) => o.key !== feat.key)
        .map((o) => Math.abs(pearsonCorrelation(vals, vectorsByFeat[o.key])));
      const korelasi_rata = Number(
        (
          otherCorrs.reduce((s, c) => s + c, 0) / (otherCorrs.length || 1)
        ).toFixed(3)
      );

      return {
        key: feat.key,
        label: feat.label,
        variansi,
        korelasi_rata,
        terpilih: selectedKeys.includes(feat.key),
      };
    });

    const result: MiningFeatureSelectionResult = {
      fitur_terpilih: selectedKeys,
      ambang_variansi: ambangVariansi,
      skor_fitur,
      dijalankan_pada: new Date().toISOString(),
    };
    this.saveWorkspace({ ...ws, feature_selection: result });
    return result;
  },

  previewKMeans(
    rows: RasonObservation[],
    options: {
      k: number;
      max_iter?: number;
      fitur?: string[];
      metode_skala?: ScalingMethod;
      periode_awal?: string;
      periode_akhir?: string;
    }
  ): MiningClusteringResult {
    const ws = this.getWorkspace();
    const prep = ws.preprocessing;

    let candidateRows = getNumericCleanRows(rows);
    if (options.periode_awal) {
      candidateRows = candidateRows.filter(
        (r) => r.tanggal >= options.periode_awal!
      );
    }
    if (options.periode_akhir) {
      candidateRows = candidateRows.filter(
        (r) => r.tanggal <= options.periode_akhir!
      );
    }
    if (prep && prep.hapus_outlier) {
      const clean = candidateRows.filter((r) => !prep.outlier_ids.includes(r.id));
      if (clean.length >= 6) candidateRows = clean;
    }

    const activeRows = candidateRows.length >= 2 ? candidateRows : getNumericCleanRows(rows);
    const fitur =
      options.fitur && options.fitur.length >= 2
        ? options.fitur
        : ws.feature_selection?.fitur_terpilih &&
            ws.feature_selection.fitur_terpilih.length >= 2
          ? ws.feature_selection.fitur_terpilih
          : ['pressure', 'bk', 'rh', 'kecepatan_angin', 'sin_arah', 'cos_arah'];

    const metodeSkala =
      options.metode_skala ?? ws.feature_engineering?.metode_skala ?? 'zscore';

    const rawMatrix = activeRows.map((row) =>
      fitur.map((key) => extractNumericValue(row, key))
    );
    const scaledMatrix = scaleVectors(rawMatrix, metodeSkala);
    const pcaCoords = computePca2D(scaledMatrix);

    const elbow_points: Array<{ k: number; wcss: number; silhouette: number }> =
      [];
    for (let testK = 2; testK <= 6; testK++) {
      const res = runSingleKMeans(scaledMatrix, testK, options.max_iter ?? 60);
      const sil = computeSilhouette(scaledMatrix, res.assignments, testK);
      elbow_points.push({ k: testK, wcss: res.wcss, silhouette: sil });
    }

    const mainRun = runSingleKMeans(
      scaledMatrix,
      options.k,
      options.max_iter ?? 60
    );
    const silhouette = computeSilhouette(
      scaledMatrix,
      mainRun.assignments,
      options.k
    );

    const anggota: ClusteredRow[] = activeRows.map((row, idx) => {
      const clusterId = mainRun.assignments[idx];
      const dist = Math.sqrt(
        sqDist(scaledMatrix[idx], mainRun.centroids[clusterId])
      );
      const fitur_nilai: Record<string, number> = {};
      const fitur_skala: Record<string, number> = {};
      fitur.forEach((key, fIdx) => {
        fitur_nilai[key] = rawMatrix[idx][fIdx];
        fitur_skala[key] = Number(scaledMatrix[idx][fIdx].toFixed(3));
      });
      return {
        rason_id: row.id,
        tanggal: row.tanggal,
        jam_utc: row.jam_utc,
        pressure: extractNumericValue(row, 'pressure'),
        temperature: extractNumericValue(row, 'bk'),
        rh: extractNumericValue(row, 'rh'),
        wind_speed: extractNumericValue(row, 'kecepatan_angin'),
        cluster_id: clusterId,
        jarak_centroid: Number(dist.toFixed(3)),
        pc1: pcaCoords[idx]?.pc1 ?? 0,
        pc2: pcaCoords[idx]?.pc2 ?? 0,
        fitur_nilai,
        fitur_skala,
      };
    });

    const profil_cluster: ClusterProfile[] = Array.from(
      { length: options.k },
      (_, cid) => {
        const members = anggota.filter((a) => a.cluster_id === cid);
        const centroid: Record<string, number> = {};
        for (const key of fitur) {
          const avg =
            members.reduce((s, m) => s + (m.fitur_nilai[key] ?? 0), 0) /
            (members.length || 1);
          centroid[key] = Number(avg.toFixed(2));
        }
        return {
          cluster_id: cid,
          nama_cluster: `Cluster ${cid + 1}`,
          warna: CLUSTER_COLORS[cid % CLUSTER_COLORS.length],
          jumlah_anggota: members.length,
          persentase: Number(
            ((members.length / (anggota.length || 1)) * 100).toFixed(1)
          ),
          centroid,
          ringkasan: describeClusterProfile(centroid),
        };
      }
    );

    const sortedDates = [...activeRows]
      .map((r) => r.tanggal)
      .sort((a, b) => a.localeCompare(b));

    return {
      k: options.k,
      max_iter: options.max_iter ?? 60,
      iterasi_selesai: mainRun.iter,
      silhouette_score: silhouette,
      inertia_wcss: mainRun.wcss,
      metode_skala: metodeSkala,
      periode_awal: options.periode_awal || sortedDates[0] || '',
      periode_akhir:
        options.periode_akhir || sortedDates[sortedDates.length - 1] || '',
      menggunakan_pca: fitur.length > 2,
      elbow_points,
      fitur_digunakan: fitur,
      profil_cluster,
      anggota,
      dijalankan_pada: new Date().toISOString(),
    };
  },

  runKMeans(
    rows: RasonObservation[],
    options: {
      k: number;
      max_iter?: number;
      fitur?: string[];
      metode_skala?: ScalingMethod;
      periode_awal?: string;
      periode_akhir?: string;
    }
  ): MiningClusteringResult {
    const ws = this.getWorkspace();
    const result = this.previewKMeans(rows, options);
    this.saveWorkspace({ ...ws, clustering: result });
    return result;
  },
};
