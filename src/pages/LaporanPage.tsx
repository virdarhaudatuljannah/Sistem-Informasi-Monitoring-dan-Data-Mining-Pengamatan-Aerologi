import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { BmkgLogo } from '@/src/components/brand/BmkgLogo';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { Input, Label, SelectNative } from '@/src/components/ui/input';
import { EmptyState, Skeleton, StatusBadge } from '@/src/components/ui/status-badge';
import {
  exportGabunganWorkbookExcel,
  exportPibalWorkbookExcel,
  exportRasonWorkbookExcel,
} from '@/src/lib/excelExport';
import {
  exportBmkgPdf,
  exportGabunganBmkgPdf,
  exportPibalBmkgPdf,
  exportRasonBmkgPdf,
} from '@/src/lib/pdfExport';
import {
  BULAN_ID,
  cn,
  exportToExcel,
  formatBulanTahunUpper,
  formatJamUtcBadge,
  formatUtcDateIndo,
  formatUtcDateNumeric,
  formatUtcIsoToDisplay,
  getTodayUtcDateString,
} from '@/src/lib/utils';
import { miningService } from '@/src/services/miningService';
import { pibalService } from '@/src/services/pibalService';
import { rasonService } from '@/src/services/rasonService';
import { settingsService } from '@/src/services/settingsService';
import {
  ObservationStatus,
  PibalObservation,
  RasonObservation,
  SignatoryPair,
  StationSettings,
} from '@/src/types/aerologi';

export type LaporanMode = 'rason' | 'pibal' | 'gabungan' | 'data-mining';
type GabunganBlock = 'ALL' | 'RASON_HARIAN' | 'RASON_BALON' | 'PIBAL';

const MODE_META: Record<LaporanMode, { title: string; subtitle: string }> = {
  rason: {
    title: 'LAPORAN MONITORING OPERASIONAL RASON',
    subtitle:
      'Format Lembar Kerja RASON (Monitoring Harian & Monitoring Balon RASON — 00 & 12 UTC)',
  },
  pibal: {
    title: 'LAPORAN MONITORING OPERASIONAL PIBAL',
    subtitle: 'Format Lembar Kerja PIBAL (Balon Pilot — 06 & 18 UTC)',
  },
  gabungan: {
    title: 'LAPORAN GABUNGAN PIBAL & RASON',
    subtitle: 'Format 3 Blok: RASON Harian, RASON Balon, dan PIBAL',
  },
  'data-mining': {
    title: 'LAPORAN ANALISIS DATA MINING (K-MEANS CLUSTERING RASON)',
    subtitle: 'Ringkasan Preprocessing, Parameter Clustering, dan Profil Cluster',
  },
};

function KopHeader({
  settings,
  reportTitle,
  bulanTahun,
  compact = false,
}: {
  settings: StationSettings | null;
  reportTitle: string;
  bulanTahun: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div className="border-b border-black pb-1 text-center font-serif text-[10px] font-bold uppercase text-black">
        {reportTitle}
      </div>
    );
  }

  return (
    <div className="space-y-2 border-b-4 border-double border-black pb-2 font-serif text-black">
      <div className="grid grid-cols-[64px_1fr_64px] items-center gap-2">
        <BmkgLogo className="h-14 w-14 rounded-none border-0 p-0" />
        <div className="text-center">
          <p className="text-[11px] font-bold uppercase tracking-wide">
            {settings?.nama_instansi ||
              'BADAN METEOROLOGI, KLIMATOLOGI, DAN GEOFISIKA'}
          </p>
          <p className="text-[14px] font-extrabold uppercase tracking-wide">
            {settings?.nama_stasiun ||
              'STASIUN METEOROLOGI KELAS II MINANGKABAU PADANG'}
          </p>
          <p className="text-[10px]">
            {settings?.alamat_stasiun || 'Padang Pariaman, Sumatera Barat'}
          </p>
          <p className="text-[10px]">
            {[settings?.telepon_fax, settings?.email_stasiun]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div aria-hidden="true" />
      </div>
      <div className="border-t border-black pt-1 text-center">
        <p className="text-xs font-extrabold uppercase">
          {reportTitle}
        </p>
        <p className="text-[11px] font-bold">
          BULAN : {bulanTahun}
        </p>
      </div>
    </div>
  );
}

function SignatoryFooter({ pair }: { pair: SignatoryPair }) {
  return (
    <div className="grid grid-cols-2 gap-8 pt-6 text-xs text-[#1E293B] print-rason-signature">
      <div className="space-y-14">
        <div>
          <p>Menyetujui,</p>
          <p className="font-bold">{pair.kiri_jabatan}</p>
        </div>
        <div>
          <p className="font-bold underline">{pair.kiri_nama}</p>
          <p className="font-mono text-[11px] text-[#475569]">{pair.kiri_nip}</p>
        </div>
      </div>
      <div className="space-y-14 pl-8 sm:pl-20">
        <div>
          <p>Padang,</p>
          <p className="font-bold">{pair.kanan_jabatan}</p>
        </div>
        <div>
          <p className="font-bold underline">{pair.kanan_nama}</p>
          <p className="font-mono text-[11px] text-[#475569]">{pair.kanan_nip}</p>
        </div>
      </div>
    </div>
  );
}

export function LaporanPage({ mode }: { mode: LaporanMode }) {
  const todayParts = getTodayUtcDateString().split('-').map(Number);

  const [rasonList, setRasonList] = useState<RasonObservation[]>([]);
  const [pibalList, setPibalList] = useState<PibalObservation[]>([]);
  const [settings, setSettings] = useState<StationSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedMonth, setSelectedMonth] = useState<number>(
    todayParts[1] || new Date().getUTCMonth() + 1
  );
  const [selectedYear, setSelectedYear] = useState<number>(
    todayParts[0] || new Date().getUTCFullYear()
  );
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [jamFilter, setJamFilter] = useState<string>('ALL');
  const [petugasFilter, setPetugasFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ObservationStatus>('ALL');
  const [gabunganBlock, setGabunganBlock] = useState<GabunganBlock>('ALL');

  const miningState = miningService.getWorkspace();

  useEffect(() => {
    setJamFilter('ALL');
    setPetugasFilter('ALL');
    setStatusFilter('ALL');
    setStartDate('');
    setEndDate('');
    setGabunganBlock('ALL');
  }, [mode]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      rasonService.list(),
      pibalService.list(),
      settingsService.get(),
    ])
      .then(([r, p, st]) => {
        if (cancelled) return;
        setRasonList(r);
        setPibalList(p);
        setSettings(st);
      })
      .catch((error: unknown) => {
        const message =
          error instanceof Error ? error.message : 'Kesalahan tidak diketahui.';
        toast.error(`Gagal memuat data laporan: ${message}`);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([new Date().getUTCFullYear()]);
    rasonList.forEach((r) => yrs.add(Number(r.tanggal.slice(0, 4))));
    pibalList.forEach((p) => yrs.add(Number(p.tanggal.slice(0, 4))));
    return Array.from(yrs).filter(Boolean).sort((a, b) => a - b);
  }, [rasonList, pibalList]);

  const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const bulanTahun = formatBulanTahunUpper(selectedMonth, selectedYear);

  const petugasList = useMemo(() => {
    const set = new Set<string>();
    if (mode !== 'pibal') rasonList.forEach((r) => r.petugas && set.add(r.petugas));
    if (mode !== 'rason') pibalList.forEach((p) => p.petugas && set.add(p.petugas));
    return Array.from(set).sort();
  }, [mode, rasonList, pibalList]);

  const filteredRason = useMemo(() => {
    return rasonList
      .filter((r) => {
        if (!r.tanggal.startsWith(monthPrefix)) return false;
        if (startDate && r.tanggal < startDate) return false;
        if (endDate && r.tanggal > endDate) return false;
        if (jamFilter !== 'ALL' && r.jam_utc !== jamFilter) return false;
        if (petugasFilter !== 'ALL' && r.petugas !== petugasFilter) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) =>
        a.tanggal !== b.tanggal
          ? a.tanggal.localeCompare(b.tanggal)
          : a.jam_utc.localeCompare(b.jam_utc)
      );
  }, [rasonList, monthPrefix, startDate, endDate, jamFilter, petugasFilter, statusFilter]);

  const rasonDateGroups = useMemo(() => {
    const groups: Array<{ tanggal: string; rows: RasonObservation[] }> = [];
    filteredRason.forEach((row) => {
      const lastGroup = groups[groups.length - 1];
      if (lastGroup?.tanggal === row.tanggal) {
        lastGroup.rows.push(row);
      } else {
        groups.push({ tanggal: row.tanggal, rows: [row] });
      }
    });
    return groups;
  }, [filteredRason]);

  const filteredPibal = useMemo(() => {
    return pibalList
      .filter((p) => {
        if (!p.tanggal.startsWith(monthPrefix)) return false;
        if (startDate && p.tanggal < startDate) return false;
        if (endDate && p.tanggal > endDate) return false;
        if (jamFilter !== 'ALL' && p.jam_utc !== jamFilter) return false;
        if (petugasFilter !== 'ALL' && p.petugas !== petugasFilter) return false;
        if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) =>
        a.tanggal !== b.tanggal
          ? a.tanggal.localeCompare(b.tanggal)
          : a.jam_utc.localeCompare(b.jam_utc)
      );
  }, [pibalList, monthPrefix, startDate, endDate, jamFilter, petugasFilter, statusFilter]);

  const simulationActive =
    rasonList.some((row) => row.is_simulasi) ||
    pibalList.some((row) => row.is_simulasi);

  const pibalDateGroups = useMemo(() => {
    const groups: Array<{ tanggal: string; rows: PibalObservation[] }> = [];
    filteredPibal.forEach((row) => {
      const lastGroup = groups[groups.length - 1];
      if (lastGroup?.tanggal === row.tanggal) {
        lastGroup.rows.push(row);
      } else {
        groups.push({ tanggal: row.tanggal, rows: [row] });
      }
    });
    return groups;
  }, [filteredPibal]);

  const rasonAlatTotals = useMemo(
    () =>
      filteredRason.reduce(
        (acc, r) => ({
          b_putih: acc.b_putih + r.b_putih,
          trf: acc.trf + r.trf,
          parasut: acc.parasut + r.parasut,
        }),
        { b_putih: 0, trf: 0, parasut: 0 }
      ),
    [filteredRason]
  );

  const pibalTotals = useMemo(
    () =>
      filteredPibal.reduce(
        (acc, p) => ({
          b_merah: acc.b_merah + p.b_merah,
          lampion: acc.lampion + p.lampion,
        }),
        { b_merah: 0, lampion: 0 }
      ),
    [filteredPibal]
  );

  const isEmpty =
    (mode === 'rason' && filteredRason.length === 0) ||
    (mode === 'pibal' && filteredPibal.length === 0) ||
    (mode === 'gabungan' &&
      filteredRason.length === 0 &&
      filteredPibal.length === 0) ||
    (mode === 'data-mining' && !miningState.clustering);

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = async () => {
    if (isEmpty || !settings) {
      toast.error('Tidak ada data untuk periode yang dipilih.');
      return;
    }

    try {
      if (mode === 'rason') {
        await exportRasonWorkbookExcel(
          filteredRason,
          selectedMonth,
          selectedYear,
          settings,
          `laporan_rason_${monthPrefix}.xlsx`
        );
      } else if (mode === 'pibal') {
        await exportPibalWorkbookExcel(
          filteredPibal,
          selectedMonth,
          selectedYear,
          settings,
          `laporan_pibal_${monthPrefix}.xlsx`
        );
      } else if (mode === 'gabungan') {
        await exportGabunganWorkbookExcel(
          filteredRason,
          filteredPibal,
          selectedMonth,
          selectedYear,
          settings,
          `laporan_gabungan_pibal_rason_${monthPrefix}.xlsx`
        );
      } else if (mode === 'data-mining' && miningState.clustering) {
        exportToExcel(
          miningState.clustering.profil_cluster.map((c) => ({
            Cluster: c.nama_cluster,
            Jumlah_Anggota: c.jumlah_anggota,
            Persentase: `${c.persentase}%`,
            ...c.centroid,
            Ringkasan: c.ringkasan,
          })),
          `laporan_data_mining${simulationActive ? '_simulasi' : ''}_${getTodayUtcDateString()}.xlsx`,
          simulationActive ? 'Hasil Simulasi' : 'Hasil Clustering'
        );
      }
    } catch (error) {
      toast.error(
        `Gagal mengekspor Excel: ${error instanceof Error ? error.message : 'Kesalahan tidak diketahui.'}`
      );
      return;
    }
    toast.success('Laporan Excel berhasil diunduh.');
  };

  const handleExportPdf = async () => {
    if (isEmpty || !settings) {
      toast.error('Tidak ada data untuk periode yang dipilih.');
      return;
    }

    try {
      if (mode === 'rason') {
        await exportRasonBmkgPdf({
          rows: filteredRason,
          month: selectedMonth,
          year: selectedYear,
          settings,
          signatory: settings.ttd_rason,
          filename: `laporan_rason_${monthPrefix}.pdf`,
        });
      } else if (mode === 'pibal') {
        await exportPibalBmkgPdf({
          rows: filteredPibal,
          month: selectedMonth,
          year: selectedYear,
          settings,
          signatory: settings.ttd_pibal,
          filename: `laporan_pibal_${monthPrefix}.pdf`,
        });
      } else if (mode === 'gabungan') {
        if (gabunganBlock === 'ALL') {
          await exportGabunganBmkgPdf({
            rasonRows: filteredRason,
            pibalRows: filteredPibal,
            month: selectedMonth,
            year: selectedYear,
            settings,
            signatory: settings.ttd_gabungan,
            filename: `laporan_gabungan_${monthPrefix}.pdf`,
          });
        } else {
          const sections = [];
          if (gabunganBlock === 'RASON_HARIAN') {
            sections.push({
              sectionTitle: 'Blok 1 — RASON (Monitoring Harian)',
              headers: [
                'TGL',
                'JAM',
                'B.PT',
                'TRF',
                'PRS',
                'TEK',
                'BK',
                'BB',
                'RH',
                'ARAH',
                'KEC',
                'AWAN L/M/H',
                'PW',
              ],
              rows: filteredRason.map((r) => [
                formatUtcDateNumeric(r.tanggal),
                r.jam_utc,
                r.b_putih,
                r.trf,
                r.parasut,
                r.pressure?.toFixed(1) ?? '-',
                r.bk?.toFixed(1) ?? '-',
                r.bb?.toFixed(1) ?? '-',
                r.rh ?? '-',
                r.arah_angin ?? '-',
                r.kecepatan_angin ?? '-',
                `${r.awan_l || '-'} / ${r.awan_m || '-'} / ${r.awan_h || '-'}`,
                r.present_weather || '-',
              ]),
            });
          }
          if (gabunganBlock === 'RASON_BALON') {
            sections.push({
              sectionTitle: 'Blok 2 — RASON (Monitoring Balon)',
              headers: ['TGL', 'JAM', 'FREK', 'ΔT', 'ΔRH', 'ΔH', 'OPS s/d', 'NO TR', 'KET'],
              rows: filteredRason.map((r) => [
                formatUtcDateNumeric(r.tanggal),
                r.jam_utc,
                r.frek?.toFixed(5) ?? '-',
                r.delta_t?.toFixed(2) ?? '-',
                r.delta_rh?.toFixed(1) ?? '-',
                r.delta_h?.toFixed(1) ?? '-',
                r.ops || '-',
                r.no_tr || '-',
                r.keterangan || '-',
              ]),
            });
          }
          if (gabunganBlock === 'PIBAL') {
            sections.push({
              sectionTitle: 'Blok 3 — PIBAL (06 & 18 UTC)',
              headers: ['TGL', 'JAM', 'B.MERAH', 'LAMPION', 'OPS s/d', 'KET PENGAMATAN', 'KET'],
              rows: filteredPibal.map((p) => [
                formatUtcDateNumeric(p.tanggal),
                p.jam_utc,
                p.b_merah,
                p.lampion,
                p.ops || '-',
                p.ket_kode || '-',
                p.keterangan || '-',
              ]),
            });
          }
          await exportBmkgPdf({
            title: `${MODE_META.gabungan.title}${simulationActive ? ' — DATA SIMULASI' : ''}`,
            subtitle: `${simulationActive ? 'DATA SIMULASI · ' : ''}BULAN : ${bulanTahun}`,
            landscape: false,
            settings,
            signatory: settings.ttd_gabungan,
            filename: `laporan_gabungan_${monthPrefix}.pdf`,
            sections,
          });
        }
      } else if (mode === 'data-mining' && miningState.clustering) {
        const c = miningState.clustering;
        await exportBmkgPdf({
          title: `${MODE_META['data-mining'].title}${simulationActive ? ' — DATA SIMULASI' : ''}`,
          subtitle: `${simulationActive ? 'DATA SIMULASI · ' : ''}K=${c.k} Cluster · Silhouette=${c.silhouette_score} · WCSS=${c.inertia_wcss}`,
          landscape: false,
          settings,
          filename: `laporan_data_mining${simulationActive ? '_simulasi' : ''}_${getTodayUtcDateString()}.pdf`,
          sections: [
            {
              sectionTitle: 'Profil Cluster K-Means RASON',
              headers: ['Cluster', 'Anggota', 'Persentase', 'Karakteristik'],
              rows: c.profil_cluster.map((p) => [
                p.nama_cluster,
                p.jumlah_anggota,
                `${p.persentase}%`,
                p.ringkasan,
              ]),
            },
          ],
        });
      }
    } catch (error) {
      toast.error(
        `Gagal mengekspor PDF: ${error instanceof Error ? error.message : 'Kesalahan tidak diketahui.'}`
      );
      return;
    }

    toast.success('Laporan PDF berhasil diekspor.');
  };

  const activeSignatory =
    mode === 'rason'
      ? settings?.ttd_rason
      : mode === 'pibal'
        ? settings?.ttd_pibal
        : settings?.ttd_gabungan;
  const visibleSignatory =
    activeSignatory &&
    (activeSignatory.kiri_nama.trim() || activeSignatory.kanan_nama.trim())
      ? activeSignatory
      : null;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            {MODE_META[mode].title}
          </h1>
          <p className="text-sm text-[#64748B]">{MODE_META[mode].subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handlePrint}>
            <Printer className="h-4 w-4" />
            <span>Print</span>
          </Button>
          <Button variant="outline" onClick={handleExportPdf}>
            <FileText className="h-4 w-4" />
            <span>Export PDF</span>
          </Button>
          <Button onClick={handleExportExcel}>
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Excel</span>
          </Button>
        </div>
      </div>

      {/* Filter Periode & Parameter */}
      {mode !== 'data-mining' && (
        <Card className="no-print">
          <CardContent className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="space-y-1">
                <Label>Bulan</Label>
                <SelectNative
                  value={String(selectedMonth)}
                  onChange={(e) => {
                    setSelectedMonth(Number(e.target.value));
                    setStartDate('');
                    setEndDate('');
                  }}
                >
                  {BULAN_ID.map((n, i) => (
                    <option key={n} value={i + 1}>
                      {n}
                    </option>
                  ))}
                </SelectNative>
              </div>
              <div className="space-y-1">
                <Label>Tahun</Label>
                <SelectNative
                  value={String(selectedYear)}
                  onChange={(e) => {
                    setSelectedYear(Number(e.target.value));
                    setStartDate('');
                    setEndDate('');
                  }}
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </SelectNative>
              </div>
              <div className="space-y-1">
                <Label>Jam UTC</Label>
                <SelectNative
                  value={jamFilter}
                  onChange={(e) => setJamFilter(e.target.value)}
                >
                  <option value="ALL">Semua Jam</option>
                  {mode !== 'pibal' && <option value="00">00 UTC (RASON)</option>}
                  {mode !== 'pibal' && <option value="12">12 UTC (RASON)</option>}
                  {mode !== 'rason' && <option value="06">06 UTC (PIBAL)</option>}
                  {mode !== 'rason' && <option value="18">18 UTC (PIBAL)</option>}
                </SelectNative>
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <SelectNative
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'ALL' | ObservationStatus)
                  }
                >
                  <option value="ALL">Semua Status</option>
                  <option value="Completed">Completed</option>
                  <option value="Pending">Pending</option>
                  <option value="Trouble">Trouble</option>
                </SelectNative>
              </div>
              <div className="space-y-1">
                <Label>Petugas</Label>
                <SelectNative
                  value={petugasFilter}
                  onChange={(e) => setPetugasFilter(e.target.value)}
                >
                  <option value="ALL">Semua Petugas</option>
                  {petugasList.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </SelectNative>
              </div>
              {mode === 'gabungan' ? (
                <div className="space-y-1">
                  <Label>Blok Tampilan</Label>
                  <SelectNative
                    value={gabunganBlock}
                    onChange={(e) =>
                      setGabunganBlock(e.target.value as GabunganBlock)
                    }
                  >
                    <option value="ALL">Semua (3 Blok)</option>
                    <option value="RASON_HARIAN">Blok 1: RASON Harian</option>
                    <option value="RASON_BALON">Blok 2: RASON Balon</option>
                    <option value="PIBAL">Blok 3: PIBAL</option>
                  </SelectNative>
                </div>
              ) : (
                <div className="space-y-1">
                  <Label>Filter Rentang (Opsional)</Label>
                  <div className="flex gap-1.5">
                    <Input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="text-xs px-2"
                    />
                    <Input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="text-xs px-2"
                    />
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* AREA PRATINJAU & CETAK */}
      <Card
        className={cn(
          'print-only-container',
          mode === 'rason'
            ? 'print-rason-page'
            : mode === 'gabungan'
              ? 'print-landscape'
              : 'print-portrait'
        )}
      >
        <CardContent className="p-5 sm:p-6 space-y-6 print-rason-content">
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : isEmpty ? (
            <EmptyState
              title="Tidak ada data untuk periode yang dipilih."
              description="Ubah bulan, tahun, atau filter status/jam UTC untuk menampilkan laporan."
            />
          ) : mode === 'rason' ? (
            <div className="space-y-4 print-rason-layout">
              <KopHeader
                settings={settings}
                reportTitle="LAPORAN MONITORING RASON"
                bulanTahun={bulanTahun}
              />
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1.55fr_1fr] print-rason-tables">
              <section className="min-w-0 rounded-lg border border-slate-300 bg-white p-3 sm:p-4 print-rason-section">
                <h2 className="print-rason-section-title">MONITORING OPERASIONAL RASON</h2>
                <div className="overflow-x-auto rounded border border-black print-rason-overflow">
                  <table className="w-full border-collapse text-[10px] font-mono tabular-nums whitespace-nowrap print-rason-table">
                    <thead className="bg-[#F1F1F1] text-black font-serif text-center">
                      <tr>
                        <th rowSpan={2} className="border border-black px-1 py-1">TGL</th>
                        <th rowSpan={2} className="border border-black px-1 py-1">JAM</th>
                        <th colSpan={2} className="border border-black px-1 py-1">WAKTU</th>
                        <th colSpan={3} className="border border-black px-1 py-1">FASILITAS</th>
                        <th rowSpan={2} className="border border-black px-1 py-1">KET</th>
                        <th rowSpan={2} className="border border-black px-1 py-1">TEKANAN</th>
                        <th colSpan={2} className="border border-black px-1 py-1">SUHU</th>
                        <th rowSpan={2} className="border border-black px-1 py-1">RH</th>
                        <th colSpan={2} className="border border-black px-1 py-1">ANGIN</th>
                        <th colSpan={3} className="border border-black px-1 py-1">JMLH &amp; JENIS AWAN</th>
                        <th rowSpan={2} className="border border-black px-1 py-1">PRESENT WEATHER</th>
                      </tr>
                      <tr>
                        {['TAB/PAB', 'TCD/PCD', 'B. PUTIH', 'TRF', 'PARASUT', 'BK', 'BB', 'ARAH', 'KEC', 'L', 'M', 'H'].map((label) => (
                          <th key={label} className="border border-black px-1 py-1">{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="bg-white">
                      {rasonDateGroups.map((group) =>
                        group.rows.map((r, index) => (
                          <tr key={r.id}>
                            {index === 0 && (
                              <td rowSpan={group.rows.length} className="border border-black px-1 py-1 text-center align-middle">
                                {formatUtcDateNumeric(group.tanggal)}
                              </td>
                            )}
                            <td className="border border-black px-1 py-1 text-center">{r.jam_utc}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.tab_pab || '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.tcd_pcd || '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.b_putih}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.trf}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.parasut}</td>
                            <td className="border border-black px-1 py-1 text-left">{r.ket_harian || '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.pressure?.toFixed(1) ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.bk?.toFixed(1) ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.bb?.toFixed(1) ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.rh ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.arah_angin ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.kecepatan_angin ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.awan_l || '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.awan_m || '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.awan_h || '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.present_weather || '-'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot className="bg-[#F1F1F1] font-bold text-black">
                      <tr>
                        <td colSpan={4} className="border border-black px-2 py-1 text-center font-serif">
                          PEMAKAIAN ALAT
                        </td>
                        <td className="border border-black px-1 py-1 text-center">{rasonAlatTotals.b_putih}</td>
                        <td className="border border-black px-1 py-1 text-center">{rasonAlatTotals.trf}</td>
                        <td className="border border-black px-1 py-1 text-center">{rasonAlatTotals.parasut}</td>
                        <td colSpan={11} className="border border-black" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              <section className="min-w-0 rounded-lg border border-slate-300 bg-white p-3 sm:p-4 print-rason-section">
                <h2 className="print-rason-section-title">MONITORING BALON RASON</h2>
                <div className="overflow-x-auto rounded border border-black print-rason-overflow">
                  <table className="w-full border-collapse text-[10px] font-mono tabular-nums whitespace-nowrap print-rason-table">
                    <thead className="bg-[#F1F1F1] text-black font-serif text-center">
                      <tr>
                        {['TGL', 'JAM', 'FREK', 'ΔT', 'ΔRH', 'ΔH', 'OPS s/d', 'Press (hpa)', 'KET', 'NO TR', 'FOTO NO TR', 'PETUGAS'].map((label) => (
                          <th key={label} className="border border-black px-1 py-1">{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="bg-white">
                      {rasonDateGroups.map((group) =>
                        group.rows.map((r, index) => (
                          <tr key={r.id}>
                            {index === 0 && (
                              <td rowSpan={group.rows.length} className="border border-black px-1 py-1 text-center align-middle">
                                {formatUtcDateNumeric(group.tanggal)}
                              </td>
                            )}
                            <td className="border border-black px-1 py-1 text-center">{r.jam_utc}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.frek?.toFixed(5) ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.delta_t?.toFixed(2) ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.delta_rh?.toFixed(1) ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.delta_h?.toFixed(1) ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.ops || '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.press_akhir?.toFixed(1) ?? '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.keterangan || '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">{r.no_tr || '-'}</td>
                            <td className="border border-black px-1 py-1 text-center">
                              {r.foto_no_tr ? (
                                <img
                                  src={r.foto_no_tr.dataUrl}
                                  alt={`Foto NO TR ${r.no_tr}`}
                                  title={r.foto_no_tr.name}
                                  className="mx-auto h-12 w-16 rounded border border-black object-contain"
                                />
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="border border-black px-1 py-1 text-center">{r.petugas || '-'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
              </div>
              {visibleSignatory && <SignatoryFooter pair={visibleSignatory} />}
            </div>
          ) : mode === 'pibal' ? (
            <div className="space-y-5">
              <KopHeader
                settings={settings}
                reportTitle="LAPORAN MONITORING OPERASIONAL PIBAL"
                bulanTahun={bulanTahun}
              />

              <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                <table className="w-full border-collapse text-xs font-mono tabular-nums whitespace-nowrap">
                  <thead className="bg-[#EAF4FF] text-[#12304A] font-sans text-center">
                    <tr>
                      <th rowSpan={2} className="border border-[#64748B] px-1 py-1">TGL</th>
                      <th rowSpan={2} className="border border-[#64748B] px-1 py-1">JAM</th>
                      <th colSpan={2} className="border border-[#64748B] px-1 py-1">FASILITAS (JUMLAH)</th>
                      <th rowSpan={2} className="border border-[#64748B] px-1 py-1">OPS s/d</th>
                      <th rowSpan={2} className="border border-[#64748B] px-1 py-1">KET</th>
                      <th rowSpan={2} className="border border-[#64748B] px-1 py-1">BMKG Soft</th>
                      <th rowSpan={2} className="border border-[#64748B] px-1 py-1">PETUGAS</th>
                      <th rowSpan={2} className="border border-[#64748B] px-1 py-1">KET</th>
                      <th rowSpan={2} aria-label="Nomor urut" className="border border-[#64748B] px-1 py-1" />
                    </tr>
                    <tr>
                      <th className="border border-[#64748B] px-1 py-1">B.MERAH</th>
                      <th className="border border-[#64748B] px-1 py-1">LAMPION</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white">
                    {pibalDateGroups.map((group) =>
                      group.rows.map((p, index) => (
                        <tr key={p.id}>
                          {index === 0 && (
                            <td rowSpan={group.rows.length} className="border border-[#CBD5E1] px-1 py-1 text-center align-middle">
                              {Number(group.tanggal.slice(8, 10))}
                            </td>
                          )}
                          <td className="border border-[#E2E8F0] px-1 py-1 text-center">{p.jam_utc}</td>
                          <td className="border border-[#E2E8F0] px-1 py-1 text-center">{p.b_merah}</td>
                          <td className="border border-[#E2E8F0] px-1 py-1 text-center">{p.lampion}</td>
                          <td className="border border-[#E2E8F0] px-1 py-1 text-center">{p.ops || '-'}</td>
                          <td className="border border-[#E2E8F0] px-1 py-1 text-center">{p.ket_kode || '-'}</td>
                          <td className="border border-[#E2E8F0] px-1 py-1 text-center">{p.bmkg_soft || '-'}</td>
                          <td className="border border-[#E2E8F0] px-1 py-1 text-center">{p.petugas || '-'}</td>
                          <td className="border border-[#E2E8F0] px-1 py-1 text-left">{p.keterangan || '-'}</td>
                          <td className="border border-[#E2E8F0] px-1 py-1 text-center">{filteredPibal.indexOf(p) + 1}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot className="bg-[#EAF4FF] font-extrabold text-[#12304A]">
                    <tr>
                      <td colSpan={2} className="border border-[#CBD5E1] px-2 py-2 text-center font-sans tracking-widest">
                        J U M L A H
                      </td>
                      <td className="border border-[#CBD5E1] px-1 py-2 text-center">{pibalTotals.b_merah}</td>
                      <td className="border border-[#CBD5E1] px-1 py-2 text-center">{pibalTotals.lampion}</td>
                      <td colSpan={6} className="border border-[#CBD5E1]" />
                    </tr>
                  </tfoot>
                </table>
              </div>

              {visibleSignatory && <SignatoryFooter pair={visibleSignatory} />}
            </div>
          ) : mode === 'gabungan' ? (
            <div className="space-y-8 print-gabungan-grid">
                {/* BLOK 1: RASON HARIAN */}
                {(gabunganBlock === 'ALL' || gabunganBlock === 'RASON_HARIAN') && (
                  <div className="space-y-4 print-gabungan-section">
                  <KopHeader
                    settings={settings}
                    reportTitle="LAPORAN MONITORING RASON"
                    bulanTahun={bulanTahun}
                  />
                  <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                    <table className="w-full border-collapse text-[11px] font-mono tabular-nums whitespace-nowrap">
                      <thead className="bg-[#EAF4FF] text-[#12304A] font-sans text-center">
                        <tr>
                          <th rowSpan={2} className="border-r border-[#CBD5E1] px-1 py-1 font-extrabold">TGL</th>
                          <th rowSpan={2} className="border-r border-[#CBD5E1] px-1 py-1 font-extrabold">JAM</th>
                          <th colSpan={3} className="border-r border-[#CBD5E1] px-1 py-1 font-extrabold">FASILITAS</th>
                          <th rowSpan={2} className="border-r border-[#CBD5E1] px-1 py-1 font-extrabold">TEKANAN</th>
                          <th colSpan={2} className="border-r border-[#CBD5E1] px-1 py-1 font-extrabold">SUHU</th>
                          <th rowSpan={2} className="border-r border-[#CBD5E1] px-1 py-1 font-extrabold">RH</th>
                          <th colSpan={2} className="border-r border-[#CBD5E1] px-1 py-1 font-extrabold">ANGIN</th>
                          <th colSpan={3} className="border-r border-[#CBD5E1] px-1 py-1 font-extrabold">JMLH &amp; JENIS AWAN</th>
                          <th rowSpan={2} className="border-r border-[#CBD5E1] px-1 py-1 font-extrabold">PRESENT WEATHER</th>
                          <th rowSpan={2} className="px-1 py-1 font-extrabold">KET</th>
                        </tr>
                        <tr>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">B. PUTIH</th>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">TRF</th>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">PARASUT</th>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">BK</th>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">BB</th>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">ARAH</th>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">KEC</th>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">L</th>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">M</th>
                          <th className="border-r border-[#CBD5E1] px-1 py-1">H</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] bg-white">
                        {filteredRason.map((r) => (
                          <tr key={r.id}>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold">{formatUtcDateNumeric(r.tanggal)}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold text-[#0057B8]">{r.jam_utc}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.b_putih}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.trf}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.parasut}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.pressure?.toFixed(1) ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.bk?.toFixed(1) ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.bb?.toFixed(1) ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.rh ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.arah_angin ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.kecepatan_angin ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.awan_l || '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.awan_m || '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.awan_h || '-'}</td>
                            <td className="px-2 py-1.5 text-center">{r.present_weather || '-'}</td>
                            <td className="px-2 py-1.5 text-center">{r.ket_harian || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[#EAF4FF]/80 border-t-2 border-[#0057B8]/30 font-extrabold text-[#12304A]">
                        <tr>
                          <td colSpan={2} className="border-r border-[#CBD5E1] px-2 py-2 text-center font-sans">Pemakaian Alat</td>
                          <td className="border-r border-[#CBD5E1] px-2 py-2 text-center">{rasonAlatTotals.b_putih}</td>
                          <td className="border-r border-[#CBD5E1] px-2 py-2 text-center">{rasonAlatTotals.trf}</td>
                          <td className="border-r border-[#CBD5E1] px-2 py-2 text-center">{rasonAlatTotals.parasut}</td>
                          <td colSpan={11} />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  {visibleSignatory && <SignatoryFooter pair={visibleSignatory} />}
                  </div>
                )}

                {/* BLOK 2: RASON BALON */}
                {(gabunganBlock === 'ALL' || gabunganBlock === 'RASON_BALON') && (
                  <div className="space-y-4 print-gabungan-section">
                  <KopHeader
                    settings={settings}
                    reportTitle="MONITORING BALON RASON"
                    bulanTahun={bulanTahun}
                  />
                  <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                    <table className="w-full border-collapse text-[11px] font-mono tabular-nums whitespace-nowrap">
                      <thead className="bg-[#EAF4FF] text-[#12304A] font-sans">
                        <tr className="border-b border-[#CBD5E1]">
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">TGL</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">JAM</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">FREK</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">ΔT</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">ΔRH</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">ΔH</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">OPS s/d</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">NO TR</th>
                          <th className="px-2 py-2 font-extrabold">KET</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] bg-white">
                        {filteredRason.map((r) => (
                          <tr key={r.id}>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold">{formatUtcDateNumeric(r.tanggal)}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold text-[#0057B8]">{r.jam_utc}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.frek?.toFixed(5) ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.delta_t?.toFixed(2) ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.delta_rh?.toFixed(1) ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.delta_h?.toFixed(1) ?? '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold">{r.ops || '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold">{r.no_tr || '-'}</td>
                            <td className="px-2 py-1.5 text-center font-sans">{r.keterangan || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {visibleSignatory && <SignatoryFooter pair={visibleSignatory} />}
                  </div>
                )}

                {/* BLOK 3: PIBAL */}
                {(gabunganBlock === 'ALL' || gabunganBlock === 'PIBAL') && (
                  <div className="space-y-4 print-gabungan-section">
                  <KopHeader
                    settings={settings}
                    reportTitle="MONITORING OPERASIONAL PIBAL"
                    bulanTahun={bulanTahun}
                  />
                  <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                    <table className="w-full border-collapse text-[11px] font-mono tabular-nums whitespace-nowrap">
                      <thead className="bg-[#EAF4FF] text-[#12304A] font-sans">
                        <tr className="border-b border-[#CBD5E1]">
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">TGL</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">JAM</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">B.MERAH</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">LAMPION</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">OPS s/d</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">KET PENGAMATAN</th>
                          <th className="px-2 py-2 font-extrabold">KET (CATATAN)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] bg-white">
                        {filteredPibal.map((p) => (
                          <tr key={p.id}>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold">{formatUtcDateNumeric(p.tanggal)}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold text-[#0057B8]">{p.jam_utc}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{p.b_merah}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{p.lampion}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold">{p.ops || '-'}</td>
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-sans font-semibold">{p.ket_kode || '-'}</td>
                            <td className="px-2 py-1.5 text-left font-sans">{p.keterangan || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[#EAF4FF]/80 border-t-2 border-[#0057B8]/30 font-extrabold text-[#12304A]">
                        <tr>
                          <td colSpan={2} className="border-r border-[#CBD5E1] px-2 py-2 text-center font-sans tracking-widest">
                            J U M L A H
                          </td>
                          <td className="border-r border-[#CBD5E1] px-2 py-2 text-center">{pibalTotals.b_merah}</td>
                          <td className="border-r border-[#CBD5E1] px-2 py-2 text-center">{pibalTotals.lampion}</td>
                          <td colSpan={3} />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  {visibleSignatory && <SignatoryFooter pair={visibleSignatory} />}
                  </div>
                )}
              </div>
          ) : (
            // MODE DATA MINING
            miningState.clustering && (
              <div className="space-y-6">
                <KopHeader
                  settings={settings}
                  reportTitle="LAPORAN DATA MINING K-MEANS RASON"
                  bulanTahun={bulanTahun}
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F5FAFF] p-3">
                    <p className="text-[#64748B]">Jumlah Cluster (K)</p>
                    <p className="text-lg font-extrabold font-mono text-[#0057B8]">
                      {miningState.clustering.k}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F5FAFF] p-3">
                    <p className="text-[#64748B]">Silhouette Score</p>
                    <p className="text-lg font-extrabold font-mono text-[#16A34A]">
                      {miningState.clustering.silhouette_score}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F5FAFF] p-3">
                    <p className="text-[#64748B]">Inertia (WCSS)</p>
                    <p className="text-lg font-extrabold font-mono text-[#12304A]">
                      {miningState.clustering.inertia_wcss}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F5FAFF] p-3">
                    <p className="text-[#64748B]">Dijalankan Pada</p>
                    <p className="text-xs font-mono font-bold text-[#12304A] mt-1">
                      {formatUtcIsoToDisplay(miningState.clustering.dijalankan_pada)}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-[#EAF4FF] text-[#12304A]">
                      <tr className="border-b border-[#CBD5E1]">
                        <th className="py-2.5 px-3 text-left font-bold">Cluster</th>
                        <th className="py-2.5 px-3 text-left font-bold">Anggota</th>
                        <th className="py-2.5 px-3 text-left font-bold">Persentase</th>
                        <th className="py-2.5 px-3 text-left font-bold">Karakteristik</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {miningState.clustering.profil_cluster.map((c) => (
                        <tr key={c.cluster_id}>
                          <td className="py-2.5 px-3 font-bold text-[#12304A]">
                            {c.nama_cluster}
                          </td>
                          <td className="py-2.5 px-3 font-mono">{c.jumlah_anggota}</td>
                          <td className="py-2.5 px-3 font-mono">{c.persentase}%</td>
                          <td className="py-2.5 px-3 text-[#475569]">{c.ringkasan}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                  <table className="w-full border-collapse text-xs font-mono">
                    <thead className="bg-[#F5FAFF] text-[#12304A]">
                      <tr className="border-b border-[#CBD5E1]">
                        <th className="py-2 px-3 text-left font-sans font-bold">TGL (UTC)</th>
                        <th className="py-2 px-3 text-left font-sans font-bold">JAM</th>
                        <th className="py-2 px-3 text-left font-sans font-bold">Press</th>
                        <th className="py-2 px-3 text-left font-sans font-bold">BK</th>
                        <th className="py-2 px-3 text-left font-sans font-bold">RH</th>
                        <th className="py-2 px-3 text-left font-sans font-bold">Cluster</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {miningState.clustering.anggota.slice(0, 30).map((a) => (
                        <tr key={a.rason_id}>
                          <td className="py-2 px-3 font-sans">{formatUtcDateIndo(a.tanggal, true)}</td>
                          <td className="py-2 px-3">{formatJamUtcBadge(a.jam_utc)}</td>
                          <td className="py-2 px-3">{a.pressure.toFixed(1)}</td>
                          <td className="py-2 px-3">{a.temperature.toFixed(1)}</td>
                          <td className="py-2 px-3">{a.rh}</td>
                          <td className="py-2 px-3 font-sans font-bold text-[#0057B8]">
                            Cluster {a.cluster_id + 1}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}
        </CardContent>
      </Card>
    </div>
  );
}
