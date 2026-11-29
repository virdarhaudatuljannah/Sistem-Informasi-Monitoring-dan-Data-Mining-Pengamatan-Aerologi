import {
  Activity,
  BarChart3,
  BoxSelect,
  Clock,
  Compass,
  Droplets,
  Gauge,
  GitCompare,
  Grid3X3,
  Layers,
  LucideIcon,
  Package,
  PieChart as PieChartIcon,
  Radio,
  ScatterChart as ScatterIcon,
  Sparkles,
  Tag,
  Thermometer,
  TrendingUp,
  Wind,
} from 'lucide-react';
import { parseOpsFeet } from '@/src/lib/aerologiValidation';
import { BULAN_SINGKAT_ID, formatUtcDateAxis } from '@/src/lib/utils';
import {
  computeStats,
  EDA_VARIABLES,
  extractNumericValue,
  miningService,
  pearsonCorrelation,
} from '@/src/services/miningService';
import {
  MiningWorkspaceState,
  ObservationStatus,
  PibalObservation,
  RasonObservation,
} from '@/src/types/aerologi';

export type ChartCategory =
  | 'Pengamatan RASON'
  | 'Pengamatan PIBAL'
  | 'Perbandingan'
  | 'Data Mining';

export type ChartRenderKind =
  | 'bar'
  | 'line'
  | 'area'
  | 'donut'
  | 'radar'
  | 'scatter'
  | 'boxplot'
  | 'heatmap';

export type GrafikJamFilter = 'ALL' | '00' | '12' | '06' | '18';

export interface ChartFilterRequirements {
  periode: boolean;
  jamUtc: boolean;
  status: boolean;
  variabelTunggal?: boolean;
  variabelGanda?: boolean;
  jumlahCluster?: boolean;
}

export interface ChartProviderFilters {
  startDate: string;
  endDate: string;
  jamUtc: GrafikJamFilter;
  status: 'ALL' | ObservationStatus;
  variable: string;
  scatterX: string;
  scatterY: string;
  kCluster: number;
}

export interface ChartProviderContext {
  rason: RasonObservation[];
  pibal: PibalObservation[];
  mining: MiningWorkspaceState;
  filters: ChartProviderFilters;
}

export interface ChartSeriesMeta {
  key: string;
  label: string;
  color: string;
}

export interface ChartTableHeader {
  key: string;
  label: string;
}

export interface BoxplotItem {
  key: string;
  label: string;
  satuan: string;
  min: number;
  q1: number;
  median: number;
  mean: number;
  q3: number;
  max: number;
}

export interface ChartDatasetPayload {
  kind: ChartRenderKind;
  rows: Array<Record<string, string | number>>;
  xKey: string;
  series: ChartSeriesMeta[];
  tableHeaders: ChartTableHeader[];
  stacked?: boolean;
  referenceLines?: Array<{ y: number; label: string; color: string }>;
  yDomain?: [number | 'auto', number | 'auto'];
  yUnit?: string;
  xUnit?: string;
  scatterGroups?: Array<{
    name: string;
    color: string;
    points: Array<Record<string, string | number>>;
  }>;
  boxplotItems?: BoxplotItem[];
  heatmapVariables?: string[];
  heatmapRows?: Array<{
    label: string;
    values: Array<{ col: string; r: number }>;
  }>;
  emptyReason?: 'no-data' | 'no-clustering';
  note?: string;
}

export interface ChartConfig {
  id: string;
  nama: string;
  kategori: ChartCategory;
  ikon: LucideIcon;
  deskripsi: string;
  filterDibutuhkan: ChartFilterRequirements;
  penyediaData: (ctx: ChartProviderContext) => ChartDatasetPayload;
}

export const HISTOGRAM_VARIABLES = [
  { key: 'pressure', label: 'Pressure (hPa)', satuan: 'hPa' },
  { key: 'bk', label: 'Temperature (°C)', satuan: '°C' },
  { key: 'rh', label: 'Relative Humidity (%)', satuan: '%' },
  { key: 'kecepatan_angin', label: 'Wind Speed (knot)', satuan: 'kt' },
];

export const SCATTER_VARIABLES = EDA_VARIABLES;

function filterRason(
  rows: RasonObservation[],
  filters: ChartProviderFilters,
  applyStatus = true
): RasonObservation[] {
  return rows
    .filter((r) => {
      if (filters.startDate && r.tanggal < filters.startDate) return false;
      if (filters.endDate && r.tanggal > filters.endDate) return false;
      if (filters.jamUtc !== 'ALL' && (filters.jamUtc === '00' || filters.jamUtc === '12') && r.jam_utc !== filters.jamUtc)
        return false;
      if (applyStatus && filters.status !== 'ALL' && r.status !== filters.status)
        return false;
      return true;
    })
    .sort((a, b) =>
      a.tanggal !== b.tanggal
        ? a.tanggal.localeCompare(b.tanggal)
        : a.jam_utc.localeCompare(b.jam_utc)
    );
}

function filterPibal(
  rows: PibalObservation[],
  filters: ChartProviderFilters,
  applyStatus = true
): PibalObservation[] {
  return rows
    .filter((p) => {
      if (filters.startDate && p.tanggal < filters.startDate) return false;
      if (filters.endDate && p.tanggal > filters.endDate) return false;
      if (filters.jamUtc !== 'ALL' && (filters.jamUtc === '06' || filters.jamUtc === '18') && p.jam_utc !== filters.jamUtc)
        return false;
      if (applyStatus && filters.status !== 'ALL' && p.status !== filters.status)
        return false;
      return true;
    })
    .sort((a, b) =>
      a.tanggal !== b.tanggal
        ? a.tanggal.localeCompare(b.tanggal)
        : a.jam_utc.localeCompare(b.jam_utc)
    );
}

function getPreprocessedRason(ctx: ChartProviderContext): RasonObservation[] {
  const base = filterRason(ctx.rason, ctx.filters, true).filter(
    (r) =>
      r.pressure !== null &&
      r.bk !== null &&
      r.rh !== null &&
      r.arah_angin !== null &&
      r.kecepatan_angin !== null
  );
  const prep = ctx.mining.preprocessing;
  if (prep && prep.hapus_outlier && prep.outlier_ids.length > 0) {
    return base.filter((r) => !prep.outlier_ids.includes(r.id));
  }
  return base;
}

const COMPASS_SECTORS = [
  { label: 'U (N)', min: 337.5, max: 360 },
  { label: 'TL (NE)', min: 22.5, max: 67.5 },
  { label: 'T (E)', min: 67.5, max: 112.5 },
  { label: 'TG (SE)', min: 112.5, max: 157.5 },
  { label: 'S (S)', min: 157.5, max: 202.5 },
  { label: 'BD (SW)', min: 202.5, max: 247.5 },
  { label: 'B (W)', min: 247.5, max: 292.5 },
  { label: 'BL (NW)', min: 292.5, max: 337.5 },
];

function getCompassLabel(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  if (norm >= 337.5 || norm < 22.5) return 'U (N)';
  for (const s of COMPASS_SECTORS.slice(1)) {
    if (norm >= s.min && norm < s.max) return s.label;
  }
  return 'U (N)';
}

function buildStatusDonut(
  items: Array<{ status: ObservationStatus }>
): ChartDatasetPayload {
  if (items.length === 0) {
    return {
      kind: 'donut',
      rows: [],
      xKey: 'status',
      series: [],
      tableHeaders: [],
      emptyReason: 'no-data',
    };
  }
  const counts = [
    {
      status: 'Completed',
      jumlah: items.filter((i) => i.status === 'Completed').length,
      color: '#16A34A',
    },
    {
      status: 'Pending',
      jumlah: items.filter((i) => i.status === 'Pending').length,
      color: '#F59E0B',
    },
    {
      status: 'Trouble',
      jumlah: items.filter((i) => i.status === 'Trouble').length,
      color: '#DC2626',
    },
  ];
  const total = items.length || 1;
  return {
    kind: 'donut',
    xKey: 'status',
    rows: counts.map((c) => ({
      status: c.status,
      jumlah: c.jumlah,
      persentase: `${((c.jumlah / total) * 100).toFixed(1)}%`,
      color: c.color,
    })),
    series: counts.map((c) => ({
      key: c.status,
      label: c.status,
      color: c.color,
    })),
    tableHeaders: [
      { key: 'status', label: 'Status' },
      { key: 'jumlah', label: 'Jumlah Pengamatan' },
      { key: 'persentase', label: 'Persentase' },
    ],
  };
}

const DONUT_PALETTE = ['#0057B8', '#0EA5E9', '#16A34A', '#F59E0B', '#DC2626', '#7C3AED'];

export const CHART_CATEGORIES: ChartCategory[] = [
  'Pengamatan RASON',
  'Pengamatan PIBAL',
  'Perbandingan',
  'Data Mining',
];

export const chartRegistry: ChartConfig[] = [
  // =========================================================
  // A. PENGAMATAN RASON
  // =========================================================
  {
    id: 'rason-per-hari',
    nama: 'Pengamatan RASON per Hari',
    kategori: 'Pengamatan RASON',
    ikon: BarChart3,
    deskripsi: 'Jumlah peluncuran Radiosonde (RASON) per tanggal pengamatan UTC (00 & 12 UTC).',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterRason(ctx.rason, ctx.filters, true);
      if (list.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const map = new Map<string, { tanggal: string; label: string; jumlah: number }>();
      for (const r of list) {
        const cur = map.get(r.tanggal) ?? { tanggal: r.tanggal, label: formatUtcDateAxis(r.tanggal), jumlah: 0 };
        cur.jumlah += 1;
        map.set(r.tanggal, cur);
      }
      const rows = Array.from(map.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      return {
        kind: 'bar',
        xKey: 'label',
        rows,
        series: [{ key: 'jumlah', label: 'Jumlah RASON', color: '#0057B8' }],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'jumlah', label: 'Jumlah Pengamatan' },
        ],
      };
    },
  },
  {
    id: 'rason-status',
    nama: 'Distribusi Status RASON',
    kategori: 'Pengamatan RASON',
    ikon: PieChartIcon,
    deskripsi: 'Proporsi status pengamatan RASON (Completed, Pending, dan Trouble).',
    filterDibutuhkan: { periode: true, jamUtc: true, status: false },
    penyediaData: (ctx) => buildStatusDonut(filterRason(ctx.rason, ctx.filters, false)),
  },
  {
    id: 'rason-ketinggian',
    nama: 'Grafik Ketinggian RASON (00Z & 12Z)',
    kategori: 'Pengamatan RASON',
    ikon: TrendingUp,
    deskripsi: 'Tren ketinggian maksimum (OPS s/d dalam ft) pengamatan RASON 00 UTC vs 12 UTC.',
    filterDibutuhkan: { periode: true, jamUtc: false, status: true },
    penyediaData: (ctx) => {
      const noJam = { ...ctx.filters, jamUtc: 'ALL' as const };
      const list = filterRason(ctx.rason, noJam, true);
      const byDate = new Map<string, { tanggal: string; label: string; z00?: number; z12?: number }>();
      for (const r of list) {
        const ft = parseOpsFeet(r.ops);
        if (ft === null) continue;
        const cur = byDate.get(r.tanggal) ?? { tanggal: r.tanggal, label: formatUtcDateAxis(r.tanggal) };
        if (r.jam_utc === '00') cur.z00 = ft;
        else cur.z12 = ft;
        byDate.set(r.tanggal, cur);
      }
      const rows = Array.from(byDate.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      if (rows.length === 0) {
        return { kind: 'line', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      return {
        kind: 'line',
        xKey: 'label',
        yDomain: ['auto', 'auto'],
        yUnit: 'ft',
        rows: rows.map((r) => ({
          label: r.label,
          tanggal: r.tanggal,
          z00: r.z00 ?? 0,
          z12: r.z12 ?? 0,
        })),
        series: [
          { key: 'z00', label: 'RASON 00Z (ft)', color: '#0057B8' },
          { key: 'z12', label: 'RASON 12Z (ft)', color: '#16A34A' },
        ],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'z00', label: '00Z OPS (ft)' },
          { key: 'z12', label: '12Z OPS (ft)' },
        ],
      };
    },
  },
  {
    id: 'rason-ambang-tekanan',
    nama: 'Persentase <100mb & <30mb per Bulan',
    kategori: 'Pengamatan RASON',
    ikon: Layers,
    deskripsi: 'Persentase capaian balon RASON mencapai tekanan <100 hPa dan <30 hPa per bulan.',
    filterDibutuhkan: { periode: false, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = ctx.rason.filter((r) => {
        if (ctx.filters.jamUtc !== 'ALL' && (ctx.filters.jamUtc === '00' || ctx.filters.jamUtc === '12') && r.jam_utc !== ctx.filters.jamUtc) return false;
        if (ctx.filters.status !== 'ALL' && r.status !== ctx.filters.status) return false;
        return r.status !== 'Pending' && r.ops.trim() !== '';
      });
      if (list.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'bulan', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const byMonth = new Map<string, { ym: string; opr: number; lt100: number; lt30: number }>();
      for (const r of list) {
        const ym = r.tanggal.slice(0, 7);
        const cur = byMonth.get(ym) ?? { ym, opr: 0, lt100: 0, lt30: 0 };
        cur.opr += 1;
        if (parseOpsFeet(r.ops) !== null && r.press_akhir !== null) {
          if (r.press_akhir < 100) cur.lt100 += 1;
          if (r.press_akhir < 30) cur.lt30 += 1;
        }
        byMonth.set(ym, cur);
      }
      const rows = Array.from(byMonth.values())
        .sort((a, b) => a.ym.localeCompare(b.ym))
        .map((m) => {
          const [y, mm] = m.ym.split('-').map(Number);
          return {
            bulan: `${BULAN_SINGKAT_ID[(mm || 1) - 1]} ${y}`,
            p100: m.opr > 0 ? Math.round((m.lt100 / m.opr) * 100) : 0,
            p30: m.opr > 0 ? Math.round((m.lt30 / m.opr) * 100) : 0,
            opr: m.opr,
          };
        });
      return {
        kind: 'bar',
        xKey: 'bulan',
        yDomain: [0, 100],
        rows,
        series: [
          { key: 'p100', label: '< 100 mb (%)', color: '#0057B8' },
          { key: 'p30', label: '< 30 mb (%)', color: '#16A34A' },
        ],
        tableHeaders: [
          { key: 'bulan', label: 'Bulan' },
          { key: 'opr', label: 'Jml OPR' },
          { key: 'p100', label: '< 100mb (%)' },
          { key: 'p30', label: '< 30mb (%)' },
        ],
      };
    },
  },
  {
    id: 'rason-ket-balon',
    nama: 'Distribusi KET Balon RASON',
    kategori: 'Pengamatan RASON',
    ikon: Tag,
    deskripsi: 'Proporsi kode KET balon RASON (I.P, M.T, N.S, dll.) pada periode terpilih.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterRason(ctx.rason, ctx.filters, true);
      if (list.length === 0) {
        return { kind: 'donut', rows: [], xKey: 'ket', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const counts = new Map<string, number>();
      for (const r of list) {
        const k = r.keterangan.trim() || 'KOSONG';
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
      const total = list.length || 1;
      return {
        kind: 'donut',
        xKey: 'ket',
        rows: entries.map(([ket, jumlah], i) => ({
          ket,
          jumlah,
          persentase: `${((jumlah / total) * 100).toFixed(1)}%`,
          color: DONUT_PALETTE[i % DONUT_PALETTE.length],
        })),
        series: entries.map(([ket], i) => ({
          key: ket,
          label: ket,
          color: DONUT_PALETTE[i % DONUT_PALETTE.length],
        })),
        tableHeaders: [
          { key: 'ket', label: 'Kode KET' },
          { key: 'jumlah', label: 'Jumlah' },
          { key: 'persentase', label: 'Persentase' },
        ],
      };
    },
  },
  {
    id: 'rason-pemakaian-alat',
    nama: 'Pemakaian Alat RASON per Hari',
    kategori: 'Pengamatan RASON',
    ikon: Package,
    deskripsi: 'Stacked bar jumlah pemakaian B. PUTIH, TRF, dan PARASUT harian.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterRason(ctx.rason, ctx.filters, true);
      if (list.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const map = new Map<string, { tanggal: string; label: string; b_putih: number; trf: number; parasut: number }>();
      for (const r of list) {
        const cur = map.get(r.tanggal) ?? { tanggal: r.tanggal, label: formatUtcDateAxis(r.tanggal), b_putih: 0, trf: 0, parasut: 0 };
        cur.b_putih += r.b_putih;
        cur.trf += r.trf;
        cur.parasut += r.parasut;
        map.set(r.tanggal, cur);
      }
      const rows = Array.from(map.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      return {
        kind: 'bar',
        stacked: true,
        xKey: 'label',
        rows,
        series: [
          { key: 'b_putih', label: 'B. PUTIH', color: '#0057B8' },
          { key: 'trf', label: 'TRF', color: '#16A34A' },
          { key: 'parasut', label: 'PARASUT', color: '#F59E0B' },
        ],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'b_putih', label: 'B. PUTIH' },
          { key: 'trf', label: 'TRF' },
          { key: 'parasut', label: 'PARASUT' },
        ],
      };
    },
  },
  {
    id: 'rason-tekanan',
    nama: 'Tekanan RASON',
    kategori: 'Pengamatan RASON',
    ikon: Gauge,
    deskripsi: 'Tren tekanan udara permukaan (hPa) per tanggal dan jam pengamatan UTC.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterRason(ctx.rason, ctx.filters, true).filter((r) => r.pressure !== null);
      if (list.length === 0) {
        return { kind: 'line', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const rows = list.map((r) => ({
        label: `${formatUtcDateAxis(r.tanggal)} ${r.jam_utc}Z`,
        tanggal: r.tanggal,
        jam_utc: `${r.jam_utc} UTC`,
        pressure: r.pressure!,
      }));
      return {
        kind: 'line',
        xKey: 'label',
        yDomain: ['auto', 'auto'],
        yUnit: 'hPa',
        rows,
        series: [{ key: 'pressure', label: 'Tekanan (hPa)', color: '#0057B8' }],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'jam_utc', label: 'Jam UTC' },
          { key: 'pressure', label: 'Tekanan (hPa)' },
        ],
      };
    },
  },
  {
    id: 'rason-temperatur',
    nama: 'Temperatur RASON (BK & BB)',
    kategori: 'Pengamatan RASON',
    ikon: Thermometer,
    deskripsi: 'Perbandingan suhu Bola Kering (BK) dan Bola Basah (BB) RASON dalam °C.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterRason(ctx.rason, ctx.filters, true).filter((r) => r.bk !== null && r.bb !== null);
      if (list.length === 0) {
        return { kind: 'line', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const rows = list.map((r) => ({
        label: `${formatUtcDateAxis(r.tanggal)} ${r.jam_utc}Z`,
        tanggal: r.tanggal,
        jam_utc: `${r.jam_utc} UTC`,
        bk: r.bk!,
        bb: r.bb!,
      }));
      return {
        kind: 'line',
        xKey: 'label',
        yDomain: ['auto', 'auto'],
        yUnit: '°C',
        rows,
        series: [
          { key: 'bk', label: 'Bola Kering / BK (°C)', color: '#DC2626' },
          { key: 'bb', label: 'Bola Basah / BB (°C)', color: '#1677C8' },
        ],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'jam_utc', label: 'Jam UTC' },
          { key: 'bk', label: 'BK (°C)' },
          { key: 'bb', label: 'BB (°C)' },
        ],
      };
    },
  },
  {
    id: 'rason-rh',
    nama: 'Kelembapan Relatif (RH) RASON',
    kategori: 'Pengamatan RASON',
    ikon: Droplets,
    deskripsi: 'Grafik area kelembapan relatif (RH %) pengamatan RASON per jam UTC.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterRason(ctx.rason, ctx.filters, true).filter((r) => r.rh !== null);
      if (list.length === 0) {
        return { kind: 'area', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const rows = list.map((r) => ({
        label: `${formatUtcDateAxis(r.tanggal)} ${r.jam_utc}Z`,
        tanggal: r.tanggal,
        jam_utc: `${r.jam_utc} UTC`,
        rh: r.rh!,
      }));
      return {
        kind: 'area',
        xKey: 'label',
        yDomain: [40, 100],
        yUnit: '%',
        rows,
        series: [{ key: 'rh', label: 'RH (%)', color: '#16A34A' }],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'jam_utc', label: 'Jam UTC' },
          { key: 'rh', label: 'RH (%)' },
        ],
      };
    },
  },
  {
    id: 'rason-wind-speed',
    nama: 'Kecepatan Angin RASON',
    kategori: 'Pengamatan RASON',
    ikon: Wind,
    deskripsi: 'Grafik kecepatan angin permukaan (knot) hasil pengamatan RASON (UTC).',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterRason(ctx.rason, ctx.filters, true).filter((r) => r.kecepatan_angin !== null);
      if (list.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const rows = list.map((r) => ({
        label: `${formatUtcDateAxis(r.tanggal)} ${r.jam_utc}Z`,
        tanggal: r.tanggal,
        jam_utc: `${r.jam_utc} UTC`,
        kecepatan: r.kecepatan_angin!,
      }));
      return {
        kind: 'bar',
        xKey: 'label',
        yUnit: 'kt',
        rows,
        series: [{ key: 'kecepatan', label: 'Kecepatan Angin (kt)', color: '#F59E0B' }],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'jam_utc', label: 'Jam UTC' },
          { key: 'kecepatan', label: 'Kecepatan (knot)' },
        ],
      };
    },
  },
  {
    id: 'rason-wind-dir',
    nama: 'Arah Angin RASON',
    kategori: 'Pengamatan RASON',
    ikon: Compass,
    deskripsi: 'Distribusi arah angin RASON ke dalam 8 sektor mata angin (radar melingkar).',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterRason(ctx.rason, ctx.filters, true).filter(
        (r) => r.arah_angin !== null && r.kecepatan_angin !== null
      );
      if (list.length === 0) {
        return { kind: 'radar', rows: [], xKey: 'arah', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const bucket = new Map<string, { jumlah: number; totalKec: number }>();
      COMPASS_SECTORS.forEach((s) => bucket.set(s.label, { jumlah: 0, totalKec: 0 }));
      for (const r of list) {
        const label = getCompassLabel(r.arah_angin!);
        const cur = bucket.get(label)!;
        cur.jumlah += 1;
        cur.totalKec += r.kecepatan_angin!;
      }
      const rows = COMPASS_SECTORS.map((s) => {
        const b = bucket.get(s.label)!;
        return {
          arah: s.label,
          frekuensi: b.jumlah,
          rata_kecepatan: b.jumlah > 0 ? Number((b.totalKec / b.jumlah).toFixed(1)) : 0,
        };
      });
      return {
        kind: 'radar',
        xKey: 'arah',
        rows,
        series: [
          { key: 'frekuensi', label: 'Frekuensi Kejadian', color: '#0057B8' },
          { key: 'rata_kecepatan', label: 'Rata-rata Kecepatan (kt)', color: '#0EA5E9' },
        ],
        tableHeaders: [
          { key: 'arah', label: 'Arah Mata Angin' },
          { key: 'frekuensi', label: 'Frekuensi (obs)' },
          { key: 'rata_kecepatan', label: 'Rata-rata Kecepatan (kt)' },
        ],
      };
    },
  },

  // =========================================================
  // B. PENGAMATAN PIBAL
  // =========================================================
  {
    id: 'pibal-per-hari',
    nama: 'Pengamatan PIBAL per Hari',
    kategori: 'Pengamatan PIBAL',
    ikon: Radio,
    deskripsi: 'Jumlah pengamatan Pilot Balon (PIBAL) per tanggal pengamatan UTC (06 & 18 UTC).',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterPibal(ctx.pibal, ctx.filters, true);
      if (list.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const map = new Map<string, { tanggal: string; label: string; jumlah: number }>();
      for (const p of list) {
        const cur = map.get(p.tanggal) ?? { tanggal: p.tanggal, label: formatUtcDateAxis(p.tanggal), jumlah: 0 };
        cur.jumlah += 1;
        map.set(p.tanggal, cur);
      }
      const rows = Array.from(map.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      return {
        kind: 'bar',
        xKey: 'label',
        rows,
        series: [{ key: 'jumlah', label: 'Jumlah PIBAL', color: '#0EA5E9' }],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'jumlah', label: 'Jumlah Pengamatan' },
        ],
      };
    },
  },
  {
    id: 'pibal-status',
    nama: 'Distribusi Status PIBAL',
    kategori: 'Pengamatan PIBAL',
    ikon: PieChartIcon,
    deskripsi: 'Proporsi status pengamatan PIBAL (Completed, Pending, dan Trouble).',
    filterDibutuhkan: { periode: true, jamUtc: true, status: false },
    penyediaData: (ctx) => buildStatusDonut(filterPibal(ctx.pibal, ctx.filters, false)),
  },
  {
    id: 'pibal-ketinggian',
    nama: 'Grafik Ketinggian PIBAL (06Z & 18Z)',
    kategori: 'Pengamatan PIBAL',
    ikon: TrendingUp,
    deskripsi: 'Ketinggian capaian balon pilot (ft) 06Z & 18Z dengan garis referensi 10.000 ft dan 19.000 ft.',
    filterDibutuhkan: { periode: true, jamUtc: false, status: true },
    penyediaData: (ctx) => {
      const noJam = { ...ctx.filters, jamUtc: 'ALL' as const };
      const list = filterPibal(ctx.pibal, noJam, true);
      const byDate = new Map<string, { tanggal: string; label: string; z06?: number; z18?: number }>();
      for (const p of list) {
        const ft = parseOpsFeet(p.ops);
        if (ft === null) continue;
        const cur = byDate.get(p.tanggal) ?? { tanggal: p.tanggal, label: formatUtcDateAxis(p.tanggal) };
        if (p.jam_utc === '06') cur.z06 = ft;
        else cur.z18 = ft;
        byDate.set(p.tanggal, cur);
      }
      const rows = Array.from(byDate.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      if (rows.length === 0) {
        return { kind: 'line', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      return {
        kind: 'line',
        xKey: 'label',
        yDomain: [0, 'auto'],
        yUnit: 'ft',
        referenceLines: [
          { y: 10000, label: '10.000 ft', color: '#F59E0B' },
          { y: 19000, label: '19.000 ft', color: '#DC2626' },
        ],
        rows: rows.map((r) => ({
          label: r.label,
          tanggal: r.tanggal,
          z06: r.z06 ?? 0,
          z18: r.z18 ?? 0,
        })),
        series: [
          { key: 'z06', label: 'PIBAL 06Z (ft)', color: '#0057B8' },
          { key: 'z18', label: 'PIBAL 18Z (ft)', color: '#0EA5E9' },
        ],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'z06', label: '06Z OPS (ft)' },
          { key: 'z18', label: '18Z OPS (ft)' },
        ],
      };
    },
  },
  {
    id: 'pibal-ket-kode',
    nama: 'Distribusi KET Pengamatan PIBAL',
    kategori: 'Pengamatan PIBAL',
    ikon: Tag,
    deskripsi: 'Proporsi kode KET PIBAL (LIC, RA, BB, MLC, LL) pada periode terpilih.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterPibal(ctx.pibal, ctx.filters, true);
      if (list.length === 0) {
        return { kind: 'donut', rows: [], xKey: 'ket', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const counts = new Map<string, number>();
      for (const p of list) {
        const k = p.ket_kode.trim() || 'KOSONG';
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
      const total = list.length || 1;
      return {
        kind: 'donut',
        xKey: 'ket',
        rows: entries.map(([ket, jumlah], i) => ({
          ket,
          jumlah,
          persentase: `${((jumlah / total) * 100).toFixed(1)}%`,
          color: DONUT_PALETTE[i % DONUT_PALETTE.length],
        })),
        series: entries.map(([ket], i) => ({
          key: ket,
          label: ket,
          color: DONUT_PALETTE[i % DONUT_PALETTE.length],
        })),
        tableHeaders: [
          { key: 'ket', label: 'Kode KET' },
          { key: 'jumlah', label: 'Jumlah' },
          { key: 'persentase', label: 'Persentase' },
        ],
      };
    },
  },
  {
    id: 'pibal-fasilitas',
    nama: 'Jumlah B.MERAH & LAMPION per Hari',
    kategori: 'Pengamatan PIBAL',
    ikon: Package,
    deskripsi: 'Pemakaian fasilitas B.MERAH dan LAMPION PIBAL per hari pengamatan.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const list = filterPibal(ctx.pibal, ctx.filters, true);
      if (list.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const map = new Map<string, { tanggal: string; label: string; b_merah: number; lampion: number }>();
      for (const p of list) {
        const cur = map.get(p.tanggal) ?? { tanggal: p.tanggal, label: formatUtcDateAxis(p.tanggal), b_merah: 0, lampion: 0 };
        cur.b_merah += p.b_merah;
        cur.lampion += p.lampion;
        map.set(p.tanggal, cur);
      }
      const rows = Array.from(map.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      return {
        kind: 'bar',
        stacked: true,
        xKey: 'label',
        rows,
        series: [
          { key: 'b_merah', label: 'B.MERAH', color: '#DC2626' },
          { key: 'lampion', label: 'LAMPION', color: '#F59E0B' },
        ],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'b_merah', label: 'B.MERAH' },
          { key: 'lampion', label: 'LAMPION' },
        ],
      };
    },
  },

  // =========================================================
  // C. PERBANDINGAN
  // =========================================================
  {
    id: 'compare-rason-pibal',
    nama: 'RASON vs PIBAL per Hari',
    kategori: 'Perbandingan',
    ikon: GitCompare,
    deskripsi: 'Perbandingan jumlah pengamatan harian RASON dan PIBAL dalam satu grafik.',
    filterDibutuhkan: { periode: true, jamUtc: false, status: true },
    penyediaData: (ctx) => {
      const noJam = { ...ctx.filters, jamUtc: 'ALL' as const };
      const rList = filterRason(ctx.rason, noJam, true);
      const pList = filterPibal(ctx.pibal, noJam, true);
      if (rList.length === 0 && pList.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'label', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const map = new Map<string, { tanggal: string; label: string; rason: number; pibal: number }>();
      for (const r of rList) {
        const cur = map.get(r.tanggal) ?? { tanggal: r.tanggal, label: formatUtcDateAxis(r.tanggal), rason: 0, pibal: 0 };
        cur.rason += 1;
        map.set(r.tanggal, cur);
      }
      for (const p of pList) {
        const cur = map.get(p.tanggal) ?? { tanggal: p.tanggal, label: formatUtcDateAxis(p.tanggal), rason: 0, pibal: 0 };
        cur.pibal += 1;
        map.set(p.tanggal, cur);
      }
      const rows = Array.from(map.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      return {
        kind: 'bar',
        xKey: 'label',
        rows,
        series: [
          { key: 'rason', label: 'RASON', color: '#0057B8' },
          { key: 'pibal', label: 'PIBAL', color: '#0EA5E9' },
        ],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'rason', label: 'Jumlah RASON' },
          { key: 'pibal', label: 'Jumlah PIBAL' },
        ],
      };
    },
  },
  {
    id: 'compare-utc-slots',
    nama: 'RASON 00 UTC vs 12 UTC',
    kategori: 'Perbandingan',
    ikon: Clock,
    deskripsi: 'Perbandingan jumlah & status pengamatan RASON pada jadwal 00 UTC dan 12 UTC.',
    filterDibutuhkan: { periode: true, jamUtc: false, status: true },
    penyediaData: (ctx) => {
      const noJam = { ...ctx.filters, jamUtc: 'ALL' as const };
      const rList = filterRason(ctx.rason, noJam, true);
      if (rList.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'status', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const statuses: ObservationStatus[] = ['Completed', 'Pending', 'Trouble'];
      const rows = statuses.map((st) => ({
        status: st,
        utc00: rList.filter((r) => r.status === st && r.jam_utc === '00').length,
        utc12: rList.filter((r) => r.status === st && r.jam_utc === '12').length,
      }));
      return {
        kind: 'bar',
        xKey: 'status',
        rows,
        series: [
          { key: 'utc00', label: 'RASON 00 UTC', color: '#0057B8' },
          { key: 'utc12', label: 'RASON 12 UTC', color: '#16A34A' },
        ],
        tableHeaders: [
          { key: 'status', label: 'Status' },
          { key: 'utc00', label: '00 UTC' },
          { key: 'utc12', label: '12 UTC' },
        ],
      };
    },
  },
  {
    id: 'compare-pibal-utc',
    nama: 'PIBAL 06 UTC vs 18 UTC',
    kategori: 'Perbandingan',
    ikon: Clock,
    deskripsi: 'Perbandingan jumlah & status pengamatan PIBAL pada jadwal 06 UTC dan 18 UTC.',
    filterDibutuhkan: { periode: true, jamUtc: false, status: true },
    penyediaData: (ctx) => {
      const noJam = { ...ctx.filters, jamUtc: 'ALL' as const };
      const pList = filterPibal(ctx.pibal, noJam, true);
      if (pList.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'status', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const statuses: ObservationStatus[] = ['Completed', 'Pending', 'Trouble'];
      const rows = statuses.map((st) => ({
        status: st,
        utc06: pList.filter((p) => p.status === st && p.jam_utc === '06').length,
        utc18: pList.filter((p) => p.status === st && p.jam_utc === '18').length,
      }));
      return {
        kind: 'bar',
        xKey: 'status',
        rows,
        series: [
          { key: 'utc06', label: 'PIBAL 06 UTC', color: '#0EA5E9' },
          { key: 'utc18', label: 'PIBAL 18 UTC', color: '#12304A' },
        ],
        tableHeaders: [
          { key: 'status', label: 'Status' },
          { key: 'utc06', label: '06 UTC' },
          { key: 'utc18', label: '18 UTC' },
        ],
      };
    },
  },

  // =========================================================
  // D. DATA MINING (Hanya Data RASON)
  // =========================================================
  {
    id: 'dm-histogram',
    nama: 'Histogram Variabel',
    kategori: 'Data Mining',
    ikon: BarChart3,
    deskripsi: 'Distribusi frekuensi variabel RASON hasil Preprocessing dalam 8 kelas interval.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true, variabelTunggal: true },
    penyediaData: (ctx) => {
      const data = getPreprocessedRason(ctx);
      if (data.length === 0) {
        return { kind: 'bar', rows: [], xKey: 'rentang', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const varKey = HISTOGRAM_VARIABLES.some((v) => v.key === ctx.filters.variable)
        ? ctx.filters.variable
        : 'bk';
      const meta = HISTOGRAM_VARIABLES.find((v) => v.key === varKey) ?? HISTOGRAM_VARIABLES[1];
      const vals = data.map((r) => extractNumericValue(r, varKey));
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const bins = 8;
      const step = (max - min) / bins || 1;
      const rows = Array.from({ length: bins }, (_, i) => {
        const low = min + i * step;
        const high = i === bins - 1 ? max + 0.001 : min + (i + 1) * step;
        const count = vals.filter((v) => v >= low && v < high).length;
        return {
          rentang: `${low.toFixed(1)}–${(min + (i + 1) * step).toFixed(1)}`,
          frekuensi: count,
        };
      });
      return {
        kind: 'bar',
        xKey: 'rentang',
        rows,
        series: [{ key: 'frekuensi', label: `Frekuensi ${meta.label}`, color: '#0057B8' }],
        tableHeaders: [
          { key: 'rentang', label: `Rentang ${meta.label}` },
          { key: 'frekuensi', label: 'Jumlah Observasi' },
        ],
        note: ctx.mining.preprocessing
          ? `Menggunakan dataset hasil Preprocessing (${data.length} observasi).`
          : `Menggunakan ${data.length} observasi RASON.`,
      };
    },
  },
  {
    id: 'dm-boxplot',
    nama: 'Boxplot Variabel',
    kategori: 'Data Mining',
    ikon: BoxSelect,
    deskripsi: 'Ringkasan lima angka (Min, Q1, Median, Q3, Max) dan nilai rata-rata variabel RASON.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const data = getPreprocessedRason(ctx);
      if (data.length === 0) {
        return { kind: 'boxplot', rows: [], xKey: 'variabel', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const boxplotItems: BoxplotItem[] = EDA_VARIABLES.map((v) => {
        const st = computeStats(data.map((r) => extractNumericValue(r, v.key)));
        return {
          key: v.key,
          label: v.label,
          satuan: v.satuan,
          min: st.min,
          q1: st.q1,
          median: st.median,
          mean: st.mean,
          q3: st.q3,
          max: st.max,
        };
      });
      return {
        kind: 'boxplot',
        xKey: 'variabel',
        rows: boxplotItems.map((b) => ({
          variabel: `${b.label} (${b.satuan})`,
          min: b.min,
          q1: b.q1,
          median: b.median,
          mean: b.mean,
          q3: b.q3,
          max: b.max,
        })),
        boxplotItems,
        series: [{ key: 'median', label: 'Median', color: '#0057B8' }],
        tableHeaders: [
          { key: 'variabel', label: 'Variabel' },
          { key: 'min', label: 'Min' },
          { key: 'q1', label: 'Q1' },
          { key: 'median', label: 'Median' },
          { key: 'mean', label: 'Mean' },
          { key: 'q3', label: 'Q3' },
          { key: 'max', label: 'Max' },
        ],
      };
    },
  },
  {
    id: 'dm-correlation',
    nama: 'Correlation Matrix',
    kategori: 'Data Mining',
    ikon: Grid3X3,
    deskripsi: 'Heatmap koefisien korelasi Pearson antar variabel numerik pengamatan RASON.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true },
    penyediaData: (ctx) => {
      const data = getPreprocessedRason(ctx);
      if (data.length < 2) {
        return { kind: 'heatmap', rows: [], xKey: 'variabel', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const vectors = new Map<string, number[]>();
      EDA_VARIABLES.forEach((v) =>
        vectors.set(v.key, data.map((r) => extractNumericValue(r, v.key)))
      );
      const heatmapVariables = EDA_VARIABLES.map((v) => v.label);
      const heatmapRows = EDA_VARIABLES.map((rowV) => ({
        label: rowV.label,
        values: EDA_VARIABLES.map((colV) => ({
          col: colV.label,
          r:
            rowV.key === colV.key
              ? 1
              : pearsonCorrelation(
                  vectors.get(rowV.key) ?? [],
                  vectors.get(colV.key) ?? []
                ),
        })),
      }));
      const rows = heatmapRows.map((hr) => {
        const rec: Record<string, string | number> = { variabel: hr.label };
        hr.values.forEach((c) => {
          rec[c.col] = c.r;
        });
        return rec;
      });
      return {
        kind: 'heatmap',
        xKey: 'variabel',
        rows,
        heatmapVariables,
        heatmapRows,
        series: [{ key: 'r', label: 'Pearson r', color: '#0057B8' }],
        tableHeaders: [
          { key: 'variabel', label: 'Variabel' },
          ...EDA_VARIABLES.map((v) => ({ key: v.label, label: v.label })),
        ],
      };
    },
  },
  {
    id: 'dm-scatter',
    nama: 'Scatter Plot Dua Variabel',
    kategori: 'Data Mining',
    ikon: ScatterIcon,
    deskripsi: 'Hubungan bivariat dua variabel RASON (pilih sumbu X dan sumbu Y).',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true, variabelGanda: true },
    penyediaData: (ctx) => {
      const data = getPreprocessedRason(ctx);
      if (data.length === 0) {
        return { kind: 'scatter', rows: [], xKey: 'x', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const xKey = ctx.filters.scatterX || 'bk';
      const yKey = ctx.filters.scatterY || 'rh';
      const xMeta = EDA_VARIABLES.find((v) => v.key === xKey) ?? EDA_VARIABLES[1];
      const yMeta = EDA_VARIABLES.find((v) => v.key === yKey) ?? EDA_VARIABLES[2];
      const points = data.map((r) => ({
        tanggal: r.tanggal,
        jam_utc: `${r.jam_utc} UTC`,
        x: extractNumericValue(r, xKey),
        y: extractNumericValue(r, yKey),
      }));
      const corr = pearsonCorrelation(
        points.map((p) => p.x),
        points.map((p) => p.y)
      );
      return {
        kind: 'scatter',
        xKey: 'x',
        xUnit: xMeta.label,
        yUnit: yMeta.label,
        rows: points,
        scatterGroups: [{ name: `${xMeta.label} vs ${yMeta.label}`, color: '#1677C8', points }],
        series: [{ key: 'obs', label: `Observasi RASON (r = ${corr})`, color: '#1677C8' }],
        tableHeaders: [
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'jam_utc', label: 'Jam UTC' },
          { key: 'x', label: `${xMeta.label} (${xMeta.satuan})` },
          { key: 'y', label: `${yMeta.label} (${yMeta.satuan})` },
        ],
      };
    },
  },
  {
    id: 'dm-elbow',
    nama: 'Elbow Method',
    kategori: 'Data Mining',
    ikon: TrendingUp,
    deskripsi: 'Evaluasi nilai Inertia (WCSS) dan Silhouette Score untuk menentukan jumlah cluster K optimal.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true, jumlahCluster: true },
    penyediaData: (ctx) => {
      if (!ctx.mining.clustering) {
        return { kind: 'line', rows: [], xKey: 'kLabel', series: [], tableHeaders: [], emptyReason: 'no-clustering' };
      }
      const filtered = getPreprocessedRason(ctx);
      if (filtered.length < 2) {
        return { kind: 'line', rows: [], xKey: 'kLabel', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const res = miningService.previewKMeans(filtered, {
        k: ctx.filters.kCluster,
        fitur: ctx.mining.clustering.fitur_digunakan,
        metode_skala: ctx.mining.clustering.metode_skala,
      });
      const rows = res.elbow_points.map((pt) => ({
        kLabel: `K=${pt.k}`,
        wcss: pt.wcss,
        silhouette: pt.silhouette,
      }));
      return {
        kind: 'line',
        xKey: 'kLabel',
        rows,
        series: [
          { key: 'wcss', label: 'Inertia (WCSS)', color: '#0057B8' },
          { key: 'silhouette', label: 'Silhouette Score', color: '#16A34A' },
        ],
        tableHeaders: [
          { key: 'kLabel', label: 'Jumlah Cluster' },
          { key: 'wcss', label: 'Inertia (WCSS)' },
          { key: 'silhouette', label: 'Silhouette Score' },
        ],
        note: 'K-Means digunakan untuk pengelompokan data pengamatan RASON, bukan prediksi cuaca.',
      };
    },
  },
  {
    id: 'dm-cluster-dist',
    nama: 'Distribusi Cluster',
    kategori: 'Data Mining',
    ikon: Layers,
    deskripsi: 'Jumlah dan proporsi anggota pengamatan RASON pada masing-masing cluster.',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true, jumlahCluster: true },
    penyediaData: (ctx) => {
      if (!ctx.mining.clustering) {
        return { kind: 'bar', rows: [], xKey: 'nama_cluster', series: [], tableHeaders: [], emptyReason: 'no-clustering' };
      }
      const filtered = getPreprocessedRason(ctx);
      if (filtered.length < ctx.filters.kCluster) {
        return { kind: 'bar', rows: [], xKey: 'nama_cluster', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const res = miningService.previewKMeans(filtered, {
        k: ctx.filters.kCluster,
        fitur: ctx.mining.clustering.fitur_digunakan,
        metode_skala: ctx.mining.clustering.metode_skala,
      });
      const rows = res.profil_cluster.map((c) => ({
        nama_cluster: c.nama_cluster,
        jumlah: c.jumlah_anggota,
        persentase: `${c.persentase}%`,
        color: c.warna,
        ringkasan: c.ringkasan,
      }));
      return {
        kind: 'bar',
        xKey: 'nama_cluster',
        rows,
        series: [{ key: 'jumlah', label: 'Jumlah Observasi', color: '#0057B8' }],
        tableHeaders: [
          { key: 'nama_cluster', label: 'Cluster' },
          { key: 'jumlah', label: 'Jumlah Observasi' },
          { key: 'persentase', label: 'Persentase' },
          { key: 'ringkasan', label: 'Karakteristik' },
        ],
        note: `Silhouette Score = ${res.silhouette_score}. K-Means digunakan untuk pengelompokan data pengamatan RASON, bukan prediksi cuaca.`,
      };
    },
  },
  {
    id: 'dm-cluster-pca',
    nama: 'Scatter Plot Cluster (PCA)',
    kategori: 'Data Mining',
    ikon: Sparkles,
    deskripsi: 'Sebaran anggota cluster hasil K-Means pada proyeksi dua dimensi PCA (PC1 vs PC2).',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true, jumlahCluster: true },
    penyediaData: (ctx) => {
      if (!ctx.mining.clustering) {
        return { kind: 'scatter', rows: [], xKey: 'x', series: [], tableHeaders: [], emptyReason: 'no-clustering' };
      }
      const filtered = getPreprocessedRason(ctx);
      if (filtered.length < ctx.filters.kCluster) {
        return { kind: 'scatter', rows: [], xKey: 'x', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const res = miningService.previewKMeans(filtered, {
        k: ctx.filters.kCluster,
        fitur: ctx.mining.clustering.fitur_digunakan,
        metode_skala: ctx.mining.clustering.metode_skala,
      });
      const scatterGroups = res.profil_cluster.map((c) => ({
        name: c.nama_cluster,
        color: c.warna,
        points: res.anggota
          .filter((a) => a.cluster_id === c.cluster_id)
          .map((a) => ({
            id: a.rason_id,
            tanggal: a.tanggal,
            jam_utc: `${a.jam_utc} UTC`,
            cluster: c.nama_cluster,
            x: a.pc1,
            y: a.pc2,
          })),
      }));
      const rows = res.anggota.map((a) => ({
        id: a.rason_id,
        tanggal: a.tanggal,
        jam_utc: `${a.jam_utc} UTC`,
        cluster: `Cluster ${a.cluster_id + 1}`,
        x: a.pc1,
        y: a.pc2,
      }));
      return {
        kind: 'scatter',
        xKey: 'x',
        xUnit: 'PC1',
        yUnit: 'PC2',
        rows,
        scatterGroups,
        series: res.profil_cluster.map((c) => ({
          key: c.nama_cluster,
          label: `${c.nama_cluster} (${c.jumlah_anggota})`,
          color: c.warna,
        })),
        tableHeaders: [
          { key: 'id', label: 'ID' },
          { key: 'tanggal', label: 'Tanggal (UTC)' },
          { key: 'jam_utc', label: 'Jam UTC' },
          { key: 'cluster', label: 'Cluster' },
          { key: 'x', label: 'PC1' },
          { key: 'y', label: 'PC2' },
        ],
        note: 'K-Means digunakan untuk pengelompokan data pengamatan RASON, bukan prediksi cuaca.',
      };
    },
  },
  {
    id: 'dm-cluster-profile',
    nama: 'Cluster Profile',
    kategori: 'Data Mining',
    ikon: Activity,
    deskripsi: 'Profil perbandingan centroid tiap cluster pada parameter utama (skala indeks 0–100 untuk perbandingan visual, nilai asli tersedia di tabel).',
    filterDibutuhkan: { periode: true, jamUtc: true, status: true, jumlahCluster: true },
    penyediaData: (ctx) => {
      if (!ctx.mining.clustering) {
        return { kind: 'bar', rows: [], xKey: 'parameter', series: [], tableHeaders: [], emptyReason: 'no-clustering' };
      }
      const filtered = getPreprocessedRason(ctx);
      if (filtered.length < ctx.filters.kCluster) {
        return { kind: 'bar', rows: [], xKey: 'parameter', series: [], tableHeaders: [], emptyReason: 'no-data' };
      }
      const res = miningService.previewKMeans(filtered, {
        k: ctx.filters.kCluster,
        fitur: ctx.mining.clustering.fitur_digunakan,
        metode_skala: ctx.mining.clustering.metode_skala,
      });

      const paramKeys = ['pressure', 'bk', 'rh', 'kecepatan_angin'].filter((k) =>
        res.fitur_digunakan.includes(k)
      );
      const keysToShow =
        paramKeys.length >= 2 ? paramKeys : res.fitur_digunakan.slice(0, 4);

      const labelMap: Record<string, string> = {
        pressure: 'Pressure (hPa)',
        bk: 'Temperature (°C)',
        rh: 'RH (%)',
        kecepatan_angin: 'Wind Speed (kt)',
        sin_arah: 'sin(Arah)',
        cos_arah: 'cos(Arah)',
      };

      const rows = keysToShow.map((fk) => {
        const vals = res.profil_cluster.map((c) => c.centroid[fk] ?? 0);
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const span = max - min || 1;
        const entry: Record<string, string | number> = {
          parameter: labelMap[fk] ?? fk,
        };
        res.profil_cluster.forEach((c) => {
          const raw = c.centroid[fk] ?? 0;
          const idxScore =
            span === 0 ? 50 : Number((((raw - min) / span) * 80 + 20).toFixed(1));
          entry[`c_${c.cluster_id}`] = idxScore;
          entry[`raw_${c.cluster_id}`] = raw;
        });
        return entry;
      });

      return {
        kind: 'bar',
        xKey: 'parameter',
        yDomain: [0, 105],
        yUnit: 'Indeks Relatif (20–100)',
        rows,
        series: res.profil_cluster.map((c) => ({
          key: `c_${c.cluster_id}`,
          label: c.nama_cluster,
          color: c.warna,
        })),
        tableHeaders: [
          { key: 'parameter', label: 'Parameter' },
          ...res.profil_cluster.map((c) => ({
            key: `raw_${c.cluster_id}`,
            label: `${c.nama_cluster} (Centroid Asli)`,
          })),
        ],
        note: 'Nilai pada grafik dinormalisasi ke indeks 20–100 agar parameter berbeda satuan dapat dibandingkan. Nilai centroid asli tersaji di tabel data.',
      };
    },
  },
];
