import ExcelJS from 'exceljs';
import { computeRekapPibal, computeRekapRason } from '@/src/lib/rekapKetinggian';
import { formatBulanTahunUpper, formatUtcDateNumeric } from '@/src/lib/utils';
import {
  PibalObservation,
  RasonObservation,
  SignatoryPair,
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

function getExcelImageExtension(type: string): 'jpeg' | 'png' {
  const normalizedType = type.toLowerCase();
  if (normalizedType === 'image/jpeg' || normalizedType === 'image/jpg') return 'jpeg';
  if (normalizedType === 'image/png') return 'png';
  throw new Error(`Format foto NO TR tidak didukung: ${type}`);
}

async function loadBmkgLogoDataUrl(): Promise<string> {
  const response = await fetch('/assets/aistudio/logo_bmkg_resmi_transparan.png');
  if (!response.ok) {
    throw new Error('Logo BMKG gagal dimuat untuk workbook.');
  }
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Data logo BMKG tidak dapat dibaca.'));
    };
    reader.onerror = () => reject(new Error('Logo BMKG gagal dibaca.'));
    reader.readAsDataURL(blob);
  });
}

function addExcelLetterhead(
  workbook: ExcelJS.Workbook,
  worksheet: ExcelJS.Worksheet,
  columnCount: number,
  settings: StationSettings,
  title: string,
  period: string,
  logoDataUrl: string
) {
  worksheet.mergeCells(1, 3, 1, columnCount);
  worksheet.mergeCells(2, 3, 2, columnCount);
  worksheet.mergeCells(3, 3, 3, columnCount);
  worksheet.mergeCells(4, 3, 4, columnCount);
  worksheet.mergeCells(5, 1, 5, columnCount);
  worksheet.mergeCells(6, 1, 6, columnCount);

  const headerRows = [
    settings.nama_instansi,
    settings.nama_stasiun,
    settings.alamat_stasiun,
    [settings.telepon_fax, settings.email_stasiun].filter(Boolean).join(' · '),
  ];
  headerRows.forEach((value, index) => {
    const cell = worksheet.getCell(index + 1, 3);
    cell.value = value;
    cell.font = {
      name: 'Times New Roman',
      size: index === 1 ? 12 : index === 0 ? 10 : 9,
      bold: index < 2,
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const titleCell = worksheet.getCell(5, 1);
  titleCell.value = title;
  titleCell.font = { name: 'Times New Roman', size: 12, bold: true };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  const periodCell = worksheet.getCell(6, 1);
  periodCell.value = `BULAN : ${period}`;
  periodCell.font = { name: 'Times New Roman', size: 10, bold: true };
  periodCell.alignment = { horizontal: 'center', vertical: 'middle' };

  [17, 20, 15, 15, 20, 17].forEach((height, index) => {
    worksheet.getRow(index + 1).height = height;
  });
  const logoId = workbook.addImage({
    base64: logoDataUrl,
    extension: 'png',
  });
  worksheet.addImage(logoId, {
    tl: { col: 0, row: 0 },
    ext: { width: 58, height: 58 },
  });
}

function appendRasonSheet(
  wb: ExcelJS.Workbook,
  rows: RasonObservation[],
  month: number,
  year: number,
  settings: StationSettings,
  logoDataUrl: string,
  includeSignatures = true,
  signatory: SignatoryPair = settings.ttd_rason,
) {
  const bulanTahun = formatBulanTahunUpper(month, year);
  const sorted = [...rows].sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
    return a.jam_utc.localeCompare(b.jam_utc);
  });
  const isSimulation = sorted.some((row) => row.is_simulasi);
  const dailyWs = wb.addWorksheet('RASON', {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 66 as ExcelJS.PaperSize, // xlPaperA2; ExcelJS omits A2 from its enum.
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });
  addExcelLetterhead(
    wb,
    dailyWs,
    31,
    settings,
    isSimulation
      ? 'LAPORAN MONITORING RASON — DATA SIMULASI'
      : 'LAPORAN MONITORING RASON',
    bulanTahun,
    logoDataUrl
  );
  dailyWs.mergeCells('A7:R7');
  dailyWs.getCell('A7').value = 'MONITORING OPERASIONAL RASON';
  applyBoxStyle(dailyWs, 7, 1, 7, 18, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  dailyWs.getRow(7).height = 20;
  dailyWs.mergeCells('A8:A9'); dailyWs.getCell('A8').value = 'TGL';
  dailyWs.mergeCells('B8:B9'); dailyWs.getCell('B8').value = 'JAM';
  dailyWs.mergeCells('C8:D8'); dailyWs.getCell('C8').value = 'WAKTU';
  dailyWs.getCell('C9').value = 'TAB/PAB';
  dailyWs.getCell('D9').value = 'TCD/PCD';
  dailyWs.mergeCells('E8:G8'); dailyWs.getCell('E8').value = 'FASILITAS';
  dailyWs.getCell('E9').value = 'B. PUTIH';
  dailyWs.getCell('F9').value = 'TRF';
  dailyWs.getCell('G9').value = 'PARASUT';
  dailyWs.mergeCells('H8:H9'); dailyWs.getCell('H8').value = 'KET';
  dailyWs.mergeCells('I8:I9'); dailyWs.getCell('I8').value = 'TEKANAN';
  dailyWs.mergeCells('J8:K8'); dailyWs.getCell('J8').value = 'SUHU';
  dailyWs.getCell('J9').value = 'BK';
  dailyWs.getCell('K9').value = 'BB';
  dailyWs.mergeCells('L8:L9'); dailyWs.getCell('L8').value = 'RH';
  dailyWs.mergeCells('M8:N8'); dailyWs.getCell('M8').value = 'ANGIN';
  dailyWs.getCell('M9').value = 'ARAH';
  dailyWs.getCell('N9').value = 'KEC';
  dailyWs.mergeCells('O8:Q8'); dailyWs.getCell('O8').value = 'JMLH & JENIS AWAN';
  dailyWs.getCell('O9').value = 'L';
  dailyWs.getCell('P9').value = 'M';
  dailyWs.getCell('Q9').value = 'H';
  dailyWs.mergeCells('R8:R9'); dailyWs.getCell('R8').value = 'PRESENT WEATHER';

  applyBoxStyle(dailyWs, 8, 1, 9, 18, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });
  dailyWs.getRow(8).height = 23;
  dailyWs.getRow(9).height = 23;

  const dailyStartRow = 10;
  sorted.forEach((r, idx) => {
    const rowIdx = dailyStartRow + idx;
    [
      formatUtcDateNumeric(r.tanggal),
      r.jam_utc,
      r.tab_pab || '',
      r.tcd_pcd || '',
      r.b_putih,
      r.trf,
      r.parasut,
      r.ket_harian || '',
      r.pressure ?? '',
      r.bk ?? '',
      r.bb ?? '',
      r.rh ?? '',
      r.arah_angin ?? '',
      r.kecepatan_angin ?? '',
      r.awan_l || '',
      r.awan_m || '',
      r.awan_h || '',
      r.present_weather || '',
    ].forEach((value, index) => {
      dailyWs.getCell(rowIdx, index + 1).value = value;
    });
    applyBoxStyle(dailyWs, rowIdx, 1, rowIdx, 18, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
  });

  let dateIndex = 0;
  while (dateIndex < sorted.length) {
    let lastIndex = dateIndex;
    while (
      lastIndex + 1 < sorted.length &&
      sorted[lastIndex + 1].tanggal === sorted[dateIndex].tanggal
    ) {
      lastIndex++;
    }
    if (lastIndex > dateIndex) {
      dailyWs.mergeCells(dailyStartRow + dateIndex, 1, dailyStartRow + lastIndex, 1);
    }
    dateIndex = lastIndex + 1;
  }

  const dailyTotalRow = dailyStartRow + sorted.length;
  dailyWs.mergeCells(dailyTotalRow, 1, dailyTotalRow, 4);
  dailyWs.getCell(dailyTotalRow, 1).value = 'PEMAKAIAN ALAT';
  ['E', 'F', 'G'].forEach((column, index) => {
    dailyWs.getCell(dailyTotalRow, index + 5).value =
      sorted.length > 0
        ? { formula: `SUM(${column}${dailyStartRow}:${column}${dailyTotalRow - 1})` }
        : 0;
  });
  applyBoxStyle(dailyWs, dailyTotalRow, 1, dailyTotalRow, 18, {
    fill: SUBTOTAL_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  if (
    includeSignatures &&
    (signatory.kiri_nama.trim() || signatory.kanan_nama.trim())
  ) {
    const signatureRow = dailyTotalRow + 2;
    dailyWs.getCell(signatureRow, 2).value = 'Menyetujui,';
    dailyWs.getCell(signatureRow + 1, 2).value = signatory.kiri_jabatan;
    dailyWs.getCell(signatureRow + 5, 2).value = signatory.kiri_nama;
    dailyWs.getCell(signatureRow + 6, 2).value = signatory.kiri_nip;
    dailyWs.getCell(signatureRow, 14).value = 'Padang,';
    dailyWs.getCell(signatureRow + 1, 14).value = signatory.kanan_jabatan;
    dailyWs.getCell(signatureRow + 5, 14).value = signatory.kanan_nama;
    dailyWs.getCell(signatureRow + 6, 14).value = signatory.kanan_nip;
  }
  [
    12, 6, 10, 10, 9, 7, 9, 16, 10, 7, 7, 6, 7, 7, 9, 9, 9, 14,
  ].forEach((width, index) => {
    dailyWs.getColumn(index + 1).width = width;
  });

  const balloonWs = dailyWs;
  balloonWs.mergeCells('T7:AE7');
  balloonWs.getCell('T7').value = 'MONITORING BALON RASON';
  applyBoxStyle(balloonWs, 7, 20, 7, 31, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  balloonWs.getRow(7).height = 20;
  const balloonOffset = 19;
  const balloonHeaders = [
    'TGL',
    'JAM',
    'FREK',
    'ΔT',
    'ΔRH',
    'ΔH',
    'OPS s/d',
    'Press (hpa)',
    'KET',
    'NO TR',
    'FOTO NO TR',
    'PETUGAS',
  ];
  balloonHeaders.forEach((header, index) => {
    const column = balloonOffset + index + 1;
    balloonWs.mergeCells(8, column, 9, column);
    balloonWs.getCell(8, column).value = header;
  });
  applyBoxStyle(balloonWs, 8, balloonOffset + 1, 9, balloonOffset + 12, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });
  balloonWs.getRow(8).height = 23;
  balloonWs.getRow(9).height = 23;
  const balloonStartRow = 10;
  sorted.forEach((r, idx) => {
    const rowIdx = balloonStartRow + idx;
    balloonWs.getCell(rowIdx, balloonOffset + 1).value = formatUtcDateNumeric(r.tanggal);
    balloonWs.getCell(rowIdx, balloonOffset + 2).value = r.jam_utc;
    balloonWs.getCell(rowIdx, balloonOffset + 3).value = r.frek ?? '';
    balloonWs.getCell(rowIdx, balloonOffset + 4).value = r.delta_t ?? '';
    balloonWs.getCell(rowIdx, balloonOffset + 5).value = r.delta_rh ?? '';
    balloonWs.getCell(rowIdx, balloonOffset + 6).value = r.delta_h ?? '';
    balloonWs.getCell(rowIdx, balloonOffset + 7).value =
      r.ops && /^\d+$/.test(r.ops) ? Number(r.ops) : r.ops || '';
    balloonWs.getCell(rowIdx, balloonOffset + 8).value = r.press_akhir ?? '';
    balloonWs.getCell(rowIdx, balloonOffset + 9).value = r.keterangan || '';
    balloonWs.getCell(rowIdx, balloonOffset + 10).value = r.no_tr || '';
    balloonWs.getCell(rowIdx, balloonOffset + 11).value = r.foto_no_tr ? r.foto_no_tr.name : '-';
    balloonWs.getCell(rowIdx, balloonOffset + 12).value = r.petugas || '';
    if (r.foto_no_tr) {
      balloonWs.getCell(rowIdx, balloonOffset + 11).note = r.foto_no_tr.name;
      const imageId = wb.addImage({
        base64: r.foto_no_tr.dataUrl,
        extension: getExcelImageExtension(r.foto_no_tr.type),
      });
      balloonWs.addImage(imageId, {
        tl: { col: balloonOffset + 10, row: rowIdx - 1 },
        ext: { width: 100, height: 22 },
      });
      balloonWs.getRow(rowIdx).height = 18;
    }
    applyBoxStyle(balloonWs, rowIdx, balloonOffset + 1, rowIdx, balloonOffset + 12, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
  });
  dateIndex = 0;
  while (dateIndex < sorted.length) {
    let lastIndex = dateIndex;
    while (
      lastIndex + 1 < sorted.length &&
      sorted[lastIndex + 1].tanggal === sorted[dateIndex].tanggal
    ) {
      lastIndex++;
    }
    if (lastIndex > dateIndex) {
      balloonWs.mergeCells(
        balloonStartRow + dateIndex,
        balloonOffset + 1,
        balloonStartRow + lastIndex,
        balloonOffset + 1
      );
    }
    dateIndex = lastIndex + 1;
  }
  const balloonTotalRow = balloonStartRow + sorted.length;
  balloonWs.mergeCells(
    balloonTotalRow,
    balloonOffset + 1,
    balloonTotalRow,
    balloonOffset + 2
  );
  balloonWs.getCell(balloonTotalRow, balloonOffset + 1).value =
    'JUMLAH PENGAMATAN';
  balloonWs.getCell(balloonTotalRow, balloonOffset + 3).value = sorted.length;
  applyBoxStyle(
    balloonWs,
    balloonTotalRow,
    balloonOffset + 1,
    balloonTotalRow,
    balloonOffset + 12,
    {
    fill: SUBTOTAL_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
    }
  );
  if (
    includeSignatures &&
    (signatory.kiri_nama.trim() || signatory.kanan_nama.trim())
  ) {
    const signatureRow = balloonTotalRow + 2;
    balloonWs.getCell(signatureRow, balloonOffset + 2).value = 'Menyetujui,';
    balloonWs.getCell(signatureRow + 1, balloonOffset + 2).value =
      signatory.kiri_jabatan;
    balloonWs.getCell(signatureRow + 5, balloonOffset + 2).value =
      signatory.kiri_nama;
    balloonWs.getCell(signatureRow + 6, balloonOffset + 2).value =
      signatory.kiri_nip;
    balloonWs.getCell(signatureRow, balloonOffset + 8).value = 'Padang,';
    balloonWs.getCell(signatureRow + 1, balloonOffset + 8).value =
      signatory.kanan_jabatan;
    balloonWs.getCell(signatureRow + 5, balloonOffset + 8).value =
      signatory.kanan_nama;
    balloonWs.getCell(signatureRow + 6, balloonOffset + 8).value =
      signatory.kanan_nip;
  }
  balloonWs.getColumn(19).width = 2;
  [12, 6, 11, 8, 8, 8, 10, 11, 14, 13, 16, 18].forEach((width, index) => {
    balloonWs.getColumn(balloonOffset + index + 1).width = width;
  });
}

function appendPibalSheet(
  wb: ExcelJS.Workbook,
  rows: PibalObservation[],
  month: number,
  year: number,
  settings: StationSettings,
  logoDataUrl: string,
  includeSignatures = true,
  sheetName = 'PIBAL',
  signatory: SignatoryPair = settings.ttd_pibal
) {
  const ws = wb.addWorksheet(sheetName, {
    pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const bulanTahun = formatBulanTahunUpper(month, year);
  const isSimulation = rows.some((row) => row.is_simulasi);
  addExcelLetterhead(
    wb,
    ws,
    10,
    settings,
    isSimulation
      ? 'MONITORING OPERASIONAL PIBAL — DATA SIMULASI'
      : 'MONITORING OPERASIONAL PIBAL',
    bulanTahun,
    logoDataUrl
  );
  ws.mergeCells('A7:J7');
  ws.getCell('A7').value = 'MONITORING OPERASIONAL PIBAL';
  applyBoxStyle(ws, 7, 1, 7, 10, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  ws.getRow(7).height = 20;
  ws.mergeCells('A8:A9'); ws.getCell('A8').value = 'TGL';
  ws.mergeCells('B8:B9'); ws.getCell('B8').value = 'JAM';
  ws.mergeCells('C8:D8'); ws.getCell('C8').value = 'FASILITAS (JUMLAH)';
  ws.getCell('C9').value = 'B.MERAH';
  ws.getCell('D9').value = 'LAMPION';
  ws.mergeCells('E8:E9'); ws.getCell('E8').value = 'OPS s/d';
  ws.mergeCells('F8:F9'); ws.getCell('F8').value = 'KET';
  ws.mergeCells('G8:G9'); ws.getCell('G8').value = 'BMKG Soft';
  ws.mergeCells('H8:H9'); ws.getCell('H8').value = 'PETUGAS';
  ws.mergeCells('I8:I9'); ws.getCell('I8').value = 'KET';
  ws.mergeCells('J8:J9');

  applyBoxStyle(ws, 8, 1, 9, 10, {
    fill: HEADER_FILL,
    font: { name: 'Calibri', size: 12 },
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });

  const sorted = [...rows].sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
    return a.jam_utc.localeCompare(b.jam_utc);
  });

  const startDataRow = 10;
  sorted.forEach((p, idx) => {
    const rowIdx = startDataRow + idx;
    ws.getCell(rowIdx, 1).value = Number(p.tanggal.slice(8, 10));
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
    ws.getCell(sigStart, 1).value = 'Menyetujui,';
    ws.getCell(sigStart, 7).value = 'Padang,';
    ws.getCell(sigStart + 1, 1).value = signatory.kiri_jabatan;
    ws.getCell(sigStart + 1, 7).value = signatory.kanan_jabatan;
    ws.getCell(sigStart + 7, 1).value = signatory.kiri_nama;
    ws.getCell(sigStart + 7, 7).value = signatory.kanan_nama;
    ws.getCell(sigStart + 8, 1).value = `NIP : ${signatory.kiri_nip}`;
    ws.getCell(sigStart + 8, 7).value = `NIP : ${signatory.kanan_nip}`;
  }

  [5, 8, 9, 10, 10, 8, 12, 16, 48, 8].forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });
}

export async function downloadRasonTemplateExcel(settings: StationSettings) {
  const wb = new ExcelJS.Workbook();
  const logoDataUrl = await loadBmkgLogoDataUrl();
  const now = new Date();
  appendRasonSheet(
    wb,
    [],
    now.getUTCMonth() + 1,
    now.getUTCFullYear(),
    settings,
    logoDataUrl,
    false
  );
  await saveWorkbook(wb, 'template_rason_minangkabau.xlsx');
}

export async function downloadPibalTemplateExcel(settings: StationSettings) {
  const wb = new ExcelJS.Workbook();
  const logoDataUrl = await loadBmkgLogoDataUrl();
  const now = new Date();
  appendPibalSheet(
    wb,
    [],
    now.getUTCMonth() + 1,
    now.getUTCFullYear(),
    settings,
    logoDataUrl,
    false,
    'PIBAL'
  );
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
  const logoDataUrl = await loadBmkgLogoDataUrl();
  appendRasonSheet(wb, rows, month, year, settings, logoDataUrl, true);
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
  const logoDataUrl = await loadBmkgLogoDataUrl();
  appendPibalSheet(wb, rows, month, year, settings, logoDataUrl, true, 'PIBAL');
  await saveWorkbook(wb, filename);
}

export async function exportGabunganWorkbookExcelLegacy(
  rasonRows: RasonObservation[],
  pibalRows: PibalObservation[],
  month: number,
  year: number,
  settings: StationSettings,
  filename: string
) {
  const wb = new ExcelJS.Workbook();
  const logoDataUrl = await loadBmkgLogoDataUrl();
  const ws = wb.addWorksheet('Laporan Pibal&Rason', {
    pageSetup: {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });

  const bulanTahun = formatBulanTahunUpper(month, year);
  const periodLabel =
    rasonRows.some((row) => row.is_simulasi) ||
    pibalRows.some((row) => row.is_simulasi)
      ? `${bulanTahun} — DATA SIMULASI`
      : bulanTahun;
  const logoId = wb.addImage({ base64: logoDataUrl, extension: 'png' });
  ws.addImage(logoId, {
    tl: { col: 0, row: 0 },
    ext: { width: 32, height: 32 },
  });
  const writeLetterhead = (firstColumn: number, lastColumn: number) => {
    const lines = [
      settings.nama_instansi,
      settings.nama_stasiun,
      settings.alamat_stasiun,
      `${settings.lokasi} ${settings.kode_wmo ? `· WMO ${settings.kode_wmo}` : ''}`.trim(),
      settings.telepon_fax,
      `Email : ${settings.email_stasiun}`,
    ];
    lines.forEach((value, index) => {
      const row = index + 1;
      ws.mergeCells(row, firstColumn, row, lastColumn);
      const cell = ws.getCell(row, firstColumn);
      cell.value = value;
      cell.font = {
        name: 'Arial',
        size: row === 1 ? 10 : row === 2 ? 11 : 9,
        bold: row <= 2,
      };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
  };
  writeLetterhead(2, 16);
  writeLetterhead(20, 27);
  writeLetterhead(31, 36);

  ws.mergeCells('H7:K7');
  ws.getCell('H7').value = `BULAN : ${periodLabel}`;
  ws.mergeCells('U7:AA7');
  ws.getCell('U7').value = `BULAN : ${periodLabel}`;
  ws.mergeCells('AF7:AJ7');
  ws.getCell('AF7').value = `BULAN : ${periodLabel}`;
  ws.mergeCells('AF8:AJ8');
  ws.getCell('AF8').value = 'PIBAL';
  [ws.getCell('H7'), ws.getCell('U7'), ws.getCell('AF7'), ws.getCell('AF8')].forEach((cell) => {
    cell.font = { name: 'Arial', size: 9, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  ws.mergeCells('C9:E9'); ws.getCell('C9').value = 'FASILITAS';
  ws.mergeCells('G9:H9'); ws.getCell('G9').value = 'SUHU';
  ws.mergeCells('J9:K9'); ws.getCell('J9').value = 'ANGIN';
  ws.mergeCells('L9:N9'); ws.getCell('L9').value = 'JMLH & JENIS AWAN';
  ws.getCell('A9').value = 'TGL';
  ws.getCell('B9').value = 'JAM';
  ws.getCell('F9').value = 'TEKANAN';
  ws.getCell('I9').value = 'RH';
  ws.getCell('O9').value = 'PRESENT WEATHER';
  ws.getCell('P9').value = 'KET';
  ws.getCell('C10').value = 'B. PUTIH';
  ws.getCell('D10').value = 'TRF';
  ws.getCell('E10').value = 'PARASUT';
  ws.getCell('G10').value = 'BK';
  ws.getCell('H10').value = 'BB';
  ws.getCell('J10').value = 'ARAH';
  ws.getCell('K10').value = 'KEC';
  ws.getCell('L10').value = 'L';
  ws.getCell('M10').value = 'M';
  ws.getCell('N10').value = 'H';
  [1, 2, 6, 9, 15, 16].forEach((column) => {
    ws.mergeCells(9, column, 10, column);
  });

  ws.getCell('S9').value = 'TGL';
  ws.getCell('T9').value = 'JAM';
  ws.getCell('U9').value = 'FREK';
  ws.getCell('V9').value = 'ΔT';
  ws.getCell('W9').value = 'ΔRH';
  ws.getCell('X9').value = 'ΔH';
  ws.getCell('Y9').value = 'OPS s/d';
  ws.getCell('Z9').value = 'NO TR';
  ws.getCell('AA9').value = 'KET';
  [19, 20, 21, 22, 23, 24, 25, 26, 27].forEach((column) => {
    ws.mergeCells(9, column, 10, column);
  });

  ws.mergeCells('AF9:AG9');
  ws.getCell('AD9').value = 'TGL';
  ws.getCell('AE9').value = 'JAM';
  ws.getCell('AH9').value = 'OPS s/d';
  ws.getCell('AI9').value = 'KET PENGAMATAN';
  ws.getCell('AJ9').value = 'KET';
  [30, 31, 34, 35, 36].forEach((column) => {
    ws.mergeCells(9, column, 10, column);
  });
  ws.getCell('AF10').value = 'B.MERAH';
  ws.getCell('AG10').value = 'LAMPION';

  applyBoxStyle(ws, 9, 1, 10, 16, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });
  applyBoxStyle(ws, 9, 19, 10, 27, {
    fill: HEADER_FILL,
    font: HEADER_FONT,
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });
  applyBoxStyle(ws, 9, 30, 10, 36, {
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
  const rasonByDateAndHour = new Map(
    sortedR.map((row) => [`${row.tanggal}:${row.jam_utc}`, row])
  );
  const pibalByDateAndHour = new Map(
    sortedP.map((row) => [`${row.tanggal}:${row.jam_utc}`, row])
  );
  const days = Array.from(
    new Set([...sortedR.map((row) => row.tanggal), ...sortedP.map((row) => row.tanggal)])
  ).sort();
  const combinedRows = days.flatMap((date) =>
    (['00', '12'] as const)
      .map((rasonHour) => ({
        date,
        rason: rasonByDateAndHour.get(`${date}:${rasonHour}`),
        pibal: pibalByDateAndHour.get(
          `${date}:${rasonHour === '00' ? '06' : '18'}`
        ),
      }))
      .filter((entry) => entry.rason || entry.pibal)
  );

  const startData = 11;
  combinedRows.forEach(({ date, rason, pibal }, index) => {
    const row = startData + index;
    const day = Number(date.slice(8, 10));
    if (rason) {
      const values = [
        day,
        rason.jam_utc,
        rason.b_putih,
        rason.trf,
        rason.parasut,
        rason.pressure ?? '',
        rason.bk ?? '',
        rason.bb ?? '',
        rason.rh ?? '',
        rason.arah_angin ?? '',
        rason.kecepatan_angin ?? '',
        rason.awan_l || '',
        rason.awan_m || '',
        rason.awan_h || '',
        rason.present_weather || '',
        rason.ket_harian || '',
      ];
      values.forEach((value, col) => {
        ws.getCell(row, col + 1).value = value;
      });
      const balloonValues = [
        day,
        rason.jam_utc,
        rason.frek ?? '',
        rason.delta_t ?? '',
        rason.delta_rh ?? '',
        rason.delta_h ?? '',
        rason.ops && /^\d+$/.test(rason.ops) ? Number(rason.ops) : rason.ops || '',
        rason.no_tr || '',
        rason.keterangan || '',
      ];
      balloonValues.forEach((value, index) => {
        ws.getCell(row, index + 19).value = value;
      });
    }
    if (pibal) {
      const values = [
        day,
        pibal.jam_utc,
        pibal.b_merah,
        pibal.lampion,
        pibal.ops && /^\d+$/.test(pibal.ops) ? Number(pibal.ops) : pibal.ops || '',
        pibal.ket_kode || '',
        pibal.keterangan || '',
      ];
      values.forEach((value, col) => {
        ws.getCell(row, col + 30).value = value;
      });
    }
    applyBoxStyle(ws, row, 1, row, 16, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
    applyBoxStyle(ws, row, 19, row, 27, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
    applyBoxStyle(ws, row, 30, row, 36, {
      font: BODY_FONT,
      alignment: { horizontal: 'center', vertical: 'middle' },
    });
  });

  let dateStart = 0;
  while (dateStart < combinedRows.length) {
    let dateEnd = dateStart;
    while (
      dateEnd + 1 < combinedRows.length &&
      combinedRows[dateEnd + 1].date === combinedRows[dateStart].date
    ) {
      dateEnd++;
    }
    if (dateEnd > dateStart) {
      [1, 19, 30].forEach((column) => {
        ws.mergeCells(startData + dateStart, column, startData + dateEnd, column);
      });
    }
    dateStart = dateEnd + 1;
  }

  const signatureRow = startData + combinedRows.length + 1;
  const signatory = settings.ttd_gabungan;
  [
    { start: 3, end: 15 },
    { start: 19, end: 27 },
    { start: 30, end: 36 },
  ].forEach(({ start, end }) => {
    ws.getCell(signatureRow, start).value = 'Menyetujui,';
    ws.getCell(signatureRow + 1, start).value = signatory.kiri_jabatan;
    ws.getCell(signatureRow + 5, start).value = signatory.kiri_nama;
    ws.getCell(signatureRow + 6, start).value = `NIP : ${signatory.kiri_nip}`;
    ws.getCell(signatureRow, end).value = 'Padang,';
    ws.getCell(signatureRow + 1, end).value = signatory.kanan_jabatan;
    ws.getCell(signatureRow + 5, end).value = signatory.kanan_nama;
    ws.getCell(signatureRow + 6, end).value = `NIP : ${signatory.kanan_nip}`;
  });

  const widths = [
    5, 6, 8, 7, 8, 8, 6, 6, 6, 6, 6, 7, 7, 7, 9, 18, 2, 2,
    5, 6, 9, 7, 7, 7, 9, 9, 8, 2, 2, 5, 6, 8, 8, 9, 14, 18,
  ];
  widths.forEach((width, index) => {
    ws.getColumn(index + 1).width = width;
  });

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
  if (rasonRows.length === 0 && pibalRows.length === 0) {
    throw new Error('Tidak ada data RASON atau PIBAL untuk laporan gabungan.');
  }
  const wb = new ExcelJS.Workbook();
  const logoDataUrl = await loadBmkgLogoDataUrl();
  if (rasonRows.length > 0) {
    appendRasonSheet(
      wb,
      rasonRows,
      month,
      year,
      settings,
      logoDataUrl,
      true,
      settings.ttd_gabungan
    );
  }
  if (pibalRows.length > 0) {
    appendPibalSheet(
      wb,
      pibalRows,
      month,
      year,
      settings,
      logoDataUrl,
      true,
      'PIBAL',
      settings.ttd_gabungan
    );
  }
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
  wb.creator = settings.nama_stasiun;
  const isSimulation =
    rasonRows.some((row) => row.is_simulasi) ||
    pibalRows.some((row) => row.is_simulasi);
  const rasonRekap = computeRekapRason(rasonRows, month, year);
  const pibalRekap = computeRekapPibal(pibalRows, month, year);
  const rasonHeaders = [
    'TGL',
    'Rasond Jam 00 Z OPS s/d (FT)',
    'Rasond Jam 12 Z OPS s/d (FT)',
    'Jumlah OPR',
    'Jumlah TOP',
    'Persen',
    'Jumlah <100mb',
    'Jumlah >100mb',
    'Persen',
    'Jumlah <30mb',
    'Jumlah >30mb',
    'Persen',
  ];
  const pibalHeaders = [
    'TGL',
    'Pibal Jam 06 Z OPS s/d (FT)',
    'Pibal Jam 18 Z OPS s/d (FT)',
    'Jumlah OPR',
    'Jumlah TOP',
    'Persen',
    'Jumlah >10000ft',
    'Jumlah <10000ft',
    'Persen',
    'Jumlah >19000ft',
    'Jumlah <19000ft',
    'Persen',
  ];

  const appendSheet = (
    name: string,
    headers: string[],
    rows: Array<Array<string | number | null>>
  ) => {
    const ws = wb.addWorksheet(name, {
      pageSetup: {
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });
    const headerRow = isSimulation ? 2 : 1;
    if (isSimulation) {
      ws.mergeCells('A1:L1');
      ws.getCell('A1').value = 'DATA SIMULASI — BUKAN DATA OPERASIONAL';
      applyBoxStyle(ws, 1, 1, 1, 12, {
        fill: SUBTOTAL_FILL,
        font: HEADER_FONT,
        alignment: { horizontal: 'center', vertical: 'middle' },
      });
    }
    ws.addRow(headers);
    applyBoxStyle(ws, headerRow, 1, headerRow, 12, {
      fill: HEADER_FILL,
      font: HEADER_FONT,
      alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
    });
    ws.getRow(headerRow).height = 36;
    rows.forEach((row, index) => {
      const excelRow = ws.addRow(row);
      const rowNumber = headerRow + index + 1;
      applyBoxStyle(ws, rowNumber, 1, rowNumber, 12, {
        font: BODY_FONT,
        alignment: { horizontal: 'center', vertical: 'middle' },
      });
      if (index === 0) {
        excelRow.eachCell((cell) => {
          cell.fill = SUBTOTAL_FILL;
          cell.font = HEADER_FONT;
        });
      }
    });
    const widths = [6, 20, 20, 12, 12, 10, 14, 14, 10, 14, 14, 10];
    widths.forEach((width, index) => {
      ws.getColumn(index + 1).width = width;
    });
    ws.views = [{ state: 'frozen', ySplit: headerRow }];
  };

  appendSheet(
    'Grafik Ketinggian',
    rasonHeaders,
    rasonRekap.rows.map((row, index) => [
      row.day,
      row.ops00Num,
      row.ops12Num,
      index === 0 ? rasonRekap.summary.jumlahOpr : null,
      index === 0 ? rasonRekap.summary.jumlahTop : null,
      index === 0 ? rasonRekap.summary.persenTop : null,
      index === 0 ? rasonRekap.summary.lt100mb : null,
      index === 0 ? rasonRekap.summary.gt100mb : null,
      index === 0 ? rasonRekap.summary.persen100mb : null,
      index === 0 ? rasonRekap.summary.lt30mb : null,
      index === 0 ? rasonRekap.summary.gt30mb : null,
      index === 0 ? rasonRekap.summary.persen30mb : null,
    ])
  );
  appendSheet(
    'Rekap Ketinggian PIBAL',
    pibalHeaders,
    pibalRekap.rows.map((row, index) => [
      row.day,
      row.ops06Num,
      row.ops18Num,
      index === 0 ? pibalRekap.summary.jumlahOpr : null,
      index === 0 ? pibalRekap.summary.jumlahTop : null,
      index === 0 ? pibalRekap.summary.persenTop : null,
      index === 0 ? pibalRekap.summary.gt10000ft : null,
      index === 0 ? pibalRekap.summary.lt10000ft : null,
      index === 0 ? pibalRekap.summary.persen10000ft : null,
      index === 0 ? pibalRekap.summary.gt19000ft : null,
      index === 0 ? pibalRekap.summary.lt19000ft : null,
      index === 0 ? pibalRekap.summary.persen19000ft : null,
    ])
  );

  await saveWorkbook(wb, filename);
}
