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
import { exportBmkgPdf } from '@/src/lib/pdfExport';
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
}: {
  settings: StationSettings | null;
  reportTitle: string;
  bulanTahun: string;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[#12304A] pb-3">
      <div className="flex items-center gap-3">
        <BmkgLogo className="h-12 w-12 shrink-0" />
        <div>
          <p className="text-[11px] font-bold uppercase text-[#64748B]">
            {settings?.nama_instansi ||
              'BADAN METEOROLOGI, KLIMATOLOGI, DAN GEOFISIKA'}
          </p>
          <p className="text-sm font-extrabold uppercase text-[#12304A]">
            {settings?.nama_stasiun ||
              'STASIUN METEOROLOGI KELAS II MINANGKABAU PADANG'}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {settings?.alamat_stasiun || 'Padang Pariaman, Sumatera Barat'} ·{' '}
            {settings?.telepon_fax || ''}
          </p>
        </div>
      </div>
      <div className="sm:text-right">
        <p className="text-xs font-extrabold uppercase text-[#0057B8]">
          {reportTitle}
        </p>
        <p className="text-xs font-mono font-bold text-[#12304A]">
          BULAN : {bulanTahun}
        </p>
      </div>
    </div>
  );
}

function SignatoryFooter({ pair }: { pair: SignatoryPair }) {
  return (
    <div className="grid grid-cols-2 gap-8 pt-6 text-xs text-[#1E293B]">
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

  const [selectedMonth, setSelectedMonth] = useState<number>(todayParts[1] || 11);
  const [selectedYear, setSelectedYear] = useState<number>(todayParts[0] || 2026);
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
    Promise.all([
      rasonService.list(),
      pibalService.list(),
      settingsService.get(),
    ]).then(([r, p, st]) => {
      setRasonList(r);
      setPibalList(p);
      setSettings(st);
      setLoading(false);
    });
  }, []);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([2025, 2026, 2027]);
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
        if (!startDate && !endDate && !r.tanggal.startsWith(monthPrefix)) return false;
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

  const filteredPibal = useMemo(() => {
    return pibalList
      .filter((p) => {
        if (!startDate && !endDate && !p.tanggal.startsWith(monthPrefix)) return false;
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
        `laporan_data_mining_${getTodayUtcDateString()}.xlsx`,
        'Hasil Clustering'
      );
    }
    toast.success('Laporan Excel berhasil diunduh.');
  };

  const handleExportPdf = () => {
    if (isEmpty || !settings) {
      toast.error('Tidak ada data untuk periode yang dipilih.');
      return;
    }

    if (mode === 'rason') {
      exportBmkgPdf({
        title: MODE_META.rason.title,
        subtitle: `BULAN : ${bulanTahun}`,
        landscape: true,
        settings,
        signatory: settings.ttd_rason,
        filename: `laporan_rason_${monthPrefix}.pdf`,
        sections: [
          {
            sectionTitle: 'Monitoring Harian RASON',
            headers: [
              'TGL',
              'JAM',
              'TAB/PAB',
              'TCD/PCD',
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
              r.tab_pab || '-',
              r.tcd_pcd || '-',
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
            foot: [
              [
                'Pemakaian Alat',
                '',
                '',
                '',
                rasonAlatTotals.b_putih,
                rasonAlatTotals.trf,
                rasonAlatTotals.parasut,
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
              ],
            ],
          },
          {
            sectionTitle: 'Monitoring Balon RASON',
            headers: [
              'TGL',
              'JAM',
              'FREK',
              'ΔT',
              'ΔRH',
              'ΔH',
              'OPS s/d',
              'Press',
              'KET',
              'NO TR',
              'PETUGAS',
            ],
            rows: filteredRason.map((r) => [
              formatUtcDateNumeric(r.tanggal),
              r.jam_utc,
              r.frek?.toFixed(5) ?? '-',
              r.delta_t?.toFixed(2) ?? '-',
              r.delta_rh?.toFixed(1) ?? '-',
              r.delta_h?.toFixed(1) ?? '-',
              r.ops || '-',
              r.press_akhir?.toFixed(1) ?? '-',
              r.keterangan || '-',
              r.no_tr || '-',
              r.petugas || '-',
            ]),
          },
        ],
      });
    } else if (mode === 'pibal') {
      exportBmkgPdf({
        title: MODE_META.pibal.title,
        subtitle: `BULAN : ${bulanTahun}`,
        landscape: false,
        settings,
        signatory: settings.ttd_pibal,
        filename: `laporan_pibal_${monthPrefix}.pdf`,
        sections: [
          {
            sectionTitle: `Monitoring Operasional PIBAL (${bulanTahun})`,
            headers: [
              'No. Urut',
              'TGL',
              'JAM',
              'B.MERAH',
              'LAMPION',
              'OPS s/d',
              'KET',
              'BMKG Soft',
              'PETUGAS',
              'KET (catatan)',
            ],
            rows: filteredPibal.map((p, idx) => [
              idx + 1,
              formatUtcDateNumeric(p.tanggal),
              p.jam_utc,
              p.b_merah,
              p.lampion,
              p.ops || '-',
              p.ket_kode || '-',
              p.bmkg_soft || '-',
              p.petugas || '-',
              p.keterangan || '-',
            ]),
            foot: [
              [
                'J U M L A H',
                '',
                '',
                pibalTotals.b_merah,
                pibalTotals.lampion,
                '',
                '',
                '',
                '',
                '',
              ],
            ],
          },
        ],
      });
    } else if (mode === 'gabungan') {
      const sections = [];
      if (gabunganBlock === 'ALL' || gabunganBlock === 'RASON_HARIAN') {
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
      if (gabunganBlock === 'ALL' || gabunganBlock === 'RASON_BALON') {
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
      if (gabunganBlock === 'ALL' || gabunganBlock === 'PIBAL') {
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
      exportBmkgPdf({
        title: MODE_META.gabungan.title,
        subtitle: `BULAN : ${bulanTahun}`,
        landscape: false,
        settings,
        signatory: settings.ttd_gabungan,
        filename: `laporan_gabungan_${monthPrefix}.pdf`,
        sections,
      });
    } else if (mode === 'data-mining' && miningState.clustering) {
      const c = miningState.clustering;
      exportBmkgPdf({
        title: MODE_META['data-mining'].title,
        subtitle: `K=${c.k} Cluster · Silhouette=${c.silhouette_score} · WCSS=${c.inertia_wcss}`,
        landscape: false,
        settings,
        filename: `laporan_data_mining_${getTodayUtcDateString()}.pdf`,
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
    toast.success('Laporan PDF berhasil diekspor.');
  };

  const activeSignatory =
    mode === 'rason'
      ? settings?.ttd_rason
      : mode === 'pibal'
        ? settings?.ttd_pibal
        : settings?.ttd_gabungan;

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
          mode === 'rason' ? 'print-landscape' : 'print-portrait'
        )}
      >
        <CardContent className="p-5 sm:p-6 space-y-6">
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : isEmpty ? (
            <EmptyState
              title="Tidak ada data untuk periode yang dipilih."
              description="Ubah bulan, tahun, atau filter status/jam UTC untuk menampilkan laporan."
            />
          ) : mode === 'rason' ? (
            <div className="space-y-5">
              <KopHeader
                settings={settings}
                reportTitle="LAPORAN MONITORING OPERASIONAL RASON"
                bulanTahun={bulanTahun}
              />

              {/* Tabel RASON Lengkap Sesuai Format Excel */}
              <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                <table className="w-full border-collapse text-[10.5px] font-mono tabular-nums whitespace-nowrap">
                  <thead className="bg-[#EAF4FF] text-[#12304A] font-sans">
                    <tr className="border-b border-[#CBD5E1]">
                      <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">TGL</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold">JAM</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">TAB/PAB</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">TCD/PCD</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold">B.PT</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold">TRF</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold">PRS</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">TEK</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold">BK</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold">BB</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold">RH</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold">ARAH</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold">KEC</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">AWAN (L/M/H)</th>
                      <th className="border-r-2 border-[#0057B8]/40 px-1.5 py-2 font-extrabold">PW</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold bg-[#DCEBFF]">FREK</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold bg-[#DCEBFF]">ΔT</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold bg-[#DCEBFF]">ΔRH</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold bg-[#DCEBFF]">ΔH</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold bg-[#DCEBFF]">OPS s/d</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold bg-[#DCEBFF]">Press</th>
                      <th className="border-r border-[#CBD5E1] px-1.5 py-2 font-extrabold bg-[#DCEBFF]">KET</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold bg-[#DCEBFF]">NO TR</th>
                      <th className="px-2 py-2 font-extrabold bg-[#DCEBFF]">PETUGAS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] bg-white">
                    {filteredRason.map((r) => (
                      <tr key={r.id}>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold">
                          {formatUtcDateNumeric(r.tanggal)}
                        </td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center font-bold text-[#0057B8]">
                          {r.jam_utc}
                        </td>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.tab_pab || '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.tcd_pcd || '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.b_putih}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.trf}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.parasut}</td>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.pressure?.toFixed(1) ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.bk?.toFixed(1) ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.bb?.toFixed(1) ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.rh ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.arah_angin ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.kecepatan_angin ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-sans">
                          {r.awan_l || '-'} / {r.awan_m || '-'} / {r.awan_h || '-'}
                        </td>
                        <td className="border-r-2 border-[#0057B8]/40 px-1.5 py-1.5 text-center">{r.present_weather || '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center">{r.frek?.toFixed(5) ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.delta_t?.toFixed(2) ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.delta_rh?.toFixed(1) ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.delta_h?.toFixed(1) ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold">{r.ops || '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center">{r.press_akhir?.toFixed(1) ?? '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-1.5 py-1.5 text-center font-sans">{r.keterangan || '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold">{r.no_tr || '-'}</td>
                        <td className="px-2 py-1.5 text-left font-sans">{r.petugas || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#EAF4FF]/80 border-t-2 border-[#0057B8]/30 font-extrabold text-[#12304A]">
                    <tr>
                      <td colSpan={4} className="border-r border-[#CBD5E1] px-2 py-2 text-center font-sans">
                        Pemakaian Alat
                      </td>
                      <td className="border-r border-[#CBD5E1] px-1.5 py-2 text-center">{rasonAlatTotals.b_putih}</td>
                      <td className="border-r border-[#CBD5E1] px-1.5 py-2 text-center">{rasonAlatTotals.trf}</td>
                      <td className="border-r border-[#CBD5E1] px-1.5 py-2 text-center">{rasonAlatTotals.parasut}</td>
                      <td colSpan={17} className="px-3 py-2 text-left font-sans text-[11px] font-normal text-[#64748B]">
                        Total {filteredRason.length} peluncuran RASON pada {bulanTahun}.
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {activeSignatory && <SignatoryFooter pair={activeSignatory} />}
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
                  <thead className="bg-[#EAF4FF] text-[#12304A] font-sans">
                    <tr className="border-b border-[#CBD5E1]">
                      <th rowSpan={2} className="border-r border-[#CBD5E1] px-2.5 py-2 font-extrabold">No. Urut</th>
                      <th rowSpan={2} className="border-r border-[#CBD5E1] px-2.5 py-2 font-extrabold">TGL</th>
                      <th rowSpan={2} className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">JAM</th>
                      <th colSpan={2} className="border-r border-[#CBD5E1] px-2 py-1 font-extrabold">FASILITAS (JUMLAH)</th>
                      <th rowSpan={2} className="border-r border-[#CBD5E1] px-2.5 py-2 font-extrabold">OPS s/d</th>
                      <th rowSpan={2} className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">KET</th>
                      <th rowSpan={2} className="border-r border-[#CBD5E1] px-2.5 py-2 font-extrabold">BMKG Soft</th>
                      <th rowSpan={2} className="border-r border-[#CBD5E1] px-2.5 py-2 font-extrabold">PETUGAS</th>
                      <th rowSpan={2} className="px-2.5 py-2 font-extrabold">KET (catatan)</th>
                    </tr>
                    <tr className="bg-[#F5FAFF] border-b border-[#CBD5E1]">
                      <th className="border-r border-[#CBD5E1] px-2.5 py-1 font-bold">B.MERAH</th>
                      <th className="border-r border-[#CBD5E1] px-2.5 py-1 font-bold">LAMPION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] bg-white">
                    {filteredPibal.map((p, idx) => (
                      <tr key={p.id}>
                        <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center font-bold">{idx + 1}</td>
                        <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center font-bold">
                          {formatUtcDateNumeric(p.tanggal)}
                        </td>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-bold text-[#0057B8]">
                          {p.jam_utc}
                        </td>
                        <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{p.b_merah}</td>
                        <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{p.lampion}</td>
                        <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center font-bold">{p.ops || '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-sans font-semibold">{p.ket_kode || '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{p.bmkg_soft || '-'}</td>
                        <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-left font-sans">{p.petugas || '-'}</td>
                        <td className="px-2.5 py-1.5 text-left font-sans">{p.keterangan || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#EAF4FF]/80 border-t-2 border-[#0057B8]/30 font-extrabold text-[#12304A]">
                    <tr>
                      <td colSpan={3} className="border-r border-[#CBD5E1] px-3 py-2 text-center font-sans tracking-widest">
                        J U M L A H
                      </td>
                      <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{pibalTotals.b_merah}</td>
                      <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{pibalTotals.lampion}</td>
                      <td colSpan={5} className="px-3 py-2 text-left font-sans text-[11px] font-normal text-[#64748B]">
                        Total {filteredPibal.length} pengamatan PIBAL pada {bulanTahun}.
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {activeSignatory && <SignatoryFooter pair={activeSignatory} />}
            </div>
          ) : mode === 'gabungan' ? (
            <div className="space-y-8">
              {/* BLOK 1: RASON HARIAN */}
              {(gabunganBlock === 'ALL' || gabunganBlock === 'RASON_HARIAN') && (
                <div className={cn('space-y-4', gabunganBlock === 'ALL' && 'print-page-break')}>
                  <KopHeader
                    settings={settings}
                    reportTitle="BLOK 1 — LAPORAN OPERASIONAL RASON (HARIAN)"
                    bulanTahun={bulanTahun}
                  />
                  <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                    <table className="w-full border-collapse text-[11px] font-mono tabular-nums whitespace-nowrap">
                      <thead className="bg-[#EAF4FF] text-[#12304A] font-sans">
                        <tr className="border-b border-[#CBD5E1]">
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">TGL</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">JAM</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">B.PUTIH</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">TRF</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">PARASUT</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">TEKANAN</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">BK</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">BB</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">RH</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">ARAH</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">KEC</th>
                          <th className="border-r border-[#CBD5E1] px-2 py-2 font-extrabold">AWAN L/M/H</th>
                          <th className="px-2 py-2 font-extrabold">PW</th>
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
                            <td className="border-r border-[#E2E8F0] px-2 py-1.5 text-center font-sans">
                              {r.awan_l || '-'} / {r.awan_m || '-'} / {r.awan_h || '-'}
                            </td>
                            <td className="px-2 py-1.5 text-center">{r.present_weather || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[#EAF4FF]/80 border-t-2 border-[#0057B8]/30 font-extrabold text-[#12304A]">
                        <tr>
                          <td colSpan={2} className="border-r border-[#CBD5E1] px-2 py-2 text-center font-sans">Pemakaian Alat</td>
                          <td className="border-r border-[#CBD5E1] px-2 py-2 text-center">{rasonAlatTotals.b_putih}</td>
                          <td className="border-r border-[#CBD5E1] px-2 py-2 text-center">{rasonAlatTotals.trf}</td>
                          <td className="border-r border-[#CBD5E1] px-2 py-2 text-center">{rasonAlatTotals.parasut}</td>
                          <td colSpan={8} />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  {activeSignatory && <SignatoryFooter pair={activeSignatory} />}
                </div>
              )}

              {/* BLOK 2: RASON BALON */}
              {(gabunganBlock === 'ALL' || gabunganBlock === 'RASON_BALON') && (
                <div className={cn('space-y-4', gabunganBlock === 'ALL' && 'print-page-break')}>
                  <KopHeader
                    settings={settings}
                    reportTitle="BLOK 2 — LAPORAN OPERASIONAL BALON RASON"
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
                  {activeSignatory && <SignatoryFooter pair={activeSignatory} />}
                </div>
              )}

              {/* BLOK 3: PIBAL */}
              {(gabunganBlock === 'ALL' || gabunganBlock === 'PIBAL') && (
                <div className="space-y-4">
                  <KopHeader
                    settings={settings}
                    reportTitle="BLOK 3 — LAPORAN OPERASIONAL PIBAL"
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
                  {activeSignatory && <SignatoryFooter pair={activeSignatory} />}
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
