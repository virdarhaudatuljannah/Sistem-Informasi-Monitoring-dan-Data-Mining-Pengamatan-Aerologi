import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  BarChart2,
  Download,
  FileText,
  Info,
  Printer,
  RotateCcw,
  Sparkles,
  Table2,
} from 'lucide-react';
import { toast } from 'sonner';
import { BmkgLogo } from '@/src/components/brand/BmkgLogo';
import { GrafikRenderer } from '@/src/components/grafik/GrafikRenderer';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { Input, Label, SelectNative } from '@/src/components/ui/input';
import { SectionTitle, Skeleton } from '@/src/components/ui/status-badge';
import {
  CHART_CATEGORIES,
  chartRegistry,
  ChartCategory,
  HISTOGRAM_VARIABLES,
  SCATTER_VARIABLES,
} from '@/src/config/chartRegistry';
import { useAuth } from '@/src/context/AuthContext';
import {
  captureChartAsPngDataUrl,
  triggerPngDownload,
} from '@/src/lib/chartExport';
import { exportBmkgPdf } from '@/src/lib/pdfExport';
import {
  formatUtcDateIndo,
  getTodayUtcDateString,
  shiftUtcDate,
} from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { miningService } from '@/src/services/miningService';
import { pibalService } from '@/src/services/pibalService';
import { rasonService } from '@/src/services/rasonService';
import { STORAGE_KEYS } from '@/src/services/storageKeys';
import {
  MiningWorkspaceState,
  ObservationStatus,
  PibalObservation,
  RasonObservation,
} from '@/src/types/aerologi';

const CATEGORY_LETTERS: Record<ChartCategory, string> = {
  'Pengamatan RASON': 'A. Pengamatan RASON',
  'Pengamatan PIBAL': 'B. Pengamatan PIBAL',
  Perbandingan: 'C. Perbandingan',
  'Data Mining': 'D. Data Mining (RASON)',
};

export function GrafikPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const chartContainerRef = useRef<HTMLDivElement | null>(null);

  const [initialLoading, setInitialLoading] = useState(true);
  const [chartSwitching, setChartSwitching] = useState(false);

  const [rasonList, setRasonList] = useState<RasonObservation[]>([]);
  const [pibalList, setPibalList] = useState<PibalObservation[]>([]);
  const [miningState, setMiningState] = useState<MiningWorkspaceState>(() =>
    miningService.getWorkspace()
  );

  // Tentukan pilihan awal dari query ?chart= atau localStorage atau default 'rason-per-hari'
  const [selectedId, setSelectedId] = useState<string>(() => {
    const fromQuery = searchParams.get('chart');
    if (fromQuery && chartRegistry.some((c) => c.id === fromQuery)) {
      return fromQuery;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LAST_CHART);
      if (saved && chartRegistry.some((c) => c.id === saved)) {
        return saved;
      }
    } catch {
      // Abaikan
    }
    return 'rason-per-hari';
  });

  // State Filter
  const todayUtc = getTodayUtcDateString();
  const [startDate, setStartDate] = useState<string>(() =>
    shiftUtcDate(todayUtc, -59)
  );
  const [endDate, setEndDate] = useState<string>(todayUtc);
  const [activePreset, setActivePreset] = useState<
    '7' | '30' | '60' | 'month' | 'custom'
  >('60');
  const [jamUtc, setJamUtc] = useState<'ALL' | '00 UTC' | '12 UTC'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ObservationStatus>(
    'ALL'
  );
  const [variable, setVariable] = useState<string>('bk');
  const [scatterX, setScatterX] = useState<string>('bk');
  const [scatterY, setScatterY] = useState<string>('rh');
  const [kCluster, setKCluster] = useState<number>(
    () => miningService.getWorkspace().clustering?.k ?? 3
  );

  // Interaktivitas grafik
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});
  const [showTable, setShowTable] = useState(false);

  // Muat data dari service yang ada
  useEffect(() => {
    const load = async () => {
      setInitialLoading(true);
      const [r, p] = await Promise.all([
        rasonService.list(),
        pibalService.list(),
      ]);
      setRasonList(r);
      setPibalList(p);
      const ws = miningService.getWorkspace();
      setMiningState(ws);
      if (ws.clustering?.k) {
        setKCluster(ws.clustering.k);
      }
      setInitialLoading(false);
    };
    load();
  }, []);

  // Sinkronkan apabila URL ?chart= berubah dari halaman Data Mining
  useEffect(() => {
    const q = searchParams.get('chart');
    if (q && q !== selectedId && chartRegistry.some((c) => c.id === q)) {
      handleSelectChart(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const activeConfig = useMemo(
    () =>
      chartRegistry.find((c) => c.id === selectedId) ?? chartRegistry[0],
    [selectedId]
  );

  const handleSelectChart = (id: string) => {
    if (id === selectedId) return;
    setChartSwitching(true);
    setSelectedId(id);
    setHiddenSeries({});
    try {
      localStorage.setItem(STORAGE_KEYS.LAST_CHART, id);
    } catch {
      // Abaikan
    }
    setSearchParams({ chart: id }, { replace: true });
    setTimeout(() => {
      setChartSwitching(false);
    }, 180);
  };

  const applyPeriodPreset = (preset: '7' | '30' | '60' | 'month') => {
    setActivePreset(preset);
    if (preset === '7') {
      setStartDate(shiftUtcDate(todayUtc, -6));
      setEndDate(todayUtc);
    } else if (preset === '30') {
      setStartDate(shiftUtcDate(todayUtc, -29));
      setEndDate(todayUtc);
    } else if (preset === '60') {
      setStartDate(shiftUtcDate(todayUtc, -59));
      setEndDate(todayUtc);
    } else {
      setStartDate(`${todayUtc.slice(0, 7)}-01`);
      setEndDate(todayUtc);
    }
  };

  const handleResetFilters = () => {
    setStartDate(shiftUtcDate(todayUtc, -59));
    setEndDate(todayUtc);
    setActivePreset('60');
    setJamUtc('ALL');
    setStatusFilter('ALL');
    setVariable('bk');
    setScatterX('bk');
    setScatterY('rh');
    setKCluster(miningState.clustering?.k ?? 3);
    setHiddenSeries({});
  };

  const toggleSeries = (key: string) => {
    setHiddenSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const payload = useMemo(() => {
    return activeConfig.penyediaData({
      rason: rasonList,
      pibal: pibalList,
      mining: miningState,
      filters: {
        startDate,
        endDate,
        jamUtc,
        status: statusFilter,
        variable,
        scatterX,
        scatterY,
        kCluster,
      },
    });
  }, [
    activeConfig,
    rasonList,
    pibalList,
    miningState,
    startDate,
    endDate,
    jamUtc,
    statusFilter,
    variable,
    scatterX,
    scatterY,
    kCluster,
  ]);

  const logChartAction = async (methodLabel: string) => {
    if (!user) return;
    await activityService.log({
      pengguna: user.nama,
      role: user.role,
      modul: 'Grafik',
      aksi: `Membuka grafik: ${activeConfig.nama}`,
      detail: `${methodLabel} grafik "${activeConfig.nama}" (periode ${startDate} s/d ${endDate} UTC).`,
      status: 'Success',
    });
  };

  const handleDownloadPng = async () => {
    if (payload.emptyReason) {
      toast.error('Tidak ada grafik yang dapat diunduh.');
      return;
    }
    const captured = await captureChartAsPngDataUrl(
      chartContainerRef.current,
      `BMKG Minangkabau — ${activeConfig.nama}`,
      `Periode: ${formatUtcDateIndo(startDate, true)} s/d ${formatUtcDateIndo(endDate, true)} (UTC)`
    );
    if (!captured) {
      toast.error('Gagal merender grafik ke PNG.');
      return;
    }
    triggerPngDownload(
      captured.dataUrl,
      `${activeConfig.id}_${todayUtc}.png`
    );
    await logChartAction('Unduh PNG');
    toast.success(`Grafik "${activeConfig.nama}" berhasil diunduh (PNG).`);
  };

  const handleDownloadPdf = async () => {
    if (payload.emptyReason) {
      toast.error('Tidak ada grafik yang dapat diekspor ke PDF.');
      return;
    }
    const captured = await captureChartAsPngDataUrl(chartContainerRef.current);
    exportBmkgPdf({
      title: `Grafik: ${activeConfig.nama}`,
      subtitle: activeConfig.deskripsi,
      metaLines: [
        `Kategori: ${activeConfig.kategori}`,
        `Periode (UTC): ${formatUtcDateIndo(startDate, true)} s/d ${formatUtcDateIndo(endDate, true)} · Jam: ${jamUtc === 'ALL' ? 'Semua' : jamUtc}`,
      ],
      chartImageDataUrl: captured?.dataUrl,
      chartAspectRatio: captured?.aspectRatio,
      landscape: true,
      filename: `grafik_${activeConfig.id}_${todayUtc}.pdf`,
      sections: [
        {
          sectionTitle: 'Data di Balik Grafik',
          headers: payload.tableHeaders.map((h) => h.label),
          rows: payload.rows.slice(0, 60).map((row) =>
            payload.tableHeaders.map((h) => row[h.key] ?? '-')
          ),
        },
      ],
    });
    await logChartAction('Unduh PDF');
    toast.success(`Grafik "${activeConfig.nama}" berhasil diekspor ke PDF.`);
  };

  const handlePrint = async () => {
    if (payload.emptyReason) {
      toast.error('Tidak ada grafik untuk dicetak.');
      return;
    }
    await logChartAction('Cetak');
    window.print();
  };

  if (initialLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-72" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="h-[520px] rounded-[24px] lg:col-span-4" />
          <Skeleton className="h-[520px] rounded-[24px] lg:col-span-8" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Judul Halaman */}
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#12304A]">
            Grafik Pengamatan Aerologi
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Pilih jenis grafik yang ingin ditampilkan.
          </p>
        </div>
        <div className="text-xs text-[#64748B] font-mono tabular-nums">
          Acuan Waktu: <strong className="text-[#0057B8]">UTC</strong>
        </div>
      </div>

      {/* MOBILE SELECTOR (Dropdown + Horizontal Scroll Chips) */}
      <div className="no-print md:hidden space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="mobile-chart-select">Pilih Jenis Grafik</Label>
          <SelectNative
            id="mobile-chart-select"
            value={selectedId}
            onChange={(e) => handleSelectChart(e.target.value)}
            className="h-12 text-sm font-semibold"
          >
            {CHART_CATEGORIES.map((cat) => (
              <optgroup key={cat} label={CATEGORY_LETTERS[cat]}>
                {chartRegistry
                  .filter((c) => c.kategori === cat)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nama}
                    </option>
                  ))}
              </optgroup>
            ))}
          </SelectNative>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {chartRegistry.map((c) => {
            const active = c.id === selectedId;
            const Icon = c.ikon;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectChart(c.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'border-[#0057B8] bg-[#0057B8] text-white'
                    : 'border-[#E2E8F0] bg-white text-[#12304A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{c.nama}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* LAYOUT DUA BAGIAN (Desktop: Kiri Panel Pilihan, Kanan Area Grafik; Tablet: Ringkas) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* PANEL PILIHAN GRAFIK (Desktop & Tablet) */}
        <aside className="no-print hidden md:block md:col-span-4 lg:col-span-4 xl:col-span-3">
          <Card>
            <CardContent className="p-4 space-y-4 max-h-[calc(100vh-170px)] overflow-y-auto">
              {CHART_CATEGORIES.map((cat) => {
                const items = chartRegistry.filter((c) => c.kategori === cat);
                return (
                  <div key={cat} className="space-y-1.5">
                    <p className="px-2 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#64748B]">
                      {CATEGORY_LETTERS[cat]}
                    </p>
                    <div className="space-y-1">
                      {items.map((item) => {
                        const active = item.id === selectedId;
                        const Icon = item.ikon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectChart(item.id)}
                            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#0057B8] text-white shadow-xs'
                                : 'text-[#12304A] hover:bg-[#EAF4FF] hover:text-[#0057B8]'
                            }`}
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="leading-snug">{item.nama}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </aside>

        {/* AREA KANAN: FILTER + TAMPILAN GRAFIK + TABEL DATA */}
        <div className="md:col-span-8 lg:col-span-8 xl:col-span-9 space-y-5 min-w-0">
          {/* Panel Filter & Kontrol */}
          <Card className="no-print">
            <CardHeader className="pb-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SectionTitle
                  title="FILTER & KONTROL GRAFIK (UTC)"
                  infoText="Grafik diperbarui langsung saat filter atau variabel diubah."
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Filter</span>
                </Button>
              </div>

              {/* Pilihan Cepat Periode */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#64748B] mr-1">
                  Periode Cepat:
                </span>
                {[
                  { id: '7' as const, label: '7 hari' },
                  { id: '30' as const, label: '30 hari' },
                  { id: '60' as const, label: '60 hari' },
                  { id: 'month' as const, label: 'Bulan ini' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPeriodPreset(p.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activePreset === p.id
                        ? 'border-[#0057B8] bg-[#EAF4FF] text-[#0057B8]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#12304A]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Grid Input Filter Dinamis sesuai Grafik Aktif */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {activeConfig.filterDibutuhkan.periode && (
                  <>
                    <div className="space-y-1">
                      <Label>Tanggal Awal (UTC)</Label>
                      <Input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                          setStartDate(e.target.value);
                          setActivePreset('custom');
                        }}
                        className="font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Tanggal Akhir (UTC)</Label>
                      <Input
                        type="date"
                        value={endDate}
                        onChange={(e) => {
                          setEndDate(e.target.value);
                          setActivePreset('custom');
                        }}
                        className="font-mono text-xs"
                      />
                    </div>
                  </>
                )}

                {activeConfig.filterDibutuhkan.jamUtc && (
                  <div className="space-y-1">
                    <Label>Jam UTC</Label>
                    <SelectNative
                      value={jamUtc}
                      onChange={(e) =>
                        setJamUtc(
                          e.target.value as 'ALL' | '00 UTC' | '12 UTC'
                        )
                      }
                      className="text-xs"
                    >
                      <option value="ALL">Semua Jam</option>
                      <option value="00 UTC">00 UTC</option>
                      <option value="12 UTC">12 UTC</option>
                    </SelectNative>
                  </div>
                )}

                {activeConfig.filterDibutuhkan.status && (
                  <div className="space-y-1">
                    <Label>Status Pengamatan</Label>
                    <SelectNative
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(
                          e.target.value as 'ALL' | ObservationStatus
                        )
                      }
                      className="text-xs"
                    >
                      <option value="ALL">Semua Status</option>
                      <option value="Completed">Completed</option>
                      <option value="Pending">Pending</option>
                      <option value="Trouble">Trouble</option>
                    </SelectNative>
                  </div>
                )}

                {activeConfig.filterDibutuhkan.variabelTunggal && (
                  <div className="space-y-1">
                    <Label>Variabel</Label>
                    <SelectNative
                      value={variable}
                      onChange={(e) => setVariable(e.target.value)}
                      className="text-xs"
                    >
                      {HISTOGRAM_VARIABLES.map((v) => (
                        <option key={v.key} value={v.key}>
                          {v.label}
                        </option>
                      ))}
                    </SelectNative>
                  </div>
                )}

                {activeConfig.filterDibutuhkan.variabelGanda && (
                  <>
                    <div className="space-y-1">
                      <Label>Variabel Sumbu X</Label>
                      <SelectNative
                        value={scatterX}
                        onChange={(e) => setScatterX(e.target.value)}
                        className="text-xs"
                      >
                        {SCATTER_VARIABLES.map((v) => (
                          <option key={v.key} value={v.key}>
                            {v.label} ({v.satuan})
                          </option>
                        ))}
                      </SelectNative>
                    </div>
                    <div className="space-y-1">
                      <Label>Variabel Sumbu Y</Label>
                      <SelectNative
                        value={scatterY}
                        onChange={(e) => setScatterY(e.target.value)}
                        className="text-xs"
                      >
                        {SCATTER_VARIABLES.map((v) => (
                          <option key={v.key} value={v.key}>
                            {v.label} ({v.satuan})
                          </option>
                        ))}
                      </SelectNative>
                    </div>
                  </>
                )}

                {activeConfig.filterDibutuhkan.jumlahCluster && (
                  <div className="space-y-1">
                    <Label>Jumlah Cluster (K)</Label>
                    <SelectNative
                      value={String(kCluster)}
                      onChange={(e) => setKCluster(Number(e.target.value))}
                      className="text-xs font-mono"
                    >
                      <option value="2">K = 2 Cluster</option>
                      <option value="3">K = 3 Cluster</option>
                      <option value="4">K = 4 Cluster</option>
                      <option value="5">K = 5 Cluster</option>
                      <option value="6">K = 6 Cluster</option>
                    </SelectNative>
                  </div>
                )}
              </div>
            </CardHeader>
          </Card>

          {/* KARTU UTAMA GRAFIK (Area Cetak & Ekspor) */}
          <Card className="print-only-container">
            <CardHeader className="pb-3 border-b border-[#E2E8F0]">
              {/* Kop Cetak BMKG (hanya tampil saat print) */}
              <div className="hidden print:flex items-center justify-between pb-4 mb-4 border-b-2 border-[#12304A]">
                <div className="flex items-center gap-3">
                  <BmkgLogo className="h-12 w-12" />
                  <div>
                    <p className="text-[11px] font-semibold text-[#64748B]">
                      BADAN METEOROLOGI KLIMATOLOGI DAN GEOFISIKA
                    </p>
                    <p className="text-sm font-extrabold uppercase text-[#12304A]">
                      STASIUN METEOROLOGI KELAS II MINANGKABAU
                    </p>
                  </div>
                </div>
                <div className="text-right text-xs font-mono text-[#64748B]">
                  {formatUtcDateIndo(startDate, true)} –{' '}
                  {formatUtcDateIndo(endDate, true)} (UTC)
                </div>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <activeConfig.ikon className="h-5 w-5 text-[#0057B8]" />
                    <h2 className="text-lg font-extrabold text-[#12304A]">
                      {activeConfig.nama}
                    </h2>
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {activeConfig.deskripsi}
                  </p>
                </div>

                {/* Tombol Aksi pada Grafik */}
                <div className="no-print flex flex-wrap items-center gap-2">
                  <Button
                    variant={showTable ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setShowTable((prev) => !prev)}
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    <span>
                      {showTable
                        ? 'Sembunyikan Tabel Data'
                        : 'Tampilkan Tabel Data'}
                    </span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadPng}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh PNG</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadPdf}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Unduh PDF</span>
                  </Button>
                  <Button size="sm" onClick={handlePrint}>
                    <Printer className="h-3.5 w-3.5" />
                    <span>Cetak</span>
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-6 space-y-5">
              {chartSwitching ? (
                <div className="space-y-3 py-6">
                  <Skeleton className="h-[340px] w-full rounded-2xl" />
                  <div className="flex justify-center gap-2">
                    <Skeleton className="h-7 w-28" />
                    <Skeleton className="h-7 w-28" />
                  </div>
                </div>
              ) : payload.emptyReason === 'no-clustering' ? (
                <div className="py-16 text-center space-y-4 rounded-2xl border border-dashed border-[#E2E8F0] bg-[#F5FAFF]/60 px-4">
                  <Sparkles className="h-10 w-10 text-[#0057B8] mx-auto" />
                  <div className="space-y-1">
                    <p className="text-base font-bold text-[#12304A]">
                      Belum ada hasil clustering. Jalankan K-Means terlebih dahulu.
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Grafik Data Mining klasterisasi membaca hasil pengelompokan K-Means pada data RASON.
                    </p>
                  </div>
                  <Button onClick={() => navigate('/data-mining/kmeans')}>
                    <Sparkles className="h-4 w-4" />
                    <span>Buka Halaman K-Means</span>
                  </Button>
                </div>
              ) : payload.emptyReason === 'no-data' ? (
                <div className="py-16 text-center space-y-2 rounded-2xl border border-dashed border-[#E2E8F0] bg-[#F5FAFF]/60 px-4">
                  <BarChart2 className="h-10 w-10 text-[#64748B]/60 mx-auto" />
                  <p className="text-sm font-bold text-[#12304A]">
                    Tidak ada data untuk periode yang dipilih.
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Sesuaikan rentang tanggal atau ubah filter jam UTC / status pengamatan.
                  </p>
                </div>
              ) : (
                <>
                  <div ref={chartContainerRef}>
                    <GrafikRenderer
                      payload={payload}
                      hiddenKeys={hiddenSeries}
                      onToggleSeries={toggleSeries}
                    />
                  </div>

                  {payload.note && (
                    <div className="rounded-xl border border-[#0057B8]/20 bg-[#EAF4FF]/60 px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#12304A]">
                      <Info className="h-4 w-4 text-[#0057B8] shrink-0" />
                      <span>{payload.note}</span>
                    </div>
                  )}

                  {/* Tabel Data di Balik Grafik (Toggle) */}
                  {showTable && (
                    <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#12304A]">
                        TABEL DATA GRAFIK ({payload.rows.length} BARIS)
                      </p>
                      <div className="overflow-x-auto max-h-[340px] rounded-2xl border border-[#E2E8F0]">
                        <table className="w-full text-left text-xs whitespace-nowrap">
                          <thead className="bg-[#EAF4FF]/70 text-[#12304A] sticky top-0">
                            <tr className="border-b border-[#E2E8F0]">
                              {payload.tableHeaders.map((h) => (
                                <th key={h.key} className="py-2.5 px-3 font-bold">
                                  {h.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                            {payload.rows.map((row, idx) => (
                              <tr key={idx} className="hover:bg-[#F5FAFF]">
                                {payload.tableHeaders.map((h) => (
                                  <td
                                    key={h.key}
                                    className="py-2 px-3 font-mono tabular-nums text-[#1E293B]"
                                  >
                                    {row[h.key] ?? '-'}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
