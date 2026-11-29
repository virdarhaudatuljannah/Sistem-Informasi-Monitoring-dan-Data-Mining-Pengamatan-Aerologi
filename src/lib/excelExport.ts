import ExcelJS from 'exceljs';
import { computeRekapPibal, computeRekapRason } from '@/src/lib/rekapKetinggian';
import { formatBulanTahunUpper, formatUtcDateNumeric } from '@/src/lib/utils';
import {
  PibalObservation,
  RasonObservation,
  StationSettings,
} from '@/src/types/aerologi';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF1E293B' } },
  left: { style: 'thin', color: { argb: 'FF1E293B' } },
  bottom: { style: 'thin', color: { argb: 'FF1E293B' } },
  right: { style: 'thin', color: { argb: 'FF1E293B' } },
};

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEAF4FF' },
};

const SUBTOTAL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF1F5F9' },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: true,
  color: { argb: 'FF12304A' },
};

const BODY_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  color: { argb: 'FF1E293B' },
};

async function saveWorkbook(wb: ExcelJS.Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

function applyBoxStyle(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  opts: {
    fill?: ExcelJS.Fill;
    font?: Partial<ExcelJS.Font>;
    alignment?: Partial<ExcelJS.Alignment>;
  }
) {
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c);
      cell.border = THIN_BORDER;
      if (opts.fill) cell.fill = opts.fill;
      if (opts.font) cell.font = opts.font;
      if (opts.alignment) cell.alignment = opts.alignment;
    }
  }
}

function appendRasonSheet(
  wb: ExcelJS.Workbook,
  rows: RasonObservation[],
  month: number,
  year: number,
  settings: StationSettings,
  includeSignatures = true,
  sheetName = 'RASON'
) {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const bulanTahun = formatBulanTahunUpper(month, year);

  // Baris 1-2: Judul & BULAN
  ws.mergeCells('A1:R1');
  ws.getCell('A1').value = `MONITORING OPERASIONAL RASON ${settings.nama_stasiun}`;
  ws.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF12304A' } };

  ws.mergeCells('T1:AE1');
  ws.getCell('T1').value = `MONITORING BALON RASON ${settings.nama_stasiun}`;
  ws.getCell('T1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF12304A' } };

  ws.mergeCells('A2:R2');
  ws.getCell('A2').value = `BULAN : ${bulanTahun}`;
  ws.getCell('A2').font = { name: 'Calibri', size: 10, bold: true };
  ws.getCell('A2').alignment = { horizontal: 'right' };

  ws.mergeCells('T2:AE2');
  ws.getCell('T2').value = `BULAN : ${bulanTahun}`;
  ws.getCell('T2').font = { name: 'Calibri', size: 10, bold: true };
  ws.getCell('T2').alignment = { horizontal: 'right' };

  // Baris 4-5: Header Harian (A..R = 1..18)
  ws.mergeCells('A4:A5'); ws.getCell('A4').value = 'TGL';
  ws.mergeCells('B4:B5'); ws.getCell('B4').value = 'JAM';
  ws.mergeCells('C4:D4'); ws.getCell('C4').value = 'WAKTU';
  ws.getCell('C5').value = 'TAB/PAB';
  ws.getCell('D5').value = 'TCD/PCD';
  ws.mergeCells('E4:G4'); ws.getCell('E4').value = 'FASILITAS';
  ws.getCell('E5').value = 'B. PUTIH';
  ws.getCell('F5').value = 'TRF';
  ws.getCell('G5').value = 'PARASUT';
  ws.mergeCells('H4:H5'); ws.getCell('H4').value = 'KET';
  ws.mergeCells('I4:I5'); ws.getCell('I4').value = 'TEKANAN';
  ws.mergeCells('J4:K4'); ws.getCell('J4').value = 'SUHU';
  ws.getCell('J5').value = 'BK';
  ws.getCell('K5').value = 'BB';
  ws.mergeCells('L4:L5'); ws.getCell('L4').value = 'RH';
  ws.mergeCells('M4:N4'); ws.getCell('M4').value = 'ANGIN';
  ws.getCell('M5').value = 'ARAH';
  ws.getCell('N5').value = 'KEC';
  ws.mergeCells('O4:Q4'); ws.getCell('O4').value = 'JMLH & JENIS AWAN';
  ws.getCell('O5').value = 'L';
  ws.getCell('P5').value = 'M';
  ws.getCell('Q5').value = 'H';
  ws.mergeCells('R4:R5'); ws.getCell('R4').value = 'PRESENT WEATHER';

  // Kolom S (19) kosong pemisah

  // Baris 4-5: Header Balon RASON (T..AE = 20..31)
  ws.mergeCells('T4:T5'); ws.getCell('T4').value = 'TGL';
  ws.mergeCells('U4:U5'); ws.getCell('U4').value = 'JAM';
  ws.mergeCells('V4:V5'); ws.getCell('V4').value = 'FREK';
  ws.mergeCells('W4:W5'); ws.getCell('W4').value = 'ΔT';
  ws.mergeCells('X4:X5'); ws.getCell('X4').value = 'ΔRH';
  ws.mergeCells('Y4:Y5'); ws.getCell('Y4').value = 'ΔH';
  ws.mergeCells('Z4:Z5'); ws.getCell('Z4').value = 'OPS s/d';
  ws.mergeCells('AA4:AA5'); ws.getCell('AA4').value = 'Press (hpa)';
  ws.mergeCells('AB4:AB5'); ws.getCell('AB4').value = 'KET';
  ws.mergeCells('AC4:AC5'); ws.getCell('AC4').value = 'NO TR';
  ws.mergeCells('AD4:AD5'); ws.getCell('AD4').value = 'FOTO NO TR';
  ws.mergeCells('AE4:AE5'); ws.getCell('AE4').value = 'PETUGAS';

  applyBoxStyle(ws, 4, 1, 5, 18, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });
  applyBoxStyle(ws, 4, 20, 5, 31, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });

  // Urutkan ascending tanggal + jam ('00' sebelum '12')
  const sorted = [...rows].sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
    return a.jam_utc.localeCompare(b.jam_utc);
  });

  const startDataRow = 6;
  sorted.forEach((r, idx) => {
    const rowIdx = startDataRow + idx;
    const tglFmt = formatUtcDateNumeric(r.tanggal);
    ws.getCell(rowIdx, 1).value = tglFmt;
    ws.getCell(rowIdx, 2).value = r.jam_utc;
    ws.getCell(rowIdx, 3).value = r.tab_pab || '';
    ws.getCell(rowIdx, 4).value = r.tcd_pcd || '';
    ws.getCell(rowIdx, 5).value = r.b_putih;
    ws.getCell(rowIdx, 6).value = r.trf;
    ws.getCell(rowIdx, 7).value = r.parasut;
    ws.getCell(rowIdx, 8).value = r.ket_harian || '';
    ws.getCell(rowIdx, 9).value = r.pressure ?? '';
    ws.getCell(rowIdx, 10).value = r.bk ?? '';
    ws.getCell(rowIdx, 11).value = r.bb ?? '';
    ws.getCell(rowIdx, 12).value = r.rh ?? '';
    ws.getCell(rowIdx, 13).value = r.arah_angin ?? '';
    ws.getCell(rowIdx, 14).value = r.kecepatan_angin ?? '';
    ws.getCell(rowIdx, 15).value = r.awan_l || '';
    ws.getCell(rowIdx, 16).value = r.awan_m || '';
    ws.getCell(rowIdx, 17).value = r.awan_h || '';
    ws.getCell(rowIdx, 18).value = r.present_weather || '';

    ws.getCell(rowIdx, 20).value = tglFmt;
    ws.getCell(rowIdx, 21).value = r.jam_utc;
    ws.getCell(rowIdx, 22).value = r.frek ?? '';
    ws.getCell(rowIdx, 23).value = r.delta_t ?? '';
    ws.getCell(rowIdx, 24).value = r.delta_rh ?? '';
    ws.getCell(rowIdx, 25).value = r.delta_h ?? '';
    ws.getCell(rowIdx, 26).value =
      r.ops && /^\d+$/.test(r.ops) ? Number(r.ops) : r.ops || '';
    ws.getCell(rowIdx, 27).value = r.press_akhir ?? '';
    ws.getCell(rowIdx, 28).value = r.keterangan || '';
    ws.getCell(rowIdx, 29).value = r.no_tr || '';
    ws.getCell(rowIdx, 30).value = r.foto_no_tr ? r.foto_no_tr.name : '-';
    ws.getCell(rowIdx, 31).value = r.petugas || '';

    applyBoxStyle(ws, rowIdx, 1, rowIdx, 18, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
    applyBoxStyle(ws, rowIdx, 20, rowIdx, 31, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
  });

  // Merge TGL vertikal untuk tanggal sama
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1].tanggal === sorted[i].tanggal) {
      j++;
    }
    if (j > i) {
      ws.mergeCells(startDataRow + i, 1, startDataRow + j, 1);
      ws.mergeCells(startDataRow + i, 20, startDataRow + j, 20);
    }
    i = j + 1;
  }

  const endDataRow = startDataRow + Math.max(0, sorted.length - 1);
  const totalRow = startDataRow + sorted.length;
  ws.mergeCells(totalRow, 1, totalRow, 4);
  ws.getCell(totalRow, 1).value = 'Pemakaian Alat';
  ws.getCell(totalRow, 5).value =
    sorted.length > 0 ? { formula: `SUM(E${startDataRow}:E${endDataRow})` } : 0;
  ws.getCell(totalRow, 6).value =
    sorted.length > 0 ? { formula: `SUM(F${startDataRow}:F${endDataRow})` } : 0;
  ws.getCell(totalRow, 7).value =
    sorted.length > 0 ? { formula: `SUM(G${startDataRow}:G${endDataRow})` } : 0;
  applyBoxStyle(ws, totalRow, 1, totalRow, 18, {
    fill: SUBTOTAL_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });

  if (includeSignatures) {
    const sigStart = totalRow + 2;
    ws.getCell(sigStart, 2).value = 'Menyetujui,';
    ws.getCell(sigStart + 1, 2).value = settings.ttd_rason.kiri_jabatan;
    ws.getCell(sigStart + 5, 2).value = settings.ttd_rason.kiri_nama;
    ws.getCell(sigStart + 6, 2).value = settings.ttd_rason.kiri_nip;

    ws.getCell(sigStart, 14).value = 'Padang,';
    ws.getCell(sigStart + 1, 14).value = settings.ttd_rason.kanan_jabatan;
    ws.getCell(sigStart + 5, 14).value = settings.ttd_rason.kanan_nama;
    ws.getCell(sigStart + 6, 14).value = settings.ttd_rason.kanan_nip;
  }

  const widths = [
    12, 6, 10, 10, 9, 7, 9, 16, 10, 7, 7, 6, 7, 7, 9, 9, 9, 14, 3,
    12, 6, 11, 8, 8, 8, 10, 11, 8, 11, 14, 24,
  ];
  widths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });
}

function appendPibalSheet(
  wb: ExcelJS.Workbook,
  rows: PibalObservation[],
  month: number,
  year: number,
  settings: StationSettings,
  includeSignatures = true,
  sheetName = 'PIBAL'
) {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const bulanTahun = formatBulanTahunUpper(month, year);

  ws.mergeCells('A1:J1');
  ws.getCell('A1').value = `MONITORING OPERASIONAL PIBAL ${settings.nama_stasiun}`;
  ws.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF12304A' } };

  ws.mergeCells('A2:J2');
  ws.getCell('A2').value = `BULAN : ${bulanTahun}`;
  ws.getCell('A2').font = { name: 'Calibri', size: 10, bold: true };
  ws.getCell('A2').alignment = { horizontal: 'right' };

  ws.mergeCells('A3:A4'); ws.getCell('A3').value = 'TGL';
  ws.mergeCells('B3:B4'); ws.getCell('B3').value = 'JAM';
  ws.mergeCells('C3:D3'); ws.getCell('C3').value = 'FASILITAS (JUMLAH)';
  ws.getCell('C4').value = 'B.MERAH';
  ws.getCell('D4').value = 'LAMPION';
  ws.mergeCells('E3:E4'); ws.getCell('E3').value = 'OPS s/d';
  ws.mergeCells('F3:F4'); ws.getCell('F3').value = 'KET';
  ws.mergeCells('G3:G4'); ws.getCell('G3').value = 'BMKG Soft';
  ws.mergeCells('H3:H4'); ws.getCell('H3').value = 'PETUGAS';
  ws.mergeCells('I3:I4'); ws.getCell('I3').value = 'KET (catatan)';
  ws.mergeCells('J3:J4'); ws.getCell('J3').value = 'No. Urut';

  applyBoxStyle(ws, 3, 1, 4, 10, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });

  const sorted = [...rows].sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
    return a.jam_utc.localeCompare(b.jam_utc);
  });

  const startDataRow = 5;
  sorted.forEach((p, idx) => {
    const rowIdx = startDataRow + idx;
    ws.getCell(rowIdx, 1).value = formatUtcDateNumeric(p.tanggal);
    ws.getCell(rowIdx, 2).value = p.jam_utc;
    ws.getCell(rowIdx, 3).value = p.b_merah;
    ws.getCell(rowIdx, 4).value = p.lampion;
    ws.getCell(rowIdx, 5).value =
      p.ops && /^\d+$/.test(p.ops) ? Number(p.ops) : p.ops || '';
    ws.getCell(rowIdx, 6).value = p.ket_kode || '';
    ws.getCell(rowIdx, 7).value = p.bmkg_soft || '';
    ws.getCell(rowIdx, 8).value = p.petugas || '';
    ws.getCell(rowIdx, 9).value = p.keterangan || '';
    ws.getCell(rowIdx, 10).value = idx + 1;

    applyBoxStyle(ws, rowIdx, 1, rowIdx, 10, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
  });

  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1].tanggal === sorted[i].tanggal) {
      j++;
    }
    if (j > i) {
      ws.mergeCells(startDataRow + i, 1, startDataRow + j, 1);
    }
    i = j + 1;
  }

  const endDataRow = startDataRow + Math.max(0, sorted.length - 1);
  const totalRow = startDataRow + sorted.length;
  ws.mergeCells(totalRow, 1, totalRow, 2);
  ws.getCell(totalRow, 1).value = 'J U M L A H';
  ws.getCell(totalRow, 3).value =
    sorted.length > 0 ? { formula: `SUM(C${startDataRow}:C${endDataRow})` } : 0;
  ws.getCell(totalRow, 4).value =
    sorted.length > 0 ? { formula: `SUM(D${startDataRow}:D${endDataRow})` } : 0;
  applyBoxStyle(ws, totalRow, 1, totalRow, 10, {
    fill: SUBTOTAL_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });

  if (includeSignatures) {
    const sigStart = totalRow + 2;
    ws.getCell(sigStart, 2).value = 'Menyetujui,';
    ws.getCell(sigStart + 1, 2).value = settings.ttd_pibal.kiri_jabatan;
    ws.getCell(sigStart + 5, 2).value = settings.ttd_pibal.kiri_nama;
    ws.getCell(sigStart + 6, 2).value = settings.ttd_pibal.kiri_nip;

    ws.getCell(sigStart, 8).value = 'Padang,';
    ws.getCell(sigStart + 1, 8).value = settings.ttd_pibal.kanan_jabatan;
    ws.getCell(sigStart + 5, 8).value = settings.ttd_pibal.kanan_nama;
    ws.getCell(sigStart + 6, 8).value = settings.ttd_pibal.kanan_nip;
  }

  [12, 7, 10, 10, 10, 9, 11, 16, 24, 9].forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });
}

export async function downloadRasonTemplateExcel(settings: StationSettings) {
  const wb = new ExcelJS.Workbook();
  const sample: RasonObservation[] = [
    {
      id: 'tpl-1',
      tanggal: '2026-11-01',
      jam_utc: '00',
      tab_pab: '23.45.00',
      tcd_pcd: '00.15.00',
      b_putih: 1,
      trf: 1,
      parasut: 1,
      ket_harian: '',
      pressure: 1010.2,
      bk: 25.4,
      bb: 24.1,
      rh: 89,
      arah_angin: 120,
      kecepatan_angin: 4.5,
      awan_l: '2CuSc',
      awan_m: '1Ac',
      awan_h: '/',
      present_weather: '2',
      frek: 403.10024,
      delta_t: 0.12,
      delta_rh: 2.5,
      delta_h: -3.2,
      ops: '94500',
      press_akhir: 12.8,
      keterangan: 'I.P',
      no_tr: '9109901',
      foto_no_tr: null,
      petugas: 'Petugas A/Petugas B',
      status: 'Completed',
      status_data: 'Lengkap',
    },
    {
      id: 'tpl-2',
      tanggal: '2026-11-01',
      jam_utc: '12',
      tab_pab: '11.42.10',
      tcd_pcd: '12.10.25',
      b_putih: 1,
      trf: 1,
      parasut: 1,
      ket_harian: '',
      pressure: 1008.9,
      bk: 28.6,
      bb: 26.2,
      rh: 81,
      arah_angin: 240,
      kecepatan_angin: 6.0,
      awan_l: '3CuSc',
      awan_m: '2As',
      awan_h: '1Ci',
      present_weather: '3',
      frek: 403.15012,
      delta_t: -0.25,
      delta_rh: 3.1,
      delta_h: 4.5,
      ops: '88200',
      press_akhir: 16.4,
      keterangan: 'I.P',
      no_tr: '9109902',
      foto_no_tr: null,
      petugas: 'Petugas B/Petugas C',
      status: 'Completed',
      status_data: 'Lengkap',
    },
  ];
  appendRasonSheet(wb, sample, 11, 2026, settings, false, 'RASON');
  await saveWorkbook(wb, 'template_rason_minangkabau.xlsx');
}

export async function downloadPibalTemplateExcel(settings: StationSettings) {
  const wb = new ExcelJS.Workbook();
  const sample: PibalObservation[] = [
    {
      id: 'tpl-p1',
      tanggal: '2026-11-01',
      jam_utc: '06',
      b_merah: 1,
      lampion: 0,
      ops: '16500',
      ket_kode: 'LIC',
      bmkg_soft: '06.10.00',
      petugas: 'Petugas A',
      keterangan: 'Banyak awan rendah',
      status: 'Completed',
      status_data: 'Lengkap',
    },
    {
      id: 'tpl-p2',
      tanggal: '2026-11-01',
      jam_utc: '18',
      b_merah: 1,
      lampion: 1,
      ops: '21000',
      ket_kode: 'MLC',
      bmkg_soft: '18.08.30',
      petugas: 'Petugas B',
      keterangan: '',
      status: 'Completed',
      status_data: 'Lengkap',
    },
  ];
  appendPibalSheet(wb, sample, 11, 2026, settings, false, 'PIBAL');
  await saveWorkbook(wb, 'template_pibal_minangkabau.xlsx');
}

export async function exportRasonWorkbookExcel(
  rows: RasonObservation[],
  month: number,
  year: number,
  settings: StationSettings,
  filename: string
) {
  const wb = new ExcelJS.Workbook();
  appendRasonSheet(wb, rows, month, year, settings, true, 'RASON');
  await saveWorkbook(wb, filename);
}

export async function exportPibalWorkbookExcel(
  rows: PibalObservation[],
  month: number,
  year: number,
  settings: StationSettings,
  filename: string
) {
  const wb = new ExcelJS.Workbook();
  appendPibalSheet(wb, rows, month, year, settings, true, 'PIBAL');
  await saveWorkbook(wb, filename);
}

export async function exportGabunganWorkbookExcel(
  rasonRows: RasonObservation[],
  pibalRows: PibalObservation[],
  month: number,
  year: number,
  settings: StationSettings,
  filename: string
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Laporan Pibal&Rason', {
    pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const bulanTahun = formatBulanTahunUpper(month, year);

  const writeKop = (colStart: number, colEnd: number, titleLine: string) => {
    ws.mergeCells(1, colStart, 1, colEnd);
    ws.getCell(1, colStart).value = settings.nama_instansi;
    ws.getCell(1, colStart).font = { name: 'Calibri', size: 10, bold: true };
    ws.getCell(1, colStart).alignment = { horizontal: 'center' };

    ws.mergeCells(2, colStart, 2, colEnd);
    ws.getCell(2, colStart).value = settings.nama_stasiun;
    ws.getCell(2, colStart).font = { name: 'Calibri', size: 11, bold: true };
    ws.getCell(2, colStart).alignment = { horizontal: 'center' };

    ws.mergeCells(3, colStart, 3, colEnd);
    ws.getCell(3, colStart).value = `${settings.alamat_stasiun} · ${settings.telepon_fax}`;
    ws.getCell(3, colStart).font = { name: 'Calibri', size: 8 };
    ws.getCell(3, colStart).alignment = { horizontal: 'center' };

    ws.mergeCells(4, colStart, 4, colEnd);
    ws.getCell(4, colStart).value = `${titleLine} — BULAN : ${bulanTahun}`;
    ws.getCell(4, colStart).font = { name: 'Calibri', size: 10, bold: true };
    ws.getCell(4, colStart).alignment = { horizontal: 'center' };
  };

  // BLOK 1: RASON HARIAN (Cols 1..15)
  writeKop(1, 15, 'LAPORAN OPERASIONAL RASON (MONITORING HARIAN)');
  ws.mergeCells('A6:A7'); ws.getCell('A6').value = 'TGL';
  ws.mergeCells('B6:B7'); ws.getCell('B6').value = 'JAM';
  ws.mergeCells('C6:E6'); ws.getCell('C6').value = 'FASILITAS';
  ws.getCell('C7').value = 'B. PUTIH';
  ws.getCell('D7').value = 'TRF';
  ws.getCell('E7').value = 'PARASUT';
  ws.mergeCells('F6:F7'); ws.getCell('F6').value = 'TEKANAN';
  ws.mergeCells('G6:H6'); ws.getCell('G6').value = 'SUHU';
  ws.getCell('G7').value = 'BK';
  ws.getCell('H7').value = 'BB';
  ws.mergeCells('I6:I7'); ws.getCell('I6').value = 'RH';
  ws.mergeCells('J6:K6'); ws.getCell('J6').value = 'ANGIN';
  ws.getCell('J7').value = 'ARAH';
  ws.getCell('K7').value = 'KEC';
  ws.mergeCells('L6:N6'); ws.getCell('L6').value = 'JMLH & JENIS AWAN';
  ws.getCell('L7').value = 'L';
  ws.getCell('M7').value = 'M';
  ws.getCell('N7').value = 'H';
  ws.mergeCells('O6:O7'); ws.getCell('O6').value = 'PRESENT WEATHER';
  applyBoxStyle(ws, 6, 1, 7, 15, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });

  // BLOK 2: RASON BALON (Cols 17..25)
  writeKop(17, 25, 'LAPORAN OPERASIONAL BALON RASON');
  ws.mergeCells(6, 17, 7, 17); ws.getCell(6, 17).value = 'TGL';
  ws.mergeCells(6, 18, 7, 18); ws.getCell(6, 18).value = 'JAM';
  ws.mergeCells(6, 19, 7, 19); ws.getCell(6, 19).value = 'FREK';
  ws.mergeCells(6, 20, 7, 20); ws.getCell(6, 20).value = 'ΔT';
  ws.mergeCells(6, 21, 7, 21); ws.getCell(6, 21).value = 'ΔRH';
  ws.mergeCells(6, 22, 7, 22); ws.getCell(6, 22).value = 'ΔH';
  ws.mergeCells(6, 23, 7, 23); ws.getCell(6, 23).value = 'OPS s/d';
  ws.mergeCells(6, 24, 7, 24); ws.getCell(6, 24).value = 'NO TR';
  ws.mergeCells(6, 25, 7, 25); ws.getCell(6, 25).value = 'KET';
  applyBoxStyle(ws, 6, 17, 7, 25, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });

  // BLOK 3: PIBAL (Cols 27..33)
  writeKop(27, 33, 'LAPORAN OPERASIONAL PIBAL');
  ws.mergeCells(6, 27, 7, 27); ws.getCell(6, 27).value = 'TGL';
  ws.mergeCells(6, 28, 7, 28); ws.getCell(6, 28).value = 'JAM';
  ws.mergeCells(6, 29, 6, 30); ws.getCell(6, 29).value = 'FASILITAS (JUMLAH)';
  ws.getCell(7, 29).value = 'B.MERAH';
  ws.getCell(7, 30).value = 'LAMPION';
  ws.mergeCells(6, 31, 7, 31); ws.getCell(6, 31).value = 'OPS s/d';
  ws.mergeCells(6, 32, 7, 32); ws.getCell(6, 32).value = 'KET PENGAMATAN';
  ws.mergeCells(6, 33, 7, 33); ws.getCell(6, 33).value = 'KET';
  applyBoxStyle(ws, 6, 27, 7, 33, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });

  const sortedR = [...rasonRows].sort((a, b) =>
    a.tanggal !== b.tanggal ? a.tanggal.localeCompare(b.tanggal) : a.jam_utc.localeCompare(b.jam_utc)
  );
  const sortedP = [...pibalRows].sort((a, b) =>
    a.tanggal !== b.tanggal ? a.tanggal.localeCompare(b.tanggal) : a.jam_utc.localeCompare(b.jam_utc)
  );

  const startData = 8;
  sortedR.forEach((r, idx) => {
    const rowIdx = startData + idx;
    const tglFmt = formatUtcDateNumeric(r.tanggal);
    ws.getCell(rowIdx, 1).value = tglFmt;
    ws.getCell(rowIdx, 2).value = r.jam_utc;
    ws.getCell(rowIdx, 3).value = r.b_putih;
    ws.getCell(rowIdx, 4).value = r.trf;
    ws.getCell(rowIdx, 5).value = r.parasut;
    ws.getCell(rowIdx, 6).value = r.pressure ?? '';
    ws.getCell(rowIdx, 7).value = r.bk ?? '';
    ws.getCell(rowIdx, 8).value = r.bb ?? '';
    ws.getCell(rowIdx, 9).value = r.rh ?? '';
    ws.getCell(rowIdx, 10).value = r.arah_angin ?? '';
    ws.getCell(rowIdx, 11).value = r.kecepatan_angin ?? '';
    ws.getCell(rowIdx, 12).value = r.awan_l || '';
    ws.getCell(rowIdx, 13).value = r.awan_m || '';
    ws.getCell(rowIdx, 14).value = r.awan_h || '';
    ws.getCell(rowIdx, 15).value = r.present_weather || '';
    applyBoxStyle(ws, rowIdx, 1, rowIdx, 15, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });

    ws.getCell(rowIdx, 17).value = tglFmt;
    ws.getCell(rowIdx, 18).value = r.jam_utc;
    ws.getCell(rowIdx, 19).value = r.frek ?? '';
    ws.getCell(rowIdx, 20).value = r.delta_t ?? '';
    ws.getCell(rowIdx, 21).value = r.delta_rh ?? '';
    ws.getCell(rowIdx, 22).value = r.delta_h ?? '';
    ws.getCell(rowIdx, 23).value = r.ops && /^\d+$/.test(r.ops) ? Number(r.ops) : r.ops || '';
    ws.getCell(rowIdx, 24).value = r.no_tr || '';
    ws.getCell(rowIdx, 25).value = r.keterangan || '';
    applyBoxStyle(ws, rowIdx, 17, rowIdx, 25, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
  });

  sortedP.forEach((p, idx) => {
    const rowIdx = startData + idx;
    ws.getCell(rowIdx, 27).value = formatUtcDateNumeric(p.tanggal);
    ws.getCell(rowIdx, 28).value = p.jam_utc;
    ws.getCell(rowIdx, 29).value = p.b_merah;
    ws.getCell(rowIdx, 30).value = p.lampion;
    ws.getCell(rowIdx, 31).value = p.ops && /^\d+$/.test(p.ops) ? Number(p.ops) : p.ops || '';
    ws.getCell(rowIdx, 32).value = p.ket_kode || '';
    ws.getCell(rowIdx, 33).value = p.keterangan || '';
    applyBoxStyle(ws, rowIdx, 27, rowIdx, 33, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
  });

  const endR = startData + Math.max(0, sortedR.length - 1);
  const totR = startData + sortedR.length;
  ws.mergeCells(totR, 1, totR, 2);
  ws.getCell(totR, 1).value = 'Pemakaian Alat';
  ws.getCell(totR, 3).value = sortedR.length > 0 ? { formula: `SUM(C${startData}:C${endR})` } : 0;
  ws.getCell(totR, 4).value = sortedR.length > 0 ? { formula: `SUM(D${startData}:D${endR})` } : 0;
  ws.getCell(totR, 5).value = sortedR.length > 0 ? { formula: `SUM(E${startData}:E${endR})` } : 0;
  applyBoxStyle(ws, totR, 1, totR, 15, {
    fill: SUBTOTAL_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });

  const endP = startData + Math.max(0, sortedP.length - 1);
  const totP = startData + sortedP.length;
  ws.mergeCells(totP, 27, totP, 28);
  ws.getCell(totP, 27).value = 'J U M L A H';
  ws.getCell(totP, 29).value = sortedP.length > 0 ? { formula: `SUM(AC${startData}:AC${endP})` } : 0;
  ws.getCell(totP, 30).value = sortedP.length > 0 ? { formula: `SUM(AD${startData}:AD${endP})` } : 0;
  applyBoxStyle(ws, totP, 27, totP, 33, {
    fill: SUBTOTAL_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });

  const sigRow = Math.max(totR, totP) + 2;
  ws.getCell(sigRow, 2).value = settings.ttd_gabungan.kiri_jabatan;
  ws.getCell(sigRow + 4, 2).value = settings.ttd_gabungan.kiri_nama;
  ws.getCell(sigRow + 5, 2).value = settings.ttd_gabungan.kiri_nip;

  ws.getCell(sigRow, 28).value = settings.ttd_gabungan.kanan_jabatan;
  ws.getCell(sigRow + 4, 28).value = settings.ttd_gabungan.kanan_nama;
  ws.getCell(sigRow + 5, 28).value = settings.ttd_gabungan.kanan_nip;

  await saveWorkbook(wb, filename);
}

export async function exportRekapKetinggianExcel(
  rasonRows: RasonObservation[],
  pibalRows: PibalObservation[],
  month: number,
  year: number,
  settings: StationSettings,
  filename: string
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Grafik Ketinggian', {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const bulanTahun = formatBulanTahunUpper(month, year);
  const rasonRekap = computeRekapRason(rasonRows, month, year);
  const pibalRekap = computeRekapPibal(pibalRows, month, year);

  ws.mergeCells('A1:L1');
  ws.getCell('A1').value = `REKAPITULASI KETINGGIAN RASON — ${settings.nama_stasiun}`;
  ws.getCell('A1').font = HEADER_FONT;
  ws.mergeCells('A2:L2');
  ws.getCell('A2').value = `BULAN : ${bulanTahun}`;
  ws.getCell('A2').font = { name: 'Calibri', size: 10, bold: true };

  const rasonHeaders = [
    'TGL',
    'Rasond 00 Z OPS (FT)',
    'Rasond 12 Z OPS (FT)',
    'Jml OPR',
    'Jml TOP',
    'Persen (%)',
    '<100mb',
    '>100mb',
    'Persen (%)',
    '<30mb',
    '>30mb',
    'Persen (%)',
  ];
  rasonHeaders.forEach((h, i) => {
    ws.getCell(4, i + 1).value = h;
  });
  applyBoxStyle(ws, 4, 1, 4, 12, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });

  const rStart = 5;
  rasonRekap.rows.forEach((r, idx) => {
    const rowIdx = rStart + idx;
    ws.getCell(rowIdx, 1).value = r.day;
    ws.getCell(rowIdx, 2).value = r.ops00Num ?? r.ops00;
    ws.getCell(rowIdx, 3).value = r.ops12Num ?? r.ops12;
    ws.getCell(rowIdx, 4).value = r.jumlahOpr;
    ws.getCell(rowIdx, 5).value = r.jumlahTop;
    ws.getCell(rowIdx, 6).value = `${r.persenTop}%`;
    ws.getCell(rowIdx, 7).value = r.lt100mb;
    ws.getCell(rowIdx, 8).value = r.gt100mb;
    ws.getCell(rowIdx, 9).value = `${r.persen100mb}%`;
    ws.getCell(rowIdx, 10).value = r.lt30mb;
    ws.getCell(rowIdx, 11).value = r.gt30mb;
    ws.getCell(rowIdx, 12).value = `${r.persen30mb}%`;
    applyBoxStyle(ws, rowIdx, 1, rowIdx, 12, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
  });

  const rEnd = rStart + rasonRekap.rows.length - 1;
  const rTot = rEnd + 1;
  ws.mergeCells(rTot, 1, rTot, 3);
  ws.getCell(rTot, 1).value = 'JUMLAH / RATA-RATA';
  ws.getCell(rTot, 4).value = { formula: `SUM(D${rStart}:D${rEnd})` };
  ws.getCell(rTot, 5).value = { formula: `SUM(E${rStart}:E${rEnd})` };
  ws.getCell(rTot, 6).value = `${rasonRekap.summary.persenTop}%`;
  ws.getCell(rTot, 7).value = { formula: `SUM(G${rStart}:G${rEnd})` };
  ws.getCell(rTot, 8).value = { formula: `SUM(H${rStart}:H${rEnd})` };
  ws.getCell(rTot, 9).value = `${rasonRekap.summary.persen100mb}%`;
  ws.getCell(rTot, 10).value = { formula: `SUM(J${rStart}:J${rEnd})` };
  ws.getCell(rTot, 11).value = { formula: `SUM(K${rStart}:K${rEnd})` };
  ws.getCell(rTot, 12).value = `${rasonRekap.summary.persen30mb}%`;
  applyBoxStyle(ws, rTot, 1, rTot, 12, {
    fill: SUBTOTAL_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });

  // Tabel PIBAL di kolom N..Y (14..25)
  ws.mergeCells(1, 14, 1, 25);
  ws.getCell(1, 14).value = `REKAPITULASI KETINGGIAN PIBAL — ${settings.nama_stasiun}`;
  ws.getCell(1, 14).font = HEADER_FONT;
  ws.mergeCells(2, 14, 2, 25);
  ws.getCell(2, 14).value = `BULAN : ${bulanTahun}`;
  ws.getCell(2, 14).font = { name: 'Calibri', size: 10, bold: true };

  const pibalHeaders = [
    'TGL',
    'PIBAL 06 Z OPS (FT)',
    'PIBAL 18 Z OPS (FT)',
    'Jml OPR',
    'Jml TOP',
    'Persen (%)',
    '>10000ft',
    '<10000ft',
    'Persen (%)',
    '>19000ft',
    '<19000ft',
    'Persen (%)',
  ];
  pibalHeaders.forEach((h, i) => {
    ws.getCell(4, 14 + i).value = h;
  });
  applyBoxStyle(ws, 4, 14, 4, 25, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });

  pibalRekap.rows.forEach((r, idx) => {
    const rowIdx = rStart + idx;
    ws.getCell(rowIdx, 14).value = r.day;
    ws.getCell(rowIdx, 15).value = r.ops06Num ?? r.ops06;
    ws.getCell(rowIdx, 16).value = r.ops18Num ?? r.ops18;
    ws.getCell(rowIdx, 17).value = r.jumlahOpr;
    ws.getCell(rowIdx, 18).value = r.jumlahTop;
    ws.getCell(rowIdx, 19).value = `${r.persenTop}%`;
    ws.getCell(rowIdx, 20).value = r.gt10000ft;
    ws.getCell(rowIdx, 21).value = r.lt10000ft;
    ws.getCell(rowIdx, 22).value = `${r.persen10000ft}%`;
    ws.getCell(rowIdx, 23).value = r.gt19000ft;
    ws.getCell(rowIdx, 24).value = r.lt19000ft;
    ws.getCell(rowIdx, 25).value = `${r.persen19000ft}%`;
    applyBoxStyle(ws, rowIdx, 14, rowIdx, 25, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
  });

  const pEnd = rStart + pibalRekap.rows.length - 1;
  const pTot = pEnd + 1;
  ws.mergeCells(pTot, 14, pTot, 16);
  ws.getCell(pTot, 14).value = 'JUMLAH / RATA-RATA';
  ws.getCell(pTot, 17).value = { formula: `SUM(Q${rStart}:Q${pEnd})` };
  ws.getCell(pTot, 18).value = { formula: `SUM(R${rStart}:R${pEnd})` };
  ws.getCell(pTot, 19).value = `${pibalRekap.summary.persenTop}%`;
  ws.getCell(pTot, 20).value = { formula: `SUM(T${rStart}:T${pEnd})` };
  ws.getCell(pTot, 21).value = { formula: `SUM(U${rStart}:U${pEnd})` };
  ws.getCell(pTot, 22).value = `${pibalRekap.summary.persen10000ft}%`;
  ws.getCell(pTot, 23).value = { formula: `SUM(W${rStart}:W${pEnd})` };
  ws.getCell(pTot, 24).value = { formula: `SUM(X${rStart}:X${pEnd})` };
  ws.getCell(pTot, 25).value = `${pibalRekap.summary.persen19000ft}%`;
  applyBoxStyle(ws, pTot, 14, pTot, 25, {
    fill: SUBTOTAL_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });

  for (let c = 1; c <= 25; c++) {
    ws.getColumn(c).width = c === 13 ? 3 : 12;
  }

  await saveWorkbook(wb, filename);
}
