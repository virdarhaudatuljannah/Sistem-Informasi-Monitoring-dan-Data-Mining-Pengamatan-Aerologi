import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Info,
  Upload,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { Label, SelectNative } from '@/src/components/ui/input';
import { SectionTitle, StatusBadge } from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { cn, exportToExcel, getTodayUtcDateString } from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { pibalService } from '@/src/services/pibalService';
import { rasonService } from '@/src/services/rasonService';
import {
  JamUtc,
  ObservationStatus,
  PibalObservation,
  RasonObservation,
} from '@/src/types/aerologi';

const STEPPER = [
  { num: 1, label: 'Upload' },
  { num: 2, label: 'Pilih Sheet' },
  { num: 3, label: 'Validasi' },
  { num: 4, label: 'Mapping Kolom' },
  { num: 5, label: 'Preview' },
  { num: 6, label: 'Import' },
  { num: 7, label: 'Selesai' },
];

type SheetKind = 'RASON' | 'PIBAL' | 'REKAP' | 'GRAFIK' | 'IGNORED' | 'CUSTOM';

interface SheetInfo {
  name: string;
  kind: SheetKind;
  headers: string[];
  rows: Array<Record<string, unknown>>;
}

interface RowValidation {
  rowIndex: number;
  level: 'valid' | 'warning' | 'error';
  messages: string[];
}

const RASON_SYSTEM_FIELDS = [
  { key: 'tanggal', label: 'Tanggal (UTC)*', required: true },
  { key: 'jam_utc', label: 'Jam UTC (00/12)*', required: true },
  { key: 'pressure', label: 'TEKANAN / Pressure (hPa)*', required: true },
  { key: 'bk', label: 'BK (°C)*', required: true },
  { key: 'bb', label: 'BB (°C)', required: false },
  { key: 'rh', label: 'RH (%)*', required: true },
  { key: 'arah_angin', label: 'ARAH (°)', required: false },
  { key: 'kecepatan_angin', label: 'KEC (knot)', required: false },
  { key: 'no_tr', label: 'NO TR', required: false },
  { key: 'petugas', label: 'PETUGAS', required: false },
  { key: 'status', label: 'Status', required: false },
  { key: 'frek', label: 'FREK', required: false },
  { key: 'ops', label: 'OPS s/d', required: false },
  { key: 'press_akhir', label: 'Press Akhir', required: false },
  { key: 'tab_pab', label: 'TAB / PAB', required: false },
  { key: 'tcd_pcd', label: 'TCD / PCD', required: false },
  { key: 'keterangan', label: 'Keterangan', required: false },
];

const PIBAL_SYSTEM_FIELDS = [
  { key: 'tanggal', label: 'Tanggal (UTC)*', required: true },
  { key: 'jam_utc', label: 'Jam UTC (00/12)*', required: true },
  { key: 'status', label: 'Status', required: false },
  { key: 'petugas', label: 'Petugas', required: false },
  { key: 'dokumen', label: 'Dokumen', required: false },
  { key: 'keterangan', label: 'Keterangan', required: false },
];

function classifySheet(name: string): SheetKind {
  const lower = name.trim().toLowerCase();
  if (lower.includes('peralatan')) return 'IGNORED';
  if (lower.includes('rason') && !lower.includes('pibal')) return 'RASON';
  if (lower.includes('pibal') && !lower.includes('rason')) return 'PIBAL';
  if (lower.includes('laporan') && lower.includes('pibal')) return 'REKAP';
  if (lower.includes('grafik') && lower.includes('ketinggian')) return 'GRAFIK';
  return 'CUSTOM';
}

function normalizeJam(val: unknown): JamUtc | null {
  const str = String(val ?? '').trim().toUpperCase();
  if (!str) return null;
  if (str === '00' || str === '0' || str.includes('00 UTC') || str === '00Z')
    return '00 UTC';
  if (str === '12' || str.includes('12 UTC') || str === '12Z') return '12 UTC';
  return null;
}

function normalizeDateStr(val: unknown): string | null {
  if (typeof val === 'number') {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(val ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const slashMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (slashMatch) {
    return `${slashMatch[3]}-${slashMatch[2]}-${slashMatch[1]}`;
  }
  return null;
}

function normalizeStatus(val: unknown): ObservationStatus {
  const s = String(val ?? '').toLowerCase();
  if (s.includes('trouble') || s.includes('gagal')) return 'Trouble';
  if (s.includes('pending') || s.includes('tunda')) return 'Pending';
  return 'Completed';
}

function autoGuessMapping(
  headers: string[],
  fields: Array<{ key: string }>
): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const field of fields) {
    const found = headers.find((h) => {
      const hl = h.toLowerCase().replace(/[\s_/-]+/g, '');
      const fl = field.key.toLowerCase().replace(/[\s_/-]+/g, '');
      if (hl === fl || hl.includes(fl)) return true;
      if (field.key === 'tanggal' && (hl.includes('tgl') || hl.includes('date')))
        return true;
      if (field.key === 'jam_utc' && (hl.includes('jam') || hl.includes('utc')))
        return true;
      if (field.key === 'pressure' && hl.includes('tekanan')) return true;
      if (field.key === 'arah_angin' && hl.includes('arah')) return true;
      if (field.key === 'kecepatan_angin' && hl.includes('kec')) return true;
      if (field.key === 'no_tr' && hl.includes('notr')) return true;
      return false;
    });
    if (found) mapping[field.key] = found;
  }
  return mapping;
}

export function ImportExcelPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState(1);
  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState<SheetInfo[]>([]);
  const [selectedSheetName, setSelectedSheetName] = useState('');
  const [targetType, setTargetType] = useState<'RASON' | 'PIBAL'>(() =>
    searchParams.get('target') === 'PIBAL' ? 'PIBAL' : 'RASON'
  );
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>(
    {}
  );
  const [skipErrorRows, setSkipErrorRows] = useState(true);
  const [existingRasonKeys, setExistingRasonKeys] = useState<Set<string>>(
    new Set()
  );
  const [existingPibalKeys, setExistingPibalKeys] = useState<Set<string>>(
    new Set()
  );
  const [importing, setImporting] = useState(false);
  const [importedCount, setImportedCount] = useState(0);

  useEffect(() => {
    Promise.all([rasonService.list(), pibalService.list()]).then(([r, p]) => {
      setExistingRasonKeys(new Set(r.map((x) => `${x.tanggal}_${x.jam_utc}`)));
      setExistingPibalKeys(new Set(p.map((x) => `${x.tanggal}_${x.jam_utc}`)));
    });
  }, []);

  const activeSheet = useMemo(
    () => sheets.find((s) => s.name === selectedSheetName) ?? null,
    [sheets, selectedSheetName]
  );

  const handleDownloadTemplate = (kind: 'RASON' | 'PIBAL') => {
    const today = getTodayUtcDateString();
    if (kind === 'RASON') {
      exportToExcel(
        [
          {
            tanggal: today,
            jam_utc: '00 UTC',
            tab_pab: 'TAB-01',
            tcd_pcd: 'TCD-01',
            pressure: 1009.7,
            bk: 24.8,
            bb: 23.8,
            rh: 92,
            arah_angin: 60,
            kecepatan_angin: 3,
            frek: 403.10024,
            ops: 's/d 98603',
            press_akhir: 11.7,
            no_tr: 'TR-DEMO-9001',
            petugas: 'Petugas A',
            status: 'Completed',
            keterangan: 'Contoh data RASON demo',
          },
        ],
        'template_impor_rason_bmkg.xlsx',
        'RASON'
      );
    } else {
      exportToExcel(
        [
          {
            tanggal: today,
            jam_utc: '00 UTC',
            status: 'Completed',
            petugas: 'Petugas B',
            dokumen: 'PIBAL_DEMO_TEMPLATE.pdf',
            Parameter_Demo_1: '24.5',
            Parameter_Demo_2: '165',
            keterangan: 'Contoh data PIBAL demo',
          },
        ],
        'template_impor_pibal_bmkg.xlsx',
        'PIBAL'
      );
    }
    toast.success(`Template Excel ${kind} berhasil diunduh.`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      toast.error('Data gagal diproses. Gunakan berkas .xlsx atau .xls.');
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const parsedSheets: SheetInfo[] = wb.SheetNames.map((name) => {
        const ws = wb.Sheets[name];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
          defval: '',
        });
        const headerSet = new Set<string>();
        rows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
        return {
          name,
          kind: classifySheet(name),
          headers: Array.from(headerSet),
          rows,
        };
      });

      setFileName(file.name);
      setSheets(parsedSheets);

      const preferred =
        parsedSheets.find((s) => s.kind === 'RASON' || s.kind === 'PIBAL') ??
        parsedSheets.find((s) => s.kind !== 'IGNORED') ??
        parsedSheets[0];

      if (preferred) {
        setSelectedSheetName(preferred.name);
        const inferredTarget =
          preferred.kind === 'PIBAL' ? 'PIBAL' : 'RASON';
        setTargetType(inferredTarget);
        setColumnMapping(
          autoGuessMapping(
            preferred.headers,
            inferredTarget === 'PIBAL' ? PIBAL_SYSTEM_FIELDS : RASON_SYSTEM_FIELDS
          )
        );
      }

      toast.success(`Berkas ${file.name} berhasil dibaca (${parsedSheets.length} sheet).`);
      setStep(2);
    } catch {
      toast.error('Data gagal diproses.');
    }
  };

  const handleSelectSheet = (sheet: SheetInfo) => {
    if (sheet.kind === 'IGNORED') {
      toast.error('Sheet PERALATAN diabaikan karena di luar ruang lingkup.');
      return;
    }
    setSelectedSheetName(sheet.name);
    const nextTarget = sheet.kind === 'PIBAL' ? 'PIBAL' : targetType;
    if (sheet.kind === 'RASON') setTargetType('RASON');
    if (sheet.kind === 'PIBAL') setTargetType('PIBAL');
    setColumnMapping(
      autoGuessMapping(
        sheet.headers,
        nextTarget === 'PIBAL' ? PIBAL_SYSTEM_FIELDS : RASON_SYSTEM_FIELDS
      )
    );
  };

  // Validasi lengkap (missing value, duplikat, tanggal, jam, format angka, outlier, struktur)
  const validationSummary = useMemo(() => {
    if (!activeSheet) {
      return {
        total: 0,
        valid: 0,
        warning: 0,
        error: 0,
        rows: [] as RowValidation[],
        structureIssues: [] as string[],
      };
    }

    const structureIssues: string[] = [];
    if (!columnMapping.tanggal) structureIssues.push('Kolom Tanggal belum dipetakan.');
    if (!columnMapping.jam_utc) structureIssues.push('Kolom Jam UTC belum dipetakan.');
    if (targetType === 'RASON') {
      if (!columnMapping.pressure)
        structureIssues.push('Kolom Tekanan/Pressure belum dipetakan.');
      if (!columnMapping.bk) structureIssues.push('Kolom BK belum dipetakan.');
      if (!columnMapping.rh) structureIssues.push('Kolom RH belum dipetakan.');
    }

    const seenInternal = new Set<string>();
    const existingSet =
      targetType === 'RASON' ? existingRasonKeys : existingPibalKeys;

    const rowResults: RowValidation[] = activeSheet.rows.map((raw, idx) => {
      const errors: string[] = [];
      const warnings: string[] = [];

      const tglVal = columnMapping.tanggal ? raw[columnMapping.tanggal] : '';
      const jamVal = columnMapping.jam_utc ? raw[columnMapping.jam_utc] : '';
      const normDate = normalizeDateStr(tglVal);
      const normJam = normalizeJam(jamVal);

      if (!tglVal) errors.push('Tanggal kosong');
      else if (!normDate) errors.push('Format tanggal tidak valid');

      if (!jamVal) errors.push('Jam UTC kosong');
      else if (!normJam) errors.push('Jam harus 00 UTC atau 12 UTC');

      if (normDate && normJam) {
        const key = `${normDate}_${normJam}`;
        if (seenInternal.has(key)) {
          warnings.push('Duplikat dalam file Excel');
        }
        seenInternal.add(key);
        if (existingSet.has(key)) {
          warnings.push('Sudah ada di data lokal');
        }
      }

      if (targetType === 'RASON') {
        const checkNum = (
          fieldKey: string,
          label: string,
          min: number,
          max: number,
          required: boolean
        ) => {
          const col = columnMapping[fieldKey];
          const v = col ? raw[col] : '';
          if (v === '' || v === undefined || v === null) {
            if (required) errors.push(`${label} kosong`);
            return;
          }
          const n = Number(v);
          if (Number.isNaN(n)) {
            errors.push(`${label} bukan angka`);
          } else if (n < min || n > max) {
            warnings.push(`${label} (${n}) berpotensi outlier`);
          }
        };

        checkNum('pressure', 'Pressure', 995, 1020, true);
        checkNum('bk', 'BK', 18, 36, true);
        checkNum('bb', 'BB', 16, 35, false);
        checkNum('rh', 'RH', 45, 100, true);
        checkNum('kecepatan_angin', 'Kec Angin', 0, 20, false);
      }

      const level: RowValidation['level'] =
        errors.length > 0
          ? 'error'
          : warnings.length > 0
            ? 'warning'
            : 'valid';

      return {
        rowIndex: idx,
        level,
        messages: [...errors, ...warnings],
      };
    });

    return {
      total: rowResults.length,
      valid: rowResults.filter((r) => r.level === 'valid').length,
      warning: rowResults.filter((r) => r.level === 'warning').length,
      error: rowResults.filter((r) => r.level === 'error').length,
      rows: rowResults,
      structureIssues,
    };
  }, [activeSheet, columnMapping, targetType, existingRasonKeys, existingPibalKeys]);

  // Baris hasil mapping siap preview & import
  const mappedPreview = useMemo(() => {
    if (!activeSheet) return { rason: [], pibal: [] };
    const mappedColumnsSet = new Set(Object.values(columnMapping).filter(Boolean));

    if (targetType === 'RASON') {
      const rasonRows = activeSheet.rows
        .map((raw, idx) => {
          const v = validationSummary.rows[idx];
          if (skipErrorRows && v?.level === 'error') return null;
          const st = normalizeStatus(
            columnMapping.status ? raw[columnMapping.status] : 'Completed'
          );
          const item: Omit<RasonObservation, 'id'> = {
            tanggal:
              normalizeDateStr(
                columnMapping.tanggal ? raw[columnMapping.tanggal] : ''
              ) ?? getTodayUtcDateString(),
            jam_utc:
              normalizeJam(
                columnMapping.jam_utc ? raw[columnMapping.jam_utc] : ''
              ) ?? '00 UTC',
            tab_pab: String(
              (columnMapping.tab_pab ? raw[columnMapping.tab_pab] : '') ||
                'TAB-01'
            ),
            tcd_pcd: String(
              (columnMapping.tcd_pcd ? raw[columnMapping.tcd_pcd] : '') ||
                'TCD-01'
            ),
            b_putih: '200 gr',
            trf: 'Normal',
            parasut: 'Standar Baik',
            ket_harian: 'Impor Excel.',
            pressure: Number(
              (columnMapping.pressure ? raw[columnMapping.pressure] : 1009) ||
                1009
            ),
            bk: Number((columnMapping.bk ? raw[columnMapping.bk] : 25) || 25),
            bb: Number((columnMapping.bb ? raw[columnMapping.bb] : 24) || 24),
            rh: Number((columnMapping.rh ? raw[columnMapping.rh] : 85) || 85),
            arah_angin: Number(
              (columnMapping.arah_angin ? raw[columnMapping.arah_angin] : 90) ||
                90
            ),
            kecepatan_angin: Number(
              (columnMapping.kecepatan_angin
                ? raw[columnMapping.kecepatan_angin]
                : 4) || 4
            ),
            awan_l: 'Cu 2/8',
            awan_m: 'Ac 1/8',
            awan_h: 'Ci 1/8',
            present_weather: '02 - Cerah Berawan',
            frek: Number(
              (columnMapping.frek ? raw[columnMapping.frek] : 403.10024) ||
                403.10024
            ),
            delta_t: 0.05,
            delta_rh: 2.5,
            delta_h: -1.5,
            ops: String(
              (columnMapping.ops ? raw[columnMapping.ops] : '') || 's/d 98603'
            ),
            press_akhir: Number(
              (columnMapping.press_akhir
                ? raw[columnMapping.press_akhir]
                : 11.7) || 11.7
            ),
            no_tr: String(
              (columnMapping.no_tr ? raw[columnMapping.no_tr] : '') ||
                `TR-IMP-${1000 + idx}`
            ),
            foto_no_tr: null,
            petugas: String(
              (columnMapping.petugas ? raw[columnMapping.petugas] : '') ||
                'Petugas A'
            ),
            status: st,
            status_data: st === 'Pending' ? 'Belum Lengkap' : 'Lengkap',
            keterangan: String(
              (columnMapping.keterangan ? raw[columnMapping.keterangan] : '') ||
                `Diimpor dari ${fileName}`
            ),
            is_outlier: v?.level === 'warning',
          };
          return item;
        })
        .filter((x): x is Omit<RasonObservation, 'id'> => x !== null);
      return { rason: rasonRows, pibal: [] };
    }

    const pibalRows = activeSheet.rows
      .map((raw, idx) => {
        const v = validationSummary.rows[idx];
        if (skipErrorRows && v?.level === 'error') return null;
        const st = normalizeStatus(
          columnMapping.status ? raw[columnMapping.status] : 'Completed'
        );
        const unmappedCols = activeSheet.headers.filter(
          (h) => !mappedColumnsSet.has(h)
        );
        const parameter_dinamis = unmappedCols.map((colName, cIdx) => ({
          id: `imp-p-${idx}-${cIdx}`,
          nama: colName,
          nilai: String(raw[colName] ?? '-'),
        }));

        const item: Omit<PibalObservation, 'id'> = {
          tanggal:
            normalizeDateStr(
              columnMapping.tanggal ? raw[columnMapping.tanggal] : ''
            ) ?? getTodayUtcDateString(),
          jam_utc:
            normalizeJam(
              columnMapping.jam_utc ? raw[columnMapping.jam_utc] : ''
            ) ?? '00 UTC',
          status: st,
          status_data: st === 'Pending' ? 'Belum Lengkap' : 'Lengkap',
          petugas: String(
            (columnMapping.petugas ? raw[columnMapping.petugas] : '') ||
              'Petugas B'
          ),
          dokumen: String(
            (columnMapping.dokumen ? raw[columnMapping.dokumen] : '') ||
              `PIBAL_IMP_${idx + 1}.pdf`
          ),
          dokumen_lampiran: null,
          keterangan: String(
            (columnMapping.keterangan ? raw[columnMapping.keterangan] : '') ||
              `Diimpor dari ${fileName}`
          ),
          parameter_dinamis,
        };
        return item;
      })
      .filter((x): x is Omit<PibalObservation, 'id'> => x !== null);

    return { rason: [], pibal: pibalRows };
  }, [activeSheet, columnMapping, targetType, validationSummary, skipErrorRows, fileName]);

  const handleRunImport = async () => {
    setImporting(true);
    toast.info('Data sedang diproses.');
    try {
      let count = 0;
      if (targetType === 'RASON' && mappedPreview.rason.length > 0) {
        await rasonService.bulkInsert(mappedPreview.rason);
        count = mappedPreview.rason.length;
      } else if (targetType === 'PIBAL' && mappedPreview.pibal.length > 0) {
        await pibalService.bulkInsert(mappedPreview.pibal);
        count = mappedPreview.pibal.length;
      } else {
        toast.error('Data belum lengkap.');
        setImporting(false);
        return;
      }

      if (user) {
        await activityService.log({
          pengguna: user.nama,
          role: user.role,
          modul: 'Import Excel',
          aksi: `Impor ${count} data ${targetType}`,
          detail: `Mengimpor sheet "${selectedSheetName}" dari ${fileName}.`,
          status: 'Success',
        });
      }
      setImportedCount(count);
      toast.success('Data berhasil disimpan.');
      setStep(7);
    } catch {
      toast.error('Data gagal diproses.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Import Data Excel (SheetJS)
          </h1>
          <p className="text-sm text-[#64748B]">
            Alur impor terpandu 7 tahap dengan validasi struktur, outlier, duplikat, dan pemetaan kolom manual
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleDownloadTemplate('RASON')}
          >
            <Download className="h-4 w-4" />
            <span>Unduh Template Excel RASON</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleDownloadTemplate('PIBAL')}
          >
            <Download className="h-4 w-4" />
            <span>Unduh Template Excel PIBAL</span>
          </Button>
        </div>
      </div>

      {/* Stepper Bar 7 Langkah */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {STEPPER.map((s) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <div
              key={s.num}
              className={cn(
                'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold',
                active
                  ? 'border-[#0057B8] bg-[#EAF4FF] text-[#0057B8]'
                  : done
                    ? 'border-[#16A34A]/30 bg-[#16A34A]/10 text-[#15803D]'
                    : 'border-[#E2E8F0] bg-white text-[#64748B]'
              )}
            >
              <span
                className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                  active
                    ? 'bg-[#0057B8] text-white'
                    : done
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-[#E2E8F0] text-[#64748B]'
                )}
              >
                {done ? <Check className="h-3 w-3" /> : s.num}
              </span>
              <span className="truncate">{s.label}</span>
            </div>
          );
        })}
      </div>

      {/* STEP 1: UPLOAD */}
      {step === 1 && (
        <Card>
          <CardHeader>
            <SectionTitle title="TAHAP 1 · UNGGAH BERKAS EXCEL (.XLSX / .XLS)" />
          </CardHeader>
          <CardContent>
            <label className="flex flex-col items-center justify-center gap-3 rounded-[20px] border-2 border-dashed border-[#0057B8]/30 bg-[#F5FAFF] px-6 py-14 text-center cursor-pointer hover:border-[#0057B8] transition-colors">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#0057B8]">
                <FileSpreadsheet className="h-7 w-7" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#12304A]">
                  Pilih atau tarik berkas Excel (.xlsx / .xls) di sini
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  Sheet yang dikenali: RASON, PIBAL, &quot;Laporan Pibal&amp;Rason&quot;, &quot;Grafik Ketinggian&quot;. Sheet PERALATAN diabaikan otomatis.
                </p>
              </div>
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </CardContent>
        </Card>
      )}

      {/* STEP 2: PILIH SHEET */}
      {step === 2 && (
        <Card>
          <CardHeader>
            <SectionTitle
              title={`TAHAP 2 · PILIH SHEET (${fileName})`}
              infoText="Sheet PERALATAN tidak termasuk ruang lingkup monitoring aerologi sehingga dinonaktifkan."
            />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {sheets.map((s) => {
                const ignored = s.kind === 'IGNORED';
                const selected = s.name === selectedSheetName;
                return (
                  <button
                    key={s.name}
                    type="button"
                    disabled={ignored}
                    onClick={() => handleSelectSheet(s)}
                    className={cn(
                      'rounded-2xl border p-4 text-left transition-colors',
                      ignored
                        ? 'border-[#E2E8F0] bg-[#F5F7FA] opacity-60 cursor-not-allowed'
                        : selected
                          ? 'border-[#0057B8] bg-[#EAF4FF] cursor-pointer'
                          : 'border-[#E2E8F0] bg-white hover:bg-[#F5FAFF] cursor-pointer'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-sm text-[#12304A] truncate">
                        {s.name}
                      </p>
                      <span className="text-[11px] font-mono font-bold text-[#0057B8]">
                        {s.kind === 'IGNORED' ? 'Diabaikan' : s.kind}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-1">
                      {ignored
                        ? 'Sheet PERALATAN diabaikan (bukan ruang lingkup).'
                        : `${s.rows.length} baris · ${s.headers.length} kolom`}
                    </p>
                  </button>
                );
              })}
            </div>

            {activeSheet &&
              (activeSheet.kind === 'REKAP' || activeSheet.kind === 'GRAFIK') && (
                <div className="rounded-2xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 p-4 text-xs text-[#12304A] flex items-start gap-2.5">
                  <Info className="h-4 w-4 text-[#0EA5E9] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      Sheet {activeSheet.kind === 'REKAP' ? 'Laporan Pibal&Rason (Rekap)' : 'Grafik Ketinggian (Referensi)'}
                    </p>
                    <p className="text-[#64748B] mt-0.5">
                      Sheet ini bersifat rekap/referensi. Pilih sheet RASON atau PIBAL untuk impor ke database operasional, atau tetap lanjutkan jika ingin memetakan kolom secara manual.
                    </p>
                  </div>
                </div>
              )}

            {activeSheet && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="space-y-1">
                  <Label>Target Data Pengamatan</Label>
                  <SelectNative
                    value={targetType}
                    onChange={(e) => {
                      const next = e.target.value as 'RASON' | 'PIBAL';
                      setTargetType(next);
                      setColumnMapping(
                        autoGuessMapping(
                          activeSheet.headers,
                          next === 'PIBAL'
                            ? PIBAL_SYSTEM_FIELDS
                            : RASON_SYSTEM_FIELDS
                        )
                      );
                    }}
                  >
                    <option value="RASON">Data Pengamatan RASON</option>
                    <option value="PIBAL">Data Pengamatan PIBAL</option>
                  </SelectNative>
                </div>
              </div>
            )}

            <div className="flex justify-between pt-3 border-t border-[#E2E8F0]">
              <Button variant="outline" onClick={() => setStep(1)}>
                <ChevronLeft className="h-4 w-4" />
                <span>Ganti File</span>
              </Button>
              <Button
                disabled={!activeSheet || activeSheet.kind === 'IGNORED'}
                onClick={() => setStep(3)}
              >
                <span>Lanjut ke Validasi</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 3: VALIDASI */}
      {step === 3 && activeSheet && (
        <Card>
          <CardHeader>
            <SectionTitle title="TAHAP 3 · VALIDASI DATA & STRUKTUR KOLOM" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-4">
                <p className="text-xs text-[#64748B]">Total Baris</p>
                <p className="font-mono text-2xl font-extrabold text-[#12304A]">
                  {validationSummary.total}
                </p>
              </div>
              <div className="rounded-2xl border border-[#16A34A]/25 bg-[#16A34A]/10 p-4">
                <p className="text-xs text-[#15803D]">Valid</p>
                <p className="font-mono text-2xl font-extrabold text-[#16A34A]">
                  {validationSummary.valid}
                </p>
              </div>
              <div className="rounded-2xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-4">
                <p className="text-xs text-[#B45309]">Warning (Outlier/Duplikat)</p>
                <p className="font-mono text-2xl font-extrabold text-[#F59E0B]">
                  {validationSummary.warning}
                </p>
              </div>
              <div className="rounded-2xl border border-[#DC2626]/25 bg-[#DC2626]/10 p-4">
                <p className="text-xs text-[#B91C1C]">Error</p>
                <p className="font-mono text-2xl font-extrabold text-[#DC2626]">
                  {validationSummary.error}
                </p>
              </div>
            </div>

            {validationSummary.structureIssues.length > 0 && (
              <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5 text-xs text-[#B45309] space-y-1">
                <p className="font-bold">Catatan Struktur Kolom:</p>
                {validationSummary.structureIssues.map((msg, i) => (
                  <p key={i}>• {msg}</p>
                ))}
              </div>
            )}

            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] max-h-72">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-[#EAF4FF]/65 text-[#12304A] sticky top-0">
                  <tr className="border-b border-[#E2E8F0]">
                    <th className="py-2.5 px-3">Baris</th>
                    <th className="py-2.5 px-3">Status Validasi</th>
                    <th className="py-2.5 px-3">Keterangan Temuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                  {validationSummary.rows.slice(0, 40).map((r) => (
                    <tr
                      key={r.rowIndex}
                      className={
                        r.level === 'error'
                          ? 'bg-[#DC2626]/5'
                          : r.level === 'warning'
                            ? 'bg-[#F59E0B]/5'
                            : ''
                      }
                    >
                      <td className="py-2 px-3 font-mono">#{r.rowIndex + 1}</td>
                      <td className="py-2 px-3">
                        {r.level === 'valid' && (
                          <span className="inline-flex items-center gap-1 text-[#16A34A] font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Valid
                          </span>
                        )}
                        {r.level === 'warning' && (
                          <span className="inline-flex items-center gap-1 text-[#B45309] font-semibold">
                            <AlertTriangle className="h-3.5 w-3.5" /> Warning
                          </span>
                        )}
                        {r.level === 'error' && (
                          <span className="inline-flex items-center gap-1 text-[#DC2626] font-semibold">
                            <XCircle className="h-3.5 w-3.5" /> Error
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-[#64748B]">
                        {r.messages.length > 0
                          ? r.messages.join(' · ')
                          : 'Siap diproses'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between pt-3 border-t border-[#E2E8F0]">
              <Button variant="outline" onClick={() => setStep(2)}>
                <ChevronLeft className="h-4 w-4" />
                <span>Sebelumnya</span>
              </Button>
              <Button onClick={() => setStep(4)}>
                <span>Mapping Kolom</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 4: MAPPING KOLOM */}
      {step === 4 && activeSheet && (
        <Card>
          <CardHeader>
            <SectionTitle
              title={`TAHAP 4 · MAPPING KOLOM MANUAL (${targetType})`}
              infoText={
                targetType === 'PIBAL'
                  ? 'Kolom Excel yang tidak dipetakan otomatis menjadi parameter dinamis PIBAL.'
                  : 'Petakan header Excel ke field sistem RASON.'
              }
            />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(targetType === 'PIBAL'
                ? PIBAL_SYSTEM_FIELDS
                : RASON_SYSTEM_FIELDS
              ).map((field) => (
                <div
                  key={field.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F5FAFF]/60 p-3"
                >
                  <Label className="shrink-0">{field.label}</Label>
                  <SelectNative
                    value={columnMapping[field.key] ?? ''}
                    onChange={(e) =>
                      setColumnMapping((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    className="w-48 text-xs"
                  >
                    <option value="">-- Abaikan --</option>
                    {activeSheet.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </SelectNative>
                </div>
              ))}
            </div>

            {targetType === 'PIBAL' && (
              <div className="rounded-2xl border border-[#0057B8]/20 bg-[#EAF4FF]/60 p-3.5 text-xs text-[#12304A]">
                <strong>Parameter Dinamis PIBAL Terdeteksi:</strong>{' '}
                {activeSheet.headers
                  .filter(
                    (h) => !Object.values(columnMapping).includes(h)
                  )
                  .join(', ') || 'Tidak ada kolom tambahan'}
              </div>
            )}

            <div className="flex justify-between pt-3 border-t border-[#E2E8F0]">
              <Button variant="outline" onClick={() => setStep(3)}>
                <ChevronLeft className="h-4 w-4" />
                <span>Validasi</span>
              </Button>
              <Button onClick={() => setStep(5)}>
                <span>Preview Hasil</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 5: PREVIEW */}
      {step === 5 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <SectionTitle title="TAHAP 5 · PREVIEW DATA TERPETAKAN" />
            <label className="flex items-center gap-2 text-xs font-medium text-[#12304A] cursor-pointer">
              <input
                type="checkbox"
                checked={skipErrorRows}
                onChange={(e) => setSkipErrorRows(e.target.checked)}
                className="h-4 w-4 accent-[#0057B8]"
              />
              <span>Lewati baris berstatus Error ({validationSummary.error})</span>
            </label>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
              {targetType === 'RASON' ? (
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                    <tr className="border-b border-[#E2E8F0]">
                      <th className="py-2.5 px-3">Tanggal UTC</th>
                      <th className="py-2.5 px-3">Jam</th>
                      <th className="py-2.5 px-3 text-right">Press</th>
                      <th className="py-2.5 px-3 text-right">BK</th>
                      <th className="py-2.5 px-3 text-right">RH</th>
                      <th className="py-2.5 px-3">NO TR</th>
                      <th className="py-2.5 px-3">Petugas</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                    {mappedPreview.rason.slice(0, 15).map((r, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-mono">{r.tanggal}</td>
                        <td className="py-2 px-3 font-mono">{r.jam_utc}</td>
                        <td className="py-2 px-3 text-right font-mono">{r.pressure}</td>
                        <td className="py-2 px-3 text-right font-mono">{r.bk}</td>
                        <td className="py-2 px-3 text-right font-mono">{r.rh}%</td>
                        <td className="py-2 px-3 font-mono">{r.no_tr}</td>
                        <td className="py-2 px-3">{r.petugas}</td>
                        <td className="py-2 px-3">
                          <StatusBadge status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                    <tr className="border-b border-[#E2E8F0]">
                      <th className="py-2.5 px-3">Tanggal UTC</th>
                      <th className="py-2.5 px-3">Jam</th>
                      <th className="py-2.5 px-3">Petugas</th>
                      <th className="py-2.5 px-3">Parameter Dinamis</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                    {mappedPreview.pibal.slice(0, 15).map((r, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-mono">{r.tanggal}</td>
                        <td className="py-2 px-3 font-mono">{r.jam_utc}</td>
                        <td className="py-2 px-3">{r.petugas}</td>
                        <td className="py-2 px-3 font-mono text-[#64748B]">
                          {r.parameter_dinamis
                            .map((p) => `${p.nama}: ${p.nilai}`)
                            .join(' · ')}
                        </td>
                        <td className="py-2 px-3">
                          <StatusBadge status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex justify-between pt-3 border-t border-[#E2E8F0]">
              <Button variant="outline" onClick={() => setStep(4)}>
                <ChevronLeft className="h-4 w-4" />
                <span>Ubah Mapping</span>
              </Button>
              <Button onClick={() => setStep(6)}>
                <span>Lanjut ke Import</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 6: IMPORT */}
      {step === 6 && (
        <Card>
          <CardHeader>
            <SectionTitle title="TAHAP 6 · KONFIRMASI & EKSEKUSI IMPORT" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-5 space-y-2 text-xs">
              <p>
                <strong>Berkas:</strong> {fileName}
              </p>
              <p>
                <strong>Sheet Aktif:</strong> {selectedSheetName}
              </p>
              <p>
                <strong>Tujuan Penyimpanan:</strong> Data {targetType}
              </p>
              <p>
                <strong>Jumlah Baris Siap Simpan:</strong>{' '}
                <span className="font-mono font-bold text-[#0057B8]">
                  {targetType === 'RASON'
                    ? mappedPreview.rason.length
                    : mappedPreview.pibal.length}{' '}
                  baris
                </span>
              </p>
            </div>

            <div className="flex justify-between pt-3 border-t border-[#E2E8F0]">
              <Button variant="outline" onClick={() => setStep(5)}>
                <ChevronLeft className="h-4 w-4" />
                <span>Kembali ke Preview</span>
              </Button>
              <Button onClick={handleRunImport} disabled={importing}>
                <Upload className="h-4 w-4" />
                <span>
                  {importing ? 'Sedang Mengimpor...' : 'Eksekusi Import Sekarang'}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 7: SELESAI */}
      {step === 7 && (
        <Card>
          <CardContent className="p-10 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16A34A]/15 text-[#16A34A]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-[#12304A]">
                Import Excel Selesai
              </h2>
              <p className="text-sm text-[#64748B]">
                Sebanyak <strong className="font-mono text-[#12304A]">{importedCount}</strong> baris data {targetType} telah disimpan ke penyimpanan lokal dan dicatat ke Riwayat Aktivitas.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setStep(1);
                  setFileName('');
                  setSheets([]);
                }}
              >
                Import File Lain
              </Button>
              <Button
                onClick={() =>
                  navigate(targetType === 'RASON' ? '/data/rason' : '/data/pibal')
                }
              >
                Buka Data {targetType}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
