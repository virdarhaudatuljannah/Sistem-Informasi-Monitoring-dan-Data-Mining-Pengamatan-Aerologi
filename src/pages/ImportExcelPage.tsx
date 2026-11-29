import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Upload,
  XCircle,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { SelectNative } from '@/src/components/ui/input';
import { StatusBadge } from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import {
  isValidNoTr,
  isValidOpsValue,
  isValidTimeDot,
  validatePibalRow,
  validateRasonRow,
} from '@/src/lib/aerologiValidation';
import {
  downloadPibalTemplateExcel,
  downloadRasonTemplateExcel,
} from '@/src/lib/excelExport';
import { BULAN_ID, cn, formatUtcDateNumeric } from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { pibalService } from '@/src/services/pibalService';
import { rasonService } from '@/src/services/rasonService';
import { settingsService } from '@/src/services/settingsService';
import { PibalObservation, RasonObservation } from '@/src/types/aerologi';

const IMPORT_STEPS = [
  'Upload',
  'Pilih Sheet',
  'Validasi',
  'Mapping Kolom',
  'Preview',
  'Import',
  'Selesai',
];

type SheetKind = 'RASON' | 'PIBAL' | 'REKAP' | 'REFERENSI' | 'IGNORED';

interface SheetInfo {
  name: string;
  kind: SheetKind;
  note: string;
  gridRows: unknown[][];
}

interface ParsedSheetTable {
  columns: string[];
  records: Array<Record<string, unknown>>;
  detectedMonth: number | null;
  detectedYear: number | null;
  layoutKind: 'EXCEL_2ROW' | 'FLAT';
}

const RASON_TARGET_FIELDS: Array<{ key: string; label: string; required?: boolean }> = [
  { key: 'tanggal', label: 'TGL (Tanggal UTC)', required: true },
  { key: 'jam_utc', label: 'JAM (00 / 12 UTC)', required: true },
  { key: 'tab_pab', label: 'WAKTU: TAB/PAB (jj.mm.dd)' },
  { key: 'tcd_pcd', label: 'WAKTU: TCD/PCD (jj.mm.dd)' },
  { key: 'b_putih', label: 'FASILITAS: B. PUTIH' },
  { key: 'trf', label: 'FASILITAS: TRF' },
  { key: 'parasut', label: 'FASILITAS: PARASUT' },
  { key: 'ket_harian', label: 'KET (Harian)' },
  { key: 'pressure', label: 'TEKANAN (hPa)' },
  { key: 'bk', label: 'SUHU: BK (°C)' },
  { key: 'bb', label: 'SUHU: BB (°C)' },
  { key: 'rh', label: 'RH (%)' },
  { key: 'arah_angin', label: 'ANGIN: ARAH (°)' },
  { key: 'kecepatan_angin', label: 'ANGIN: KEC (kt)' },
  { key: 'awan_l', label: 'AWAN: L' },
  { key: 'awan_m', label: 'AWAN: M' },
  { key: 'awan_h', label: 'AWAN: H' },
  { key: 'present_weather', label: 'PRESENT WEATHER' },
  { key: 'frek', label: 'BALON: FREK' },
  { key: 'delta_t', label: 'BALON: ΔT' },
  { key: 'delta_rh', label: 'BALON: ΔRH' },
  { key: 'delta_h', label: 'BALON: ΔH' },
  { key: 'ops', label: 'BALON: OPS s/d' },
  { key: 'press_akhir', label: 'BALON: Press (hpa)' },
  { key: 'keterangan', label: 'BALON: KET (Kode)' },
  { key: 'no_tr', label: 'BALON: NO TR (7 digit)' },
  { key: 'foto_name', label: 'BALON: FOTO NO TR (nama)' },
  { key: 'petugas', label: 'BALON: PETUGAS' },
];

const PIBAL_TARGET_FIELDS: Array<{ key: string; label: string; required?: boolean }> = [
  { key: 'tanggal', label: 'TGL (Tanggal UTC)', required: true },
  { key: 'jam_utc', label: 'JAM (06 / 18 UTC)', required: true },
  { key: 'b_merah', label: 'FASILITAS: B.MERAH' },
  { key: 'lampion', label: 'FASILITAS: LAMPION' },
  { key: 'ops', label: 'OPS s/d' },
  { key: 'ket_kode', label: 'KET (LIC/RA/BB/MLC/LL)' },
  { key: 'bmkg_soft', label: 'BMKG Soft (jj.mm.dd)' },
  { key: 'petugas', label: 'PETUGAS' },
  { key: 'keterangan', label: 'KET (catatan)' },
];

function classifySheet(name: string): { kind: SheetKind; note: string } {
  const n = name.trim().toUpperCase();
  if (n === 'PERALATAN') {
    return {
      kind: 'IGNORED',
      note: 'Sheet PERALATAN diabaikan (di luar ruang lingkup sistem).',
    };
  }
  if (n.includes('GRAFIK KETINGGIAN')) {
    return {
      kind: 'REFERENSI',
      note: 'Sheet referensi rekap ketinggian — dihitung otomatis oleh sistem.',
    };
  }
  if (n.includes('LAPORAN') && n.includes('PIBAL') && n.includes('RASON')) {
    return {
      kind: 'REKAP',
      note: 'Sheet rekapitulasi bulanan — data mentah diimpor dari sheet RASON/PIBAL.',
    };
  }
  if (n.includes('PIBAL')) {
    return { kind: 'PIBAL', note: 'Sheet pengamatan PIBAL siap diimpor.' };
  }
  return { kind: 'RASON', note: 'Sheet pengamatan RASON siap diimpor.' };
}

function detectMonthYearFromGrid(
  grid: unknown[][]
): { month: number | null; year: number | null } {
  for (let r = 0; r < Math.min(5, grid.length); r++) {
    const row = grid[r] ?? [];
    for (const cell of row) {
      const text = String(cell ?? '').toUpperCase();
      const m = text.match(/BULAN\s*[:\-]?\s*([A-Z]+)\s+(\d{4})/);
      if (m) {
        const monthIdx = BULAN_ID.findIndex(
          (b) => b.toUpperCase() === m[1].trim()
        );
        if (monthIdx >= 0) {
          return { month: monthIdx + 1, year: Number(m[2]) };
        }
      }
    }
  }
  return { month: null, year: null };
}

function normalizeExcelDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{2,4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    let yy = dmy[3];
    if (yy.length === 2) yy = `20${yy}`;
    return `${yy}-${mm}-${dd}`;
  }
  return '';
}

function normalizeJamRaw(raw: unknown, expectedKind: 'RASON' | 'PIBAL'): string {
  const s = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s*UTC$/i, '')
    .replace(/Z$/i, '');
  if (expectedKind === 'RASON') {
    if (s === '0' || s === '00' || s === '00.00' || s === '00:00') return '00';
    if (s === '12' || s === '12.00' || s === '12:00') return '12';
  } else {
    if (s === '6' || s === '06' || s === '06.00' || s === '06:00') return '06';
    if (s === '18' || s === '18.00' || s === '18:00') return '18';
  }
  return s;
}

function parseOptionalNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().replace(',', '.');
  if (!s || s === '-' || s === '/') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseSheetToRecords(
  grid: unknown[][],
  kind: 'RASON' | 'PIBAL'
): ParsedSheetTable {
  const { month, year } = detectMonthYearFromGrid(grid);

  // Deteksi format Excel 2-row merged header
  const r3 = (grid[3] ?? []).map((v) => String(v ?? '').trim().toUpperCase());
  const r2 = (grid[2] ?? []).map((v) => String(v ?? '').trim().toUpperCase());

  if (kind === 'RASON' && r3[0] === 'TGL' && (r3[1] === 'JAM' || r3.includes('WAKTU'))) {
    const r4 = (grid[4] ?? []).map((v) => String(v ?? '').trim());
    const colKeys = [
      'Col A (TGL)',
      'Col B (JAM)',
      'Col C (TAB/PAB)',
      'Col D (TCD/PCD)',
      'Col E (B. PUTIH)',
      'Col F (TRF)',
      'Col G (PARASUT)',
      'Col H (KET Harian)',
      'Col I (TEKANAN)',
      'Col J (BK)',
      'Col K (BB)',
      'Col L (RH)',
      'Col M (ARAH)',
      'Col N (KEC)',
      'Col O (AWAN L)',
      'Col P (AWAN M)',
      'Col Q (AWAN H)',
      'Col R (PRESENT WEATHER)',
      'Col S (Spacer)',
      'Col T (TGL Balon)',
      'Col U (JAM Balon)',
      'Col V (FREK)',
      'Col W (ΔT)',
      'Col X (ΔRH)',
      'Col Y (ΔH)',
      'Col Z (OPS s/d)',
      'Col AA (Press)',
      'Col AB (KET Balon)',
      'Col AC (NO TR)',
      'Col AD (FOTO NO TR)',
      'Col AE (PETUGAS)',
    ];
    // Pastikan panjang kolom terisi bila Excel punya label tambahan
    const maxCols = Math.max(colKeys.length, r4.length, r3.length);
    for (let c = colKeys.length; c < maxCols; c++) {
      colKeys.push(`Col ${c + 1}`);
    }

    const records: Array<Record<string, unknown>> = [];
    let lastDateStr = '';
    for (let idx = 5; idx < grid.length; idx++) {
      const row = grid[idx] ?? [];
      const firstCell = String(row[0] ?? '').trim().toUpperCase();
      if (
        firstCell.includes('PEMAKAIAN ALAT') ||
        firstCell.includes('MENYETUJUI') ||
        firstCell.includes('JUMLAH')
      ) {
        break;
      }
      const hasAnyData = row.slice(0, 31).some((v) => String(v ?? '').trim() !== '');
      if (!hasAnyData) continue;

      const tglCell = row[0] || row[19];
      const normTgl = normalizeExcelDate(tglCell);
      if (normTgl) lastDateStr = normTgl;

      const jamRaw = row[1] ?? row[20];
      if (!tglCell && String(jamRaw ?? '').trim() === '') continue;

      const rec: Record<string, unknown> = {};
      colKeys.forEach((ck, cIdx) => {
        rec[ck] = row[cIdx] ?? '';
      });
      if (!normTgl && lastDateStr && String(jamRaw ?? '').trim() !== '') {
        rec['Col A (TGL)'] = lastDateStr;
      }
      records.push(rec);
    }
    return {
      columns: colKeys.filter((c) => !c.includes('(Spacer)')),
      records,
      detectedMonth: month,
      detectedYear: year,
      layoutKind: 'EXCEL_2ROW',
    };
  }

  if (kind === 'PIBAL' && r2[0] === 'TGL' && (r2[1] === 'JAM' || r2.some((c) => c.includes('FASILITAS')))) {
    const colKeys = [
      'Col A (TGL)',
      'Col B (JAM)',
      'Col C (B.MERAH)',
      'Col D (LAMPION)',
      'Col E (OPS s/d)',
      'Col F (KET)',
      'Col G (BMKG Soft)',
      'Col H (PETUGAS)',
      'Col I (KET catatan)',
      'Col J (No. Urut)',
    ];
    const records: Array<Record<string, unknown>> = [];
    let lastDateStr = '';
    for (let idx = 4; idx < grid.length; idx++) {
      const row = grid[idx] ?? [];
      const firstCell = String(row[0] ?? '').trim().toUpperCase();
      if (
        firstCell.replace(/\s+/g, '').includes('JUMLAH') ||
        firstCell.includes('MENYETUJUI')
      ) {
        break;
      }
      const hasAnyData = row.slice(0, 10).some((v) => String(v ?? '').trim() !== '');
      if (!hasAnyData) continue;

      const normTgl = normalizeExcelDate(row[0]);
      if (normTgl) lastDateStr = normTgl;

      const jamRaw = row[1];
      if (!row[0] && String(jamRaw ?? '').trim() === '') continue;

      const rec: Record<string, unknown> = {};
      colKeys.forEach((ck, cIdx) => {
        rec[ck] = row[cIdx] ?? '';
      });
      if (!normTgl && lastDateStr && String(jamRaw ?? '').trim() !== '') {
        rec['Col A (TGL)'] = lastDateStr;
      }
      records.push(rec);
    }
    return {
      columns: colKeys,
      records,
      detectedMonth: month,
      detectedYear: year,
      layoutKind: 'EXCEL_2ROW',
    };
  }

  // Fallback untuk sheet datar (header di baris 0)
  const headers = (grid[0] ?? []).map((h, i) => String(h ?? '').trim() || `Kolom_${i + 1}`);
  const records: Array<Record<string, unknown>> = [];
  for (let r = 1; r < grid.length; r++) {
    const row = grid[r] ?? [];
    if (!row.some((v) => String(v ?? '').trim() !== '')) continue;
    const rec: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      rec[h] = row[i] ?? '';
    });
    records.push(rec);
  }
  return {
    columns: headers,
    records,
    detectedMonth: month,
    detectedYear: year,
    layoutKind: 'FLAT',
  };
}

function autoMapColumns(
  columns: string[],
  kind: 'RASON' | 'PIBAL'
): Record<string, string> {
  const map: Record<string, string> = {};
  const targets = kind === 'RASON' ? RASON_TARGET_FIELDS : PIBAL_TARGET_FIELDS;
  const findCol = (patterns: string[]) =>
    columns.find((c) => {
      const low = c.toLowerCase();
      return patterns.some((p) => low.includes(p));
    }) ?? '';

  const hints: Record<string, string[]> = {
    tanggal: ['(tgl)', 'tanggal', 'tgl'],
    jam_utc: ['(jam)', 'jam utc', 'jam'],
    tab_pab: ['tab/pab', 'tab_pab'],
    tcd_pcd: ['tcd/pcd', 'tcd_pcd'],
    b_putih: ['b. putih', 'b_putih'],
    trf: ['(trf)', 'trf'],
    parasut: ['parasut'],
    ket_harian: ['ket harian', 'ket_harian'],
    pressure: ['(tekanan)', 'tekanan', 'pressure'],
    bk: ['(bk)', 'bk'],
    bb: ['(bb)', 'bb'],
    rh: ['(rh)', 'rh'],
    arah_angin: ['(arah)', 'arah'],
    kecepatan_angin: ['(kec)', 'kec'],
    awan_l: ['awan l', 'awan_l'],
    awan_m: ['awan m', 'awan_m'],
    awan_h: ['awan h', 'awan_h'],
    present_weather: ['present weather', 'present_weather', 'pw'],
    frek: ['frek'],
    delta_t: ['Δt', 'delta_t'],
    delta_rh: ['Δrh', 'delta_rh'],
    delta_h: ['Δh', 'delta_h'],
    ops: ['ops s/d', 'ops'],
    press_akhir: ['(press)', 'press_akhir', 'press (hpa)'],
    keterangan:
      kind === 'RASON'
        ? ['ket balon', 'keterangan']
        : ['ket catatan', 'catatan', 'keterangan'],
    no_tr: ['no tr', 'no_tr'],
    foto_name: ['foto no tr', 'foto'],
    petugas: ['petugas'],
    b_merah: ['b.merah', 'b_merah'],
    lampion: ['lampion'],
    ket_kode: ['(ket)', 'ket_kode'],
    bmkg_soft: ['bmkg soft', 'bmkg_soft'],
  };

  for (const t of targets) {
    map[t.key] = findCol(hints[t.key] ?? [t.key]);
  }
  return map;
}

interface PreviewEvaluatedRow {
  rowIndex: number;
  status: 'Valid' | 'Warning' | 'Error';
  messages: string[];
  rasonPayload?: Omit<RasonObservation, 'id'>;
  pibalPayload?: Omit<PibalObservation, 'id'>;
}

export function ImportExcelPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState<SheetInfo[]>([]);
  const [selectedSheetName, setSelectedSheetName] = useState('');
  const [importTarget, setImportTarget] = useState<'RASON' | 'PIBAL'>('RASON');
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [existingRason, setExistingRason] = useState<RasonObservation[]>([]);
  const [existingPibal, setExistingPibal] = useState<PibalObservation[]>([]);
  const [importing, setImporting] = useState(false);
  const [importedCount, setImportedCount] = useState(0);

  const selectedSheet = useMemo(
    () => sheets.find((s) => s.name === selectedSheetName) ?? null,
    [sheets, selectedSheetName]
  );

  const parsedTable = useMemo(() => {
    if (!selectedSheet) return null;
    return parseSheetToRecords(selectedSheet.gridRows, importTarget);
  }, [selectedSheet, importTarget]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      toast.error('Data gagal diproses. Gunakan file Excel (.xlsx atau .xls).');
      return;
    }

    try {
      const [buf, curR, curP] = await Promise.all([
        file.arrayBuffer(),
        rasonService.list(),
        pibalService.list(),
      ]);
      setExistingRason(curR);
      setExistingPibal(curP);

      const wb = XLSX.read(buf, { type: 'array', cellDates: false });
      const parsedSheets: SheetInfo[] = wb.SheetNames.map((name) => {
        const ws = wb.Sheets[name];
        const gridRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          raw: true,
          defval: '',
        });
        const info = classifySheet(name);
        return {
          name,
          kind: info.kind,
          note: info.note,
          gridRows,
        };
      });

      setFileName(file.name);
      setSheets(parsedSheets);

      const firstImportable =
        parsedSheets.find((s) => s.kind === 'RASON' || s.kind === 'PIBAL') ??
        parsedSheets[0];

      if (firstImportable) {
        setSelectedSheetName(firstImportable.name);
        const target: 'RASON' | 'PIBAL' =
          firstImportable.kind === 'PIBAL' ? 'PIBAL' : 'RASON';
        setImportTarget(target);
        const parsed = parseSheetToRecords(firstImportable.gridRows, target);
        setColumnMapping(autoMapColumns(parsed.columns, target));
      }

      setStep(2);
      toast.success(`File "${file.name}" berhasil dibaca (${parsedSheets.length} sheet).`);
    } catch {
      toast.error('Data gagal diproses. File Excel tidak terbaca.');
    }
  };

  const handleSelectSheet = (s: SheetInfo) => {
    if (s.kind === 'IGNORED') {
      toast.error('Sheet PERALATAN diabaikan karena di luar ruang lingkup aplikasi.');
      return;
    }
    setSelectedSheetName(s.name);
    const target: 'RASON' | 'PIBAL' = s.kind === 'PIBAL' ? 'PIBAL' : 'RASON';
    setImportTarget(target);
    const parsed = parseSheetToRecords(s.gridRows, target);
    setColumnMapping(autoMapColumns(parsed.columns, target));
  };

  // Evaluasi validasi lengkap (D4 + A4)
  const evaluatedRows = useMemo<PreviewEvaluatedRow[]>(() => {
    if (!parsedTable || parsedTable.records.length === 0) return [];

    const seenSlots = new Set<string>();
    const seenNoTr = new Set<string>();
    const dbNoTr = new Set(existingRason.map((r) => r.no_tr.trim()).filter(Boolean));
    const dbRasonSlots = new Set(
      existingRason.map((r) => `${r.tanggal}_${r.jam_utc}`)
    );
    const dbPibalSlots = new Set(
      existingPibal.map((p) => `${p.tanggal}_${p.jam_utc}`)
    );

    return parsedTable.records.map((raw, idx) => {
      const getVal = (fieldKey: string) => {
        const col = columnMapping[fieldKey];
        return col ? raw[col] : '';
      };

      const errors: string[] = [];
      const warnings: string[] = [];

      const tanggal = normalizeExcelDate(getVal('tanggal'));
      if (!tanggal) {
        errors.push('TGL kosong / format tanggal tidak valid');
      } else if (
        parsedTable.detectedMonth &&
        parsedTable.detectedYear &&
        !tanggal.startsWith(
          `${parsedTable.detectedYear}-${String(parsedTable.detectedMonth).padStart(2, '0')}`
        )
      ) {
        warnings.push(
          `Tanggal ${formatUtcDateNumeric(tanggal)} tidak sesuai header BULAN`
        );
      }

      const normJam = normalizeJamRaw(getVal('jam_utc'), importTarget);
      if (importTarget === 'RASON') {
        if (normJam !== '00' && normJam !== '12') {
          errors.push(`JAM RASON harus 00 atau 12 (ditemukan "${normJam || '-'}")`);
        }
      } else {
        if (normJam !== '06' && normJam !== '18') {
          errors.push(`JAM PIBAL harus 06 atau 18 (ditemukan "${normJam || '-'}")`);
        }
      }

      const slotKey = `${tanggal}_${normJam}`;
      if (tanggal && normJam) {
        if (seenSlots.has(slotKey)) {
          warnings.push(`Duplikat baris TGL+JAM (${tanggal} ${normJam} UTC) di file`);
        }
        seenSlots.add(slotKey);
        if (
          (importTarget === 'RASON' && dbRasonSlots.has(slotKey)) ||
          (importTarget === 'PIBAL' && dbPibalSlots.has(slotKey))
        ) {
          warnings.push(`Slot ${tanggal} ${normJam} UTC sudah ada di database`);
        }
      }

      if (importTarget === 'RASON') {
        const tab_pab = String(getVal('tab_pab') ?? '').trim();
        const tcd_pcd = String(getVal('tcd_pcd') ?? '').trim();
        const b_putih = Math.max(0, Math.round(parseOptionalNumber(getVal('b_putih')) ?? 0));
        const trf = Math.max(0, Math.round(parseOptionalNumber(getVal('trf')) ?? 0));
        const parasut = Math.max(0, Math.round(parseOptionalNumber(getVal('parasut')) ?? 0));
        const ket_harian = String(getVal('ket_harian') ?? '').trim();
        const pressure = parseOptionalNumber(getVal('pressure'));
        const bk = parseOptionalNumber(getVal('bk'));
        const bb = parseOptionalNumber(getVal('bb'));
        const rhVal = parseOptionalNumber(getVal('rh'));
        const rh = rhVal !== null ? Math.round(rhVal) : null;
        const arahVal = parseOptionalNumber(getVal('arah_angin'));
        const arah_angin = arahVal !== null ? Math.round(arahVal) : null;
        const kecepatan_angin = parseOptionalNumber(getVal('kecepatan_angin'));
        const awan_l = String(getVal('awan_l') ?? '').trim();
        const awan_m = String(getVal('awan_m') ?? '').trim();
        const awan_h = String(getVal('awan_h') ?? '').trim();
        const present_weather = String(getVal('present_weather') ?? '').trim();
        const frek = parseOptionalNumber(getVal('frek'));
        const delta_t = parseOptionalNumber(getVal('delta_t'));
        const delta_rh = parseOptionalNumber(getVal('delta_rh'));
        const delta_h = parseOptionalNumber(getVal('delta_h'));
        const opsRaw = String(getVal('ops') ?? '').trim();
        const ops = opsRaw.toUpperCase() === 'NIL' ? 'NIL' : opsRaw;
        const press_akhir = parseOptionalNumber(getVal('press_akhir'));
        const keterangan = String(getVal('keterangan') ?? '').trim();
        const no_tr = String(getVal('no_tr') ?? '').trim();
        const petugas = String(getVal('petugas') ?? '').trim();

        if (no_tr) {
          if (!isValidNoTr(no_tr)) {
            errors.push('NO TR harus tepat 7 digit angka');
          } else if (seenNoTr.has(no_tr) || dbNoTr.has(no_tr)) {
            errors.push('NO TRANSMITER SUDAH ADA, CEK LAGI.');
          }
          seenNoTr.add(no_tr);
        }

        const candidate: Omit<RasonObservation, 'id'> = {
          tanggal,
          jam_utc: normJam === '12' ? '12' : '00',
          tab_pab,
          tcd_pcd,
          b_putih,
          trf,
          parasut,
          ket_harian,
          pressure,
          bk,
          bb,
          rh,
          arah_angin,
          kecepatan_angin,
          awan_l,
          awan_m,
          awan_h,
          present_weather,
          frek,
          delta_t,
          delta_rh,
          delta_h,
          ops,
          press_akhir: ops === 'NIL' ? null : press_akhir,
          keterangan,
          no_tr,
          foto_no_tr: null,
          petugas,
          status: 'Completed',
          status_data: 'Lengkap',
        };

        const val = validateRasonRow(candidate, existingRason);
        candidate.status = val.status;
        candidate.status_data = val.status_data;

        val.errorMessages.forEach((m) => {
          if (!errors.includes(m)) errors.push(m);
        });
        val.warningMessages.forEach((m) => {
          if (!warnings.includes(m)) warnings.push(m);
        });
        if (val.hasMissingRequired) {
          warnings.push('Beberapa kolom wajib kosong (ditandai Pending)');
        }
        if (kecepatan_angin !== null && kecepatan_angin > 25) {
          warnings.push(`Outlier KEC angin (${kecepatan_angin} kt)`);
        }

        const status: 'Valid' | 'Warning' | 'Error' =
          errors.length > 0 ? 'Error' : warnings.length > 0 ? 'Warning' : 'Valid';

        return {
          rowIndex: idx + 1,
          status,
          messages: [...errors, ...warnings],
          rasonPayload: candidate,
        };
      } else {
        const b_merah = Math.max(0, Math.round(parseOptionalNumber(getVal('b_merah')) ?? 0));
        const lampion = Math.max(0, Math.round(parseOptionalNumber(getVal('lampion')) ?? 0));
        const opsRaw = String(getVal('ops') ?? '').trim();
        const ops = opsRaw.toUpperCase() === 'NIL' ? 'NIL' : opsRaw;
        const ket_kode = String(getVal('ket_kode') ?? '').trim();
        const bmkg_soft = String(getVal('bmkg_soft') ?? '').trim();
        const petugas = String(getVal('petugas') ?? '').trim();
        const keterangan = String(getVal('keterangan') ?? '').trim();

        if (ops && !isValidOpsValue(ops)) {
          errors.push('OPS s/d harus angka bulat atau NIL');
        }
        if (bmkg_soft && !isValidTimeDot(bmkg_soft)) {
          errors.push('BMKG Soft harus format jj.mm.dd');
        }

        const candidate: Omit<PibalObservation, 'id'> = {
          tanggal,
          jam_utc: normJam === '18' ? '18' : '06',
          b_merah,
          lampion,
          ops,
          ket_kode,
          bmkg_soft,
          petugas,
          keterangan,
          dokumen_lampiran: null,
          status: 'Completed',
          status_data: 'Lengkap',
        };
        const val = validatePibalRow(candidate);
        candidate.status = val.status;
        candidate.status_data = val.status_data;

        val.errorMessages.forEach((m) => {
          if (!errors.includes(m)) errors.push(m);
        });
        if (val.hasMissingRequired) {
          warnings.push('Beberapa kolom wajib kosong (ditandai Pending)');
        }

        const status: 'Valid' | 'Warning' | 'Error' =
          errors.length > 0 ? 'Error' : warnings.length > 0 ? 'Warning' : 'Valid';

        return {
          rowIndex: idx + 1,
          status,
          messages: [...errors, ...warnings],
          pibalPayload: candidate,
        };
      }
    });
  }, [parsedTable, columnMapping, importTarget, existingRason, existingPibal]);

  const summary = useMemo(() => {
    const total = evaluatedRows.length;
    const valid = evaluatedRows.filter((r) => r.status === 'Valid').length;
    const warning = evaluatedRows.filter((r) => r.status === 'Warning').length;
    const error = evaluatedRows.filter((r) => r.status === 'Error').length;
    return { total, valid, warning, error };
  }, [evaluatedRows]);

  const handleDownloadTemplate = async (kind: 'RASON' | 'PIBAL') => {
    const settings = await settingsService.get();
    if (kind === 'RASON') {
      await downloadRasonTemplateExcel(settings);
      toast.success('Template Excel RASON berhasil diunduh.');
    } else {
      await downloadPibalTemplateExcel(settings);
      toast.success('Template Excel PIBAL berhasil diunduh.');
    }
  };

  const handleExecuteImport = async () => {
    const eligible = evaluatedRows.filter((r) => r.status !== 'Error');
    if (eligible.length === 0) {
      toast.error('Tidak ada baris valid yang dapat diimpor.');
      return;
    }

    setImporting(true);
    try {
      if (importTarget === 'RASON') {
        const items = eligible
          .map((e) => e.rasonPayload)
          .filter((x): x is Omit<RasonObservation, 'id'> => Boolean(x));
        await rasonService.bulkInsert(items);
        setImportedCount(items.length);
      } else {
        const items = eligible
          .map((e) => e.pibalPayload)
          .filter((x): x is Omit<PibalObservation, 'id'> => Boolean(x));
        await pibalService.bulkInsert(items);
        setImportedCount(items.length);
      }

      if (user) {
        await activityService.log({
          pengguna: user.nama,
          role: user.role,
          modul: 'Import Excel',
          aksi: `Import data ${importTarget}`,
          detail: `Mengimpor ${eligible.length} baris ${importTarget} dari file "${fileName}" (sheet "${selectedSheetName}").`,
          status: summary.warning > 0 ? 'Warning' : 'Success',
        });
      }

      toast.success(`Berhasil mengimpor ${eligible.length} data ${importTarget}.`);
      setStep(7);
    } catch {
      toast.error('Data gagal diproses saat import.');
    } finally {
      setImporting(false);
    }
  };

  const targetFields =
    importTarget === 'RASON' ? RASON_TARGET_FIELDS : PIBAL_TARGET_FIELDS;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#12304A]">
            Import Data Excel (SheetJS)
          </h1>
          <p className="text-sm text-[#64748B]">
            Impor workbook .xlsx / .xls format BMKG Minangkabau langsung di browser dengan deteksi header bertingkat dan validasi NO TR.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => handleDownloadTemplate('RASON')}>
            <Download className="h-4 w-4" />
            <span>Unduh Template Excel RASON</span>
          </Button>
          <Button variant="outline" onClick={() => handleDownloadTemplate('PIBAL')}>
            <Download className="h-4 w-4" />
            <span>Unduh Template Excel PIBAL</span>
          </Button>
        </div>
      </div>

      {/* Stepper 7 Langkah */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {IMPORT_STEPS.map((label, idx) => {
              const sNum = idx + 1;
              const active = step === sNum;
              const done = step > sNum;
              return (
                <div
                  key={label}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0',
                    active
                      ? 'border-[#0057B8] bg-[#0057B8] text-white'
                      : done
                        ? 'border-[#16A34A]/30 bg-[#16A34A]/10 text-[#15803D]'
                        : 'border-[#E2E8F0] bg-[#F5FAFF] text-[#64748B]'
                  )}
                >
                  <span className="font-mono">{sNum}.</span>
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* STEP 1: UPLOAD */}
      {step === 1 && (
        <Card>
          <CardContent className="p-8 text-center space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#0057B8]">
              <FileSpreadsheet className="h-8 w-8" />
            </div>
            <div className="space-y-1 max-w-xl mx-auto">
              <h2 className="text-lg font-extrabold text-[#12304A]">
                Unggah Workbook Excel (.xlsx / .xls)
              </h2>
              <p className="text-xs text-[#64748B]">
                Mendukung workbook asli unit Aerologi dengan sheet <strong>RASON</strong> dan <strong>PIBAL</strong> (header 2 baris &amp; sel TGL merged). Sheet <strong>Laporan Pibal&amp;Rason</strong> dan <strong>Grafik Ketinggian</strong> dikenali sebagai rekap/referensi; sheet <strong>PERALATAN</strong> diabaikan.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0057B8] px-5 py-3 text-sm font-bold text-white hover:bg-[#1677C8] transition-colors">
              <Upload className="h-4 w-4" />
              <span>Pilih File Excel (.xlsx / .xls)</span>
              <input
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={handleFileUpload}
              />
            </label>
          </CardContent>
        </Card>
      )}

      {/* STEP 2: PILIH SHEET */}
      {step === 2 && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-extrabold text-[#12304A]">
              Langkah 2 — Pilih Sheet ({fileName})
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sheets.map((s) => {
                const selected = s.name === selectedSheetName;
                const ignored = s.kind === 'IGNORED';
                const infoOnly = s.kind === 'REKAP' || s.kind === 'REFERENSI';
                return (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => handleSelectSheet(s)}
                    className={cn(
                      'rounded-2xl border p-4 text-left transition-all cursor-pointer',
                      selected
                        ? 'border-[#0057B8] bg-[#EAF4FF]/60 ring-2 ring-[#0057B8]/20'
                        : ignored
                          ? 'border-[#E2E8F0] bg-[#F1F5F9] opacity-65 cursor-not-allowed'
                          : 'border-[#E2E8F0] bg-white hover:bg-[#F5FAFF]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-sm text-[#12304A]">
                        {s.name}
                      </span>
                      <span
                        className={cn(
                          'rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase',
                          s.kind === 'RASON' || s.kind === 'PIBAL'
                            ? 'bg-[#0057B8]/10 text-[#0057B8]'
                            : infoOnly
                              ? 'bg-[#F59E0B]/15 text-[#B45309]'
                              : 'bg-[#CBD5E1] text-[#475569]'
                        )}
                      >
                        {s.kind}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-1">{s.note}</p>
                  </button>
                );
              })}
            </div>

            {selectedSheet && (selectedSheet.kind === 'REKAP' || selectedSheet.kind === 'REFERENSI') && (
              <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-3 text-xs text-[#92400E] flex items-center gap-2">
                <Info className="h-4 w-4 shrink-0" />
                <span>
                  Sheet ini adalah sheet rekap/referensi. Disarankan memilih sheet <strong>RASON</strong> atau <strong>PIBAL</strong> untuk mengimpor data pengamatan mentah.
                </span>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)}>
                Kembali
              </Button>
              <Button
                disabled={!selectedSheet || selectedSheet.kind === 'IGNORED'}
                onClick={() => setStep(3)}
              >
                Lanjut ke Validasi Struktur
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 3: VALIDASI STRUKTUR & RINGKASAN */}
      {step === 3 && parsedTable && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-extrabold text-[#12304A]">
              Langkah 3 — Ringkasan Deteksi &amp; Validasi Awal ({importTarget})
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F5FAFF] p-3">
                <p className="text-xs text-[#64748B]">Total Baris Data</p>
                <p className="text-xl font-extrabold font-mono text-[#12304A]">
                  {summary.total}
                </p>
              </div>
              <div className="rounded-xl border border-[#16A34A]/25 bg-[#16A34A]/5 p-3">
                <p className="text-xs text-[#15803D]">Valid</p>
                <p className="text-xl font-extrabold font-mono text-[#16A34A]">
                  {summary.valid}
                </p>
              </div>
              <div className="rounded-xl border border-[#F59E0B]/25 bg-[#F59E0B]/5 p-3">
                <p className="text-xs text-[#B45309]">Warning</p>
                <p className="text-xl font-extrabold font-mono text-[#D97706]">
                  {summary.warning}
                </p>
              </div>
              <div className="rounded-xl border border-[#DC2626]/25 bg-[#DC2626]/5 p-3">
                <p className="text-xs text-[#B91C1C]">Error</p>
                <p className="text-xl font-extrabold font-mono text-[#DC2626]">
                  {summary.error}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F5FAFF] p-3 text-xs text-[#12304A] space-y-1">
              <p>
                Tata letak terdeteksi:{' '}
                <strong>
                  {parsedTable.layoutKind === 'EXCEL_2ROW'
                    ? 'Header 2 Baris Resmi BMKG (Merged TGL fill-down aktif)'
                    : 'Tabel Datar Standar'}
                </strong>
              </p>
              {parsedTable.detectedMonth && parsedTable.detectedYear && (
                <p>
                  Periode header sheet:{' '}
                  <strong className="font-mono text-[#0057B8]">
                    BULAN : {BULAN_ID[parsedTable.detectedMonth - 1].toUpperCase()}{' '}
                    {parsedTable.detectedYear}
                  </strong>
                </p>
              )}
            </div>

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(2)}>
                Kembali
              </Button>
              <Button onClick={() => setStep(4)}>
                Lanjut ke Mapping Kolom
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 4: MAPPING KOLOM */}
      {step === 4 && parsedTable && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-extrabold text-[#12304A]">
              Langkah 4 — Mapping Kolom ({importTarget})
            </h2>
            <p className="text-xs text-[#64748B]">
              Kolom Excel sudah dipetakan otomatis ke field resmi {importTarget}. Anda dapat menyesuaikan dropdown jika urutan kolom berbeda.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {targetFields.map((tf) => (
                <div
                  key={tf.key}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F5FAFF]/60 p-3 space-y-1.5"
                >
                  <p className="text-xs font-bold text-[#12304A]">
                    {tf.label}{' '}
                    {tf.required && <span className="text-[#DC2626]">*</span>}
                  </p>
                  <SelectNative
                    value={columnMapping[tf.key] ?? ''}
                    onChange={(e) =>
                      setColumnMapping((prev) => ({
                        ...prev,
                        [tf.key]: e.target.value,
                      }))
                    }
                    className="text-xs bg-white"
                  >
                    <option value="">-- Tidak Dipetakan --</option>
                    {parsedTable.columns.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </SelectNative>
                </div>
              ))}
            </div>

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(3)}>
                Kembali
              </Button>
              <Button onClick={() => setStep(5)}>
                Lanjut ke Preview &amp; Validasi Baris
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 5: PREVIEW */}
      {step === 5 && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-extrabold text-[#12304A]">
              Langkah 5 — Preview Hasil Validasi ({summary.total} Baris)
            </h2>
            <p className="text-xs text-[#64748B]">
              Baris berstatus <strong>Error</strong> tidak akan diimpor. Baris <strong>Valid</strong> dan <strong>Warning</strong> akan masuk ke data lokal.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto max-h-[420px] rounded-xl border border-[#E2E8F0]">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-[#EAF4FF] text-[#12304A] sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">Baris</th>
                    <th className="py-2.5 px-3 font-bold">Validasi</th>
                    <th className="py-2.5 px-3 font-bold">TGL</th>
                    <th className="py-2.5 px-3 font-bold">JAM</th>
                    {importTarget === 'RASON' ? (
                      <>
                        <th className="py-2.5 px-3 font-bold">NO TR</th>
                        <th className="py-2.5 px-3 font-bold">TEKANAN</th>
                        <th className="py-2.5 px-3 font-bold">OPS s/d</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2.5 px-3 font-bold">B.MERAH</th>
                        <th className="py-2.5 px-3 font-bold">LAMPION</th>
                        <th className="py-2.5 px-3 font-bold">OPS s/d</th>
                      </>
                    )}
                    <th className="py-2.5 px-3 font-bold">Petugas</th>
                    <th className="py-2.5 px-3 font-bold">Catatan Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {evaluatedRows.map((row) => {
                    const p = row.rasonPayload ?? row.pibalPayload;
                    return (
                      <tr
                        key={row.rowIndex}
                        className={cn(
                          row.status === 'Error'
                            ? 'bg-[#DC2626]/5'
                            : row.status === 'Warning'
                              ? 'bg-[#F59E0B]/5'
                              : ''
                        )}
                      >
                        <td className="py-2 px-3 font-mono">{row.rowIndex}</td>
                        <td className="py-2 px-3">
                          {row.status === 'Valid' ? (
                            <span className="inline-flex items-center gap-1 font-bold text-[#16A34A]">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Valid
                            </span>
                          ) : row.status === 'Warning' ? (
                            <span className="inline-flex items-center gap-1 font-bold text-[#D97706]">
                              <AlertTriangle className="h-3.5 w-3.5" /> Warning
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-bold text-[#DC2626]">
                              <XCircle className="h-3.5 w-3.5" /> Error
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono">
                          {p?.tanggal ? formatUtcDateNumeric(p.tanggal) : '-'}
                        </td>
                        <td className="py-2 px-3 font-mono">{p?.jam_utc ?? '-'}</td>
                        {importTarget === 'RASON' && row.rasonPayload ? (
                          <>
                            <td className="py-2 px-3 font-mono">
                              {row.rasonPayload.no_tr || '-'}
                            </td>
                            <td className="py-2 px-3 font-mono">
                              {row.rasonPayload.pressure ?? '-'}
                            </td>
                            <td className="py-2 px-3 font-mono">
                              {row.rasonPayload.ops || '-'}
                            </td>
                          </>
                        ) : row.pibalPayload ? (
                          <>
                            <td className="py-2 px-3 font-mono">
                              {row.pibalPayload.b_merah}
                            </td>
                            <td className="py-2 px-3 font-mono">
                              {row.pibalPayload.lampion}
                            </td>
                            <td className="py-2 px-3 font-mono">
                              {row.pibalPayload.ops || '-'}
                            </td>
                          </>
                        ) : null}
                        <td className="py-2 px-3">{p?.petugas || '-'}</td>
                        <td className="py-2 px-3 text-[#475569] max-w-[320px] whitespace-normal">
                          {row.messages.length > 0 ? row.messages.join(' • ') : 'OK'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(4)}>
                Kembali
              </Button>
              <Button
                disabled={summary.valid + summary.warning === 0}
                onClick={() => setStep(6)}
              >
                Lanjut ke Konfirmasi Import ({summary.valid + summary.warning} Baris)
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 6: KONFIRMASI IMPORT */}
      {step === 6 && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-extrabold text-[#12304A]">
              Langkah 6 — Eksekusi Import Data {importTarget}
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border border-[#0057B8]/25 bg-[#EAF4FF]/60 p-4 text-sm text-[#12304A] space-y-1">
              <p>
                File: <strong>{fileName}</strong> · Sheet:{' '}
                <strong>{selectedSheetName}</strong>
              </p>
              <p>
                Jumlah baris yang akan disimpan:{' '}
                <strong className="font-mono text-[#0057B8]">
                  {summary.valid + summary.warning}
                </strong>{' '}
                (melewati {summary.error} baris Error).
              </p>
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(5)}>
                Kembali
              </Button>
              <Button onClick={handleExecuteImport} disabled={importing}>
                <Upload className="h-4 w-4" />
                <span>
                  {importing ? 'Memproses Import...' : `Import ${summary.valid + summary.warning} Data`}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 7: SELESAI */}
      {step === 7 && (
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#16A34A]/15 text-[#16A34A]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-extrabold text-[#12304A]">
              Import Data {importTarget} Selesai
            </h2>
            <p className="text-sm text-[#64748B]">
              Sebanyak <strong className="text-[#12304A]">{importedCount}</strong> baris telah disimpan ke penyimpanan lokal dan dicatat dalam riwayat aktivitas.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setStep(1);
                  setSheets([]);
                  setFileName('');
                }}
              >
                Import File Lain
              </Button>
              <Button
                onClick={() =>
                  navigate(
                    importTarget === 'RASON'
                      ? '/monitoring/rason'
                      : '/monitoring/pibal'
                  )
                }
              >
                Buka Halaman Monitoring {importTarget}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
