import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import * as XLSX from 'xlsx';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const HARI_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const BULAN_SINGKAT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/**
 * Mengembalikan tanggal hari ini dalam UTC sebagai YYYY-MM-DD.
 * Data pengamatan selalu menggunakan UTC dan tidak pernah dikonversi ke WIB.
 */
export function getTodayUtcDateString(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Menggeser tanggal YYYY-MM-DD sebanyak N hari dalam kalender UTC.
 */
export function shiftUtcDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Format tanggal YYYY-MM-DD (UTC) menjadi "01 Juli 2026" tanpa pergeseran zona waktu.
 */
export function formatUtcDateIndo(dateStr: string, shortMonth = false): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const bulan = shortMonth ? BULAN_SINGKAT_ID[m - 1] : BULAN_ID[m - 1];
  return `${String(d).padStart(2, '0')} ${bulan} ${y}`;
}

/**
 * Format tanggal YYYY-MM-DD (UTC) pendek untuk sumbu grafik, mis. "29 Nov".
 */
export function formatUtcDateAxis(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const [, m, d] = dateStr.split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${BULAN_SINGKAT_ID[(m || 1) - 1]}`;
}

/**
 * Format tanggal lengkap bahasa Indonesia untuk Top Bar WIB (hanya penanda tampilan).
 */
export function formatWibFullDate(date: Date): string {
  // Konversi waktu ke zona Asia/Jakarta (WIB = UTC+7)
  const wib = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
  const hari = HARI_ID[wib.getDay()];
  const tgl = wib.getDate();
  const bulan = BULAN_ID[wib.getMonth()];
  const tahun = wib.getFullYear();
  return `${hari}, ${tgl} ${bulan} ${tahun}`;
}

/**
 * Format jam WIB berjalan untuk Top Bar: "01.01.32 WIB".
 */
export function formatWibTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const ss = parts.find((p) => p.type === 'second')?.value ?? '00';
  return `${hh}.${mm}.${ss} WIB`;
}

export function formatUtcIsoToDisplay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const tgl = `${String(d.getUTCDate()).padStart(2, '0')} ${BULAN_SINGKAT_ID[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  const jam = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
  return `${tgl} · ${jam}`;
}

/**
 * Ekspor array objek datar menjadi file Excel (.xlsx).
 */
export function exportToExcel(
  rows: Record<string, string | number | boolean | undefined>[],
  filename: string,
  sheetName = 'Data'
) {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

/**
 * Ekspor array objek datar menjadi file CSV (UTF-8 BOM agar rapi di Excel Indonesia).
 */
export function exportToCsv(
  rows: Record<string, string | number | boolean | undefined>[],
  filename: string
) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
