import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { RowInput } from 'jspdf-autotable';
import {
  PibalObservation,
  RasonObservation,
  SignatoryPair,
  StationSettings,
  UploadedMedia,
} from '@/src/types/aerologi';
import { formatBulanTahunUpper, formatUtcDateNumeric } from '@/src/lib/utils';

export interface PdfTableSection {
  sectionTitle?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  foot?: RowInput[];
  pageBreakBefore?: boolean;
}

async function loadBmkgLogo(): Promise<HTMLImageElement> {
  const image = new Image();
  const loaded = new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Logo BMKG gagal dimuat untuk PDF.'));
  });
  image.src = '/assets/aistudio/logo_bmkg_resmi_transparan.png';
  if (!image.complete || image.naturalWidth === 0) await loaded;
  return image;
}

function getPdfImageFormat(media: UploadedMedia): 'JPEG' | 'PNG' {
  const type = media.type.toLowerCase();
  if (type === 'image/jpeg' || type === 'image/jpg') return 'JPEG';
  if (type === 'image/png') return 'PNG';
  throw new Error(`Format foto NO TR tidak didukung: ${media.type}`);
}

function drawPdfPhoto(
  doc: jsPDF,
  media: UploadedMedia,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const imageFormat = getPdfImageFormat(media);
  const dimensions = doc.getImageProperties(media.dataUrl);
  const padding = 1;
  const scale = Math.min(
    (width - padding * 2) / dimensions.width,
    (height - padding * 2) / dimensions.height
  );
  const imageWidth = dimensions.width * scale;
  const imageHeight = dimensions.height * scale;
  doc.addImage(
    media.dataUrl,
    imageFormat,
    x + (width - imageWidth) / 2,
    y + (height - imageHeight) / 2,
    imageWidth,
    imageHeight
  );
}

function drawBmkgLetterhead(
  doc: jsPDF,
  logo: HTMLImageElement,
  settings: StationSettings | undefined,
  title: string,
  subtitle: string
) {
  const width = doc.internal.pageSize.getWidth();
  const center = (34 + width - 8) / 2;
  doc.addImage(logo, 'PNG', 9, 4, 21, 21);
  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.text(
    settings?.nama_instansi || 'BADAN METEOROLOGI, KLIMATOLOGI, DAN GEOFISIKA',
    center,
    8,
    { align: 'center' }
  );
  doc.setFontSize(12);
  doc.text(
    settings?.nama_stasiun || 'STASIUN METEOROLOGI KELAS II MINANGKABAU PADANG',
    center,
    14,
    { align: 'center' }
  );
  doc.setFont('times', 'normal');
  doc.setFontSize(7.5);
  const address = settings?.alamat_stasiun || 'Padang Pariaman, Sumatera Barat';
  const contact = [settings?.telepon_fax, settings?.email_stasiun]
    .filter(Boolean)
    .join(' · ');
  doc.text(address, center, 19, { align: 'center', maxWidth: width - 46 });
  doc.text(contact, center, 23, { align: 'center', maxWidth: width - 46 });
  doc.setLineWidth(0.45);
  doc.setDrawColor(0, 0, 0);
  doc.line(8, 27, width - 8, 27);
  doc.setLineWidth(0.15);
  doc.line(8, 28, width - 8, 28);
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.text(title, 8, 34, { maxWidth: width - 100 });
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text(subtitle, width - 8, 34, { align: 'right' });
}

function drawSignatory(
  doc: jsPDF,
  signatory: SignatoryPair,
  y: number,
  landscape: boolean
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y > pageHeight - 38) {
    doc.addPage();
    y = 18;
  }
  const rightX = landscape ? pageWidth - 92 : pageWidth - 82;
  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text('Menyetujui,', 12, y);
  doc.text('Padang,', rightX, y);
  doc.setFont('times', 'bold');
  doc.text(signatory.kiri_jabatan, 12, y + 5, { maxWidth: 78 });
  doc.text(signatory.kanan_jabatan, rightX, y + 5, { maxWidth: 78 });
  doc.text(signatory.kiri_nama, 12, y + 25);
  doc.text(signatory.kanan_nama, rightX, y + 25);
  doc.setFont('times', 'normal');
  doc.setFontSize(8);
  doc.text(signatory.kiri_nip, 12, y + 30);
  doc.text(signatory.kanan_nip, rightX, y + 30);
}

function savePageNumbers(doc: jsPDF) {
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);
    doc.setFont('times', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(0, 0, 0);
    doc.text(
      `Halaman ${page} dari ${pageCount}`,
      doc.internal.pageSize.getWidth() - 8,
      doc.internal.pageSize.getHeight() - 5,
      { align: 'right' }
    );
  }
}

export async function exportRasonBmkgPdf(options: {
  rows: RasonObservation[];
  month: number;
  year: number;
  settings: StationSettings;
  signatory: SignatoryPair;
  filename: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a2' });
  const logo = await loadBmkgLogo();
  const period = formatBulanTahunUpper(options.month, options.year);
  const sorted = [...options.rows].sort((a, b) =>
    a.tanggal !== b.tanggal
      ? a.tanggal.localeCompare(b.tanggal)
      : a.jam_utc.localeCompare(b.jam_utc)
  );
  const isSimulation = sorted.some((row) => row.is_simulasi);
  const reportTitle = isSimulation
    ? 'LAPORAN MONITORING RASON — DATA SIMULASI'
    : 'LAPORAN MONITORING RASON';
  const dateRowCounts = new Map<string, number>();
  sorted.forEach((row) => {
    dateRowCounts.set(row.tanggal, (dateRowCounts.get(row.tanggal) ?? 0) + 1);
  });
  drawBmkgLetterhead(
    doc,
    logo,
    options.settings,
    reportTitle,
    `BULAN : ${period}`
  );
  const dailyTitle = 'MONITORING OPERASIONAL RASON';
  const balloonTitle = 'MONITORING BALON RASON';
  const pageWidth = doc.internal.pageSize.getWidth();
  const tableWidth = 285;
  const tableGap = 6;
  const dailyLeft = 8;
  const balloonLeft = dailyLeft + tableWidth + tableGap;
  const sectionStartY = 44;
  const dailyColumnWidths = [
    10, 8, 18, 18, 14, 12, 16, 24, 16, 14, 14, 12, 15, 12, 12, 12, 12, 46,
  ];
  const balloonColumnWidths = [
    10, 8, 22, 18, 18, 18, 27, 18, 28, 24, 48, 46,
  ];
  doc.setFont('times', 'bold');
  doc.setFontSize(8);
  doc.text(dailyTitle, dailyLeft + tableWidth / 2, 40, { align: 'center' });
  doc.text(
    balloonTitle,
    balloonLeft + tableWidth / 2,
    40,
    { align: 'center' }
  );

  const dailyHead: RowInput[] = [
    [
      { content: 'TGL', rowSpan: 2 },
      { content: 'JAM', rowSpan: 2 },
      { content: 'WAKTU', colSpan: 2 },
      { content: 'FASILITAS', colSpan: 3 },
      { content: 'KET', rowSpan: 2 },
      { content: 'TEKANAN', rowSpan: 2 },
      { content: 'SUHU', colSpan: 2 },
      { content: 'RH', rowSpan: 2 },
      { content: 'ANGIN', colSpan: 2 },
      { content: 'JMLH & JENIS AWAN', colSpan: 3 },
      { content: 'PRESENT WEATHER', rowSpan: 2 },
    ],
    [
      'TAB/PAB',
      'TCD/PCD',
      'B. PUTIH',
      'TRF',
      'PARASUT',
      'BK',
      'BB',
      'ARAH',
      'KEC',
      'L',
      'M',
      'H',
    ],
  ];
  const dailyBody: RowInput[] = sorted.map((r, index) => {
    const isFirstDateRow = index === 0 || sorted[index - 1].tanggal !== r.tanggal;
    return [
      ...(isFirstDateRow
        ? [{ content: formatUtcDateNumeric(r.tanggal), rowSpan: dateRowCounts.get(r.tanggal) ?? 1 }]
        : []),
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
    ];
  });
  const dailyFoot: RowInput[] = [
    [
      { content: 'Pemakaian Alat', colSpan: 4 },
      sorted.reduce((sum, r) => sum + r.b_putih, 0),
      sorted.reduce((sum, r) => sum + r.trf, 0),
      sorted.reduce((sum, r) => sum + r.parasut, 0),
      { content: '', colSpan: 11 },
    ],
  ];

  autoTable(doc, {
    head: dailyHead,
    body: dailyBody,
    foot: dailyFoot,
    startY: sectionStartY,
    tableWidth,
    margin: {
      top: sectionStartY,
      left: dailyLeft,
      right: pageWidth - dailyLeft - tableWidth,
      bottom: 8,
    },
    didDrawPage: (data) => {
      if (data.pageNumber === 1) return;
      drawBmkgLetterhead(
        doc,
        logo,
        options.settings,
        reportTitle,
        `BULAN : ${period}`
      );
      doc.setFont('times', 'bold');
      doc.setFontSize(8);
      doc.text(dailyTitle, dailyLeft + tableWidth / 2, 40, { align: 'center' });
      doc.text(
        balloonTitle,
        balloonLeft + tableWidth / 2,
        40,
        { align: 'center' }
      );
    },
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 4.5,
      cellPadding: 0.45,
      textColor: [0, 0, 0],
      lineColor: [70, 70, 70],
      lineWidth: 0.15,
      overflow: 'ellipsize',
      halign: 'center',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [238, 238, 238],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      fontSize: 4.5,
    },
    footStyles: {
      fillColor: [238, 238, 238],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
    },
    columnStyles: {
      ...Object.fromEntries(
        dailyColumnWidths.map((cellWidth, index) => [index, { cellWidth }])
      ),
    },
  });

  const balloonHead: RowInput[] = [[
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
  ]];
  const balloonBody: RowInput[] = sorted.map((r, index) => {
    const isFirstDateRow = index === 0 || sorted[index - 1].tanggal !== r.tanggal;
    return [
      ...(isFirstDateRow
        ? [{ content: formatUtcDateNumeric(r.tanggal), rowSpan: dateRowCounts.get(r.tanggal) ?? 1 }]
        : []),
      r.jam_utc,
      r.frek ?? '',
      r.delta_t ?? '',
      r.delta_rh ?? '',
      r.delta_h ?? '',
      r.ops || '',
      r.press_akhir ?? '',
      r.keterangan || '',
      r.no_tr || '',
      r.foto_no_tr ? '' : '-',
      r.petugas || '',
    ];
  });
  autoTable(doc, {
    head: balloonHead,
    body: balloonBody,
    startY: sectionStartY,
    tableWidth,
    margin: {
      top: sectionStartY,
      left: balloonLeft,
      right: pageWidth - balloonLeft - tableWidth,
      bottom: 8,
    },
    didDrawPage: (data) => {
      if (data.pageNumber === 1) return;
      drawBmkgLetterhead(
        doc,
        logo,
        options.settings,
        reportTitle,
        `BULAN : ${period}`
      );
      doc.setFont('times', 'bold');
      doc.setFontSize(8);
      doc.text(dailyTitle, dailyLeft + tableWidth / 2, 40, { align: 'center' });
      doc.text(
        balloonTitle,
        balloonLeft + tableWidth / 2,
        40,
        { align: 'center' }
      );
    },
    didParseCell: (data) => {
      if (
        data.section === 'body' &&
        data.column.index === 10 &&
        sorted[data.row.index]?.foto_no_tr
      ) {
        data.cell.styles.minCellHeight = 5;
      }
    },
    didDrawCell: (data) => {
      if (data.section !== 'body' || data.column.index !== 10) return;
      const photo = sorted[data.row.index]?.foto_no_tr;
      if (!photo) return;
      drawPdfPhoto(doc, photo, data.cell.x, data.cell.y, data.cell.width, data.cell.height);
    },
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 4.5,
      cellPadding: 0.45,
      textColor: [0, 0, 0],
      lineColor: [70, 70, 70],
      lineWidth: 0.2,
      overflow: 'ellipsize',
      halign: 'center',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [238, 238, 238],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
    },
    footStyles: {
      fillColor: [238, 238, 238],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
    },
    columnStyles: {
      ...Object.fromEntries(
        balloonColumnWidths.map((cellWidth, index) => [index, { cellWidth }])
      ),
    },
  });
  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? sectionStartY;
  const hasSignatory =
    options.signatory.kiri_nama.trim() || options.signatory.kanan_nama.trim();
  const signatureY = finalY + 4;
  if (hasSignatory) {
    if (signatureY > doc.internal.pageSize.getHeight() - 38) {
      doc.addPage();
      drawBmkgLetterhead(
        doc,
        logo,
        options.settings,
        reportTitle,
        `BULAN : ${period}`
      );
      drawSignatory(doc, options.signatory, 42, true);
    } else {
      drawSignatory(doc, options.signatory, signatureY, true);
    }
  }
  if (doc.getNumberOfPages() !== 1) {
    throw new Error(
      'Laporan RASON tidak muat dalam satu halaman seperti format Juli. Kurangi rentang data atau ukuran foto.'
    );
  }
  savePageNumbers(doc);
  doc.save(options.filename);
}

export async function exportPibalBmkgPdf(options: {
  rows: PibalObservation[];
  month: number;
  year: number;
  settings: StationSettings;
  signatory: SignatoryPair;
  filename: string;
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logo = await loadBmkgLogo();
  const period = formatBulanTahunUpper(options.month, options.year);
  const sorted = [...options.rows].sort((a, b) =>
    a.tanggal !== b.tanggal
      ? a.tanggal.localeCompare(b.tanggal)
      : a.jam_utc.localeCompare(b.jam_utc)
  );
  const isSimulation = sorted.some((row) => row.is_simulasi);
  const dateRowCounts = new Map<string, number>();
  sorted.forEach((row) => {
    dateRowCounts.set(row.tanggal, (dateRowCounts.get(row.tanggal) ?? 0) + 1);
  });
  const head: RowInput[] = [
    [
      { content: 'TGL', rowSpan: 2 },
      { content: 'JAM', rowSpan: 2 },
      { content: 'FASILITAS (JUMLAH)', colSpan: 2 },
      { content: 'OPS s/d', rowSpan: 2 },
      { content: 'KET', rowSpan: 2 },
      { content: 'BMKG Soft', rowSpan: 2 },
      { content: 'PETUGAS', rowSpan: 2 },
      { content: 'KET', rowSpan: 2 },
      { content: '', rowSpan: 2 },
    ],
    ['B.MERAH', 'LAMPION'],
  ];
  const body: RowInput[] = sorted.map((p, index) => {
    const isFirstDateRow = index === 0 || sorted[index - 1].tanggal !== p.tanggal;
    return [
      ...(isFirstDateRow
        ? [{ content: Number(p.tanggal.slice(8, 10)), rowSpan: dateRowCounts.get(p.tanggal) ?? 1 }]
        : []),
      p.jam_utc,
      p.b_merah,
      p.lampion,
      p.ops || '',
      p.ket_kode || '',
      p.bmkg_soft || '',
      p.petugas || '',
      p.keterangan || '',
      index + 1,
    ];
  });
  const foot: RowInput[] = [
    [
      { content: 'J U M L A H', colSpan: 2 },
      sorted.reduce((sum, p) => sum + p.b_merah, 0),
      sorted.reduce((sum, p) => sum + p.lampion, 0),
      { content: '', colSpan: 6 },
    ],
  ];

  drawBmkgLetterhead(
    doc,
    logo,
    options.settings,
    isSimulation
      ? 'MONITORING OPERASIONAL PIBAL — DATA SIMULASI'
      : 'MONITORING OPERASIONAL PIBAL',
    `BULAN : ${period}`
  );
  autoTable(doc, {
    head,
    body,
    foot,
    startY: 37,
    margin: { top: 37, left: 8, right: 8, bottom: 10 },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawBmkgLetterhead(
          doc,
          logo,
          options.settings,
          isSimulation
            ? 'MONITORING OPERASIONAL PIBAL — DATA SIMULASI'
            : 'MONITORING OPERASIONAL PIBAL',
          `BULAN : ${period}`
        );
      }
    },
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 7,
      cellPadding: 1,
      textColor: [0, 0, 0],
      lineColor: [90, 90, 90],
      lineWidth: 0.2,
      overflow: 'linebreak',
      halign: 'center',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [220, 230, 241],
      textColor: [0, 0, 0],
      fontStyle: 'normal',
    },
    footStyles: {
      fillColor: [220, 230, 241],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
    },
    columnStyles: { 8: { cellWidth: 55, halign: 'left' } },
  });
  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 40;
  drawSignatory(doc, options.signatory, finalY + 8, false);
  savePageNumbers(doc);
  doc.save(options.filename);
}

export async function exportGabunganBmkgPdf(options: {
  rasonRows: RasonObservation[];
  pibalRows: PibalObservation[];
  month: number;
  year: number;
  settings: StationSettings;
  signatory: SignatoryPair;
  filename: string;
}) {
  const period = formatBulanTahunUpper(options.month, options.year);
  const rasonRows = [...options.rasonRows].sort((a, b) =>
    a.tanggal !== b.tanggal
      ? a.tanggal.localeCompare(b.tanggal)
      : a.jam_utc.localeCompare(b.jam_utc)
  );
  const isSimulation =
    rasonRows.some((row) => row.is_simulasi) ||
    options.pibalRows.some((row) => row.is_simulasi);
  const reportTitle = isSimulation
    ? 'LAPORAN GABUNGAN RASON DAN PIBAL — DATA SIMULASI'
    : 'LAPORAN GABUNGAN RASON DAN PIBAL';
  const rasonDailyRows = rasonRows.map((row) => [
    formatUtcDateNumeric(row.tanggal),
    row.jam_utc,
    row.tab_pab || '-',
    row.tcd_pcd || '-',
    row.b_putih,
    row.trf,
    row.parasut,
    row.ket_harian || '-',
    row.pressure ?? '-',
    row.bk ?? '-',
    row.bb ?? '-',
    row.rh ?? '-',
    row.arah_angin ?? '-',
    row.kecepatan_angin ?? '-',
    [row.awan_l, row.awan_m, row.awan_h].filter(Boolean).join(' / ') || '-',
    row.present_weather || '-',
  ]);
  const rasonDailyFoot: RowInput[] = [
    [
      { content: 'PEMAKAIAN ALAT', colSpan: 4 },
      rasonRows.reduce((sum, row) => sum + row.b_putih, 0),
      rasonRows.reduce((sum, row) => sum + row.trf, 0),
      rasonRows.reduce((sum, row) => sum + row.parasut, 0),
      { content: '', colSpan: 9 },
    ],
  ];

  const balloonRows = rasonRows.map((row) => [
    formatUtcDateNumeric(row.tanggal),
    row.jam_utc,
    row.frek ?? '-',
    row.delta_t ?? '-',
    row.delta_rh ?? '-',
    row.delta_h ?? '-',
    row.ops || '-',
    row.press_akhir ?? '-',
    row.keterangan || '-',
    row.no_tr || '-',
    row.foto_no_tr?.name || '-',
    row.petugas || '-',
  ]);
  const pibalRows = [...options.pibalRows]
    .sort((a, b) =>
      a.tanggal !== b.tanggal
        ? a.tanggal.localeCompare(b.tanggal)
        : a.jam_utc.localeCompare(b.jam_utc)
    )
    .map((row) => [
      formatUtcDateNumeric(row.tanggal),
      row.jam_utc,
      row.b_merah,
      row.lampion,
      row.ops || '-',
      row.ket_kode || '-',
      row.bmkg_soft || '-',
      row.petugas || '-',
      row.keterangan || '-',
    ]);
  const pibalFoot: RowInput[] = [
    [
      { content: 'JUMLAH', colSpan: 2 },
      options.pibalRows.reduce((sum, row) => sum + row.b_merah, 0),
      options.pibalRows.reduce((sum, row) => sum + row.lampion, 0),
      { content: '', colSpan: 5 },
    ],
  ];

  const sections: PdfTableSection[] = [
    {
      sectionTitle: 'MONITORING OPERASIONAL RASON',
      headers: [
        'TGL',
        'JAM',
        'TAB/PAB',
        'TCD/PCD',
        'B. PUTIH',
        'TRF',
        'PARASUT',
        'KET',
        'TEKANAN',
        'BK',
        'BB',
        'RH',
        'ARAH',
        'KEC',
        'AWAN L/M/H',
        'PRESENT WEATHER',
      ],
      rows: rasonDailyRows,
      foot: rasonDailyFoot,
    },
    {
      sectionTitle: 'MONITORING BALON RASON',
      headers: [
        'TGL',
        'JAM',
        'FREK',
        'ΔT',
        'ΔRH',
        'ΔH',
        'OPS s/d',
        'PRESS AKHIR',
        'KET',
        'NO TR',
        'FOTO NO TR',
        'PETUGAS',
      ],
      rows: balloonRows,
    },
    {
      sectionTitle: 'MONITORING OPERASIONAL PIBAL',
      headers: [
        'TGL',
        'JAM',
        'B. MERAH',
        'LAMPION',
        'OPS s/d',
        'KET PENGAMATAN',
        'BMKG SOFT',
        'PETUGAS',
        'KET',
      ],
      rows: pibalRows,
      foot: pibalFoot,
    },
  ].filter((section) => section.rows.length > 0)
    .map((section, index) => ({ ...section, pageBreakBefore: index > 0 }));

  if (sections.length === 0) {
    throw new Error('Tidak ada data RASON atau PIBAL untuk laporan gabungan.');
  }

  await exportBmkgPdf({
    title: reportTitle,
    subtitle: `${isSimulation ? 'DATA SIMULASI · ' : ''}BULAN : ${period}`,
    sections,
    filename: options.filename,
    landscape: true,
    format: 'a3',
    settings: options.settings,
    signatory: options.signatory,
  });
}

export async function exportBmkgPdf(options: {
  title: string;
  subtitle: string;
  metaLines?: string[];
  chartImageDataUrl?: string;
  chartAspectRatio?: number;
  sections: PdfTableSection[];
  filename: string;
  landscape?: boolean;
  format?: 'a4' | 'a3';
  settings?: StationSettings;
  signatory?: SignatoryPair;
}) {
  const doc = new jsPDF({
    orientation: options.landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: options.format ?? 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const s = options.settings;
  const logo = await loadBmkgLogo();

  drawBmkgLetterhead(doc, logo, s, options.title, options.subtitle);

  let cursorY = 38;
  const letterheadPages = new Set([1]);

  if (options.metaLines && options.metaLines.length > 0) {
    doc.setFontSize(8);
    options.metaLines.forEach((line) => {
      doc.text(line, 14, cursorY);
      cursorY += 4;
    });
  }

  cursorY += 2;

  if (options.chartImageDataUrl) {
    const maxImgW = pageWidth - 28;
    const ratio =
      options.chartAspectRatio && options.chartAspectRatio > 0
        ? options.chartAspectRatio
        : 0.45;
    const imgH = Math.min(95, maxImgW * ratio);
    doc.addImage(options.chartImageDataUrl, 'PNG', 14, cursorY, maxImgW, imgH);
    cursorY += imgH + 6;
  }

  options.sections.forEach((sec, secIdx) => {
    if (
      sec.pageBreakBefore ||
      (secIdx > 0 && cursorY > doc.internal.pageSize.getHeight() - 45)
    ) {
      doc.addPage();
      drawBmkgLetterhead(doc, logo, s, options.title, options.subtitle);
      letterheadPages.add(doc.getCurrentPageInfo().pageNumber);
      cursorY = 38;
    }

    if (sec.sectionTitle) {
      doc.setFontSize(9);
      doc.setFont('times', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text(sec.sectionTitle, 14, cursorY);
      cursorY += 3;
    }

    autoTable(doc, {
      startY: cursorY,
      head: [sec.headers],
      body: sec.rows,
      foot: sec.foot,
      theme: 'grid',
      styles: {
        font: 'times',
        fontSize: 7,
        cellPadding: 1,
        textColor: [0, 0, 0],
        lineColor: [90, 90, 90],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [220, 230, 241],
        textColor: [0, 0, 0],
        fontStyle: 'normal',
      },
      footStyles: {
        fillColor: [220, 230, 241],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
      },
      didDrawPage: (data) => {
        if (letterheadPages.has(data.pageNumber)) return;
        drawBmkgLetterhead(doc, logo, s, options.title, options.subtitle);
        letterheadPages.add(data.pageNumber);
      },
      margin: { top: 38, left: 8, right: 8, bottom: 8 },
    });

    const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } })
      .lastAutoTable;
    cursorY = (lastTable?.finalY ?? cursorY + 20) + 8;
  });

  if (options.signatory) {
    if (cursorY + 40 > doc.internal.pageSize.getHeight() - 8) {
      doc.addPage();
      drawBmkgLetterhead(doc, logo, s, options.title, options.subtitle);
      cursorY = 38;
    }
    drawSignatory(doc, options.signatory, cursorY + 5, Boolean(options.landscape));
  }

  savePageNumbers(doc);
  doc.save(
    options.filename.endsWith('.pdf')
      ? options.filename
      : `${options.filename}.pdf`
  );
}
