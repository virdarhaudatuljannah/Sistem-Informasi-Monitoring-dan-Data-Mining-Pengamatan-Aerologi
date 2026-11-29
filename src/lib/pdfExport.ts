import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface PdfTableSection {
  sectionTitle?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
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
}) {
  const doc = new jsPDF({
    orientation: options.landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // Kop Resmi Gaya BMKG Minangkabau
  doc.setFillColor(234, 244, 255);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(18, 48, 74);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('BADAN METEOROLOGI KLIMATOLOGI DAN GEOFISIKA', 14, 10);

  doc.setFontSize(13);
  doc.text('STASIUN METEOROLOGI KELAS II MINANGKABAU', 14, 16);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Padang Pariaman · Sumatera Barat · Sistem Monitoring Aerologi (UTC)', 14, 22);

  doc.setDrawColor(0, 87, 184);
  doc.setLineWidth(0.7);
  doc.line(14, 28, pageWidth - 14, 28);

  // Judul Laporan
  let cursorY = 36;
  doc.setTextColor(0, 87, 184);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(options.title, 14, cursorY);

  cursorY += 5;
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(9);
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

  cursorY += 3;

  if (options.chartImageDataUrl) {
    const maxImgW = pageWidth - 28;
    const ratio = options.chartAspectRatio && options.chartAspectRatio > 0 ? options.chartAspectRatio : 0.45;
    const imgH = Math.min(95, maxImgW * ratio);
    doc.addImage(options.chartImageDataUrl, 'PNG', 14, cursorY, maxImgW, imgH);
    cursorY += imgH + 6;
  }

  options.sections.forEach((sec) => {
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
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [0, 87, 184],
        textColor: [255, 255, 255],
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

  doc.save(
    options.filename.endsWith('.pdf')
      ? options.filename
      : `${options.filename}.pdf`
  );
}
