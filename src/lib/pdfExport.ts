import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { SignatoryPair, StationSettings } from '@/src/types/aerologi';

export interface PdfTableSection {
  sectionTitle?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  foot?: Array<Array<string | number>>;
}

export function exportBmkgPdf(options: {
  title: string;
  subtitle: string;
  metaLines?: string[];
  chartImageDataUrl?: string;
  chartAspectRatio?: number;
  sections: PdfTableSection[];
  filename: string;
  landscape?: boolean;
  settings?: StationSettings;
  signatory?: SignatoryPair;
}) {
  const doc = new jsPDF({
    orientation: options.landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const s = options.settings;

  // Kop Resmi Gaya BMKG Minangkabau
  doc.setFillColor(234, 244, 255);
  doc.rect(0, 0, pageWidth, 30, 'F');

  doc.setTextColor(18, 48, 74);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(
    s?.nama_instansi || 'BADAN METEOROLOGI, KLIMATOLOGI, DAN GEOFISIKA',
    14,
    9
  );

  doc.setFontSize(12.5);
  doc.text(
    s?.nama_stasiun || 'STASIUN METEOROLOGI KELAS II MINANGKABAU PADANG',
    14,
    15
  );

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(
    s
      ? `${s.alamat_stasiun} · ${s.telepon_fax} · ${s.email_stasiun}`
      : 'Padang Pariaman · Sumatera Barat · Sistem Monitoring Aerologi (UTC)',
    14,
    21
  );

  doc.setDrawColor(0, 87, 184);
  doc.setLineWidth(0.7);
  doc.line(14, 28, pageWidth - 14, 28);

  let cursorY = 36;
  doc.setTextColor(0, 87, 184);
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(options.title, 14, cursorY);

  cursorY += 5;
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(options.subtitle, 14, cursorY);

  if (options.metaLines && options.metaLines.length > 0) {
    cursorY += 5;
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
    if (secIdx > 0 && cursorY > doc.internal.pageSize.getHeight() - 45) {
      doc.addPage();
      cursorY = 16;
    }

    if (sec.sectionTitle) {
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(18, 48, 74);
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
        fontSize: 7,
        cellPadding: 1.6,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [0, 87, 184],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      footStyles: {
        fillColor: [234, 244, 255],
        textColor: [18, 48, 74],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [245, 250, 255],
      },
      margin: { left: 14, right: 14 },
    });

    const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } })
      .lastAutoTable;
    cursorY = (lastTable?.finalY ?? cursorY + 20) + 8;
  });

  if (options.signatory) {
    const sig = options.signatory;
    if (cursorY > doc.internal.pageSize.getHeight() - 38) {
      doc.addPage();
      cursorY = 20;
    }
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);

    const rightX = pageWidth - 85;
    doc.text('Menyetujui,', 14, cursorY);
    doc.text('Padang,', rightX, cursorY);
    cursorY += 4.5;

    doc.setFont('helvetica', 'bold');
    doc.text(sig.kiri_jabatan, 14, cursorY, { maxWidth: 85 });
    doc.text(sig.kanan_jabatan, rightX, cursorY, { maxWidth: 75 });
    cursorY += 18;

    doc.text(sig.kiri_nama, 14, cursorY);
    doc.text(sig.kanan_nama, rightX, cursorY);
    cursorY += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.text(sig.kiri_nip, 14, cursorY);
    doc.text(sig.kanan_nip, rightX, cursorY);
  }

  doc.save(
    options.filename.endsWith('.pdf')
      ? options.filename
      : `${options.filename}.pdf`
  );
}
