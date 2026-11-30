import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Filter,
  List,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { RasonDetailModal } from '@/src/components/rason/RasonDetailModal';
import { RasonStepperModal } from '@/src/components/rason/RasonStepperModal';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input, SelectNative } from '@/src/components/ui/input';
import {
  DataCompletenessBadge,
  EmptyState,
  Skeleton,
  StatusBadge,
} from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { validateRasonRow } from '@/src/lib/aerologiValidation';
import { exportRasonWorkbookExcel } from '@/src/lib/excelExport';
import {
  BULAN_ID,
  cn,
  exportCsvSections,
  formatBulanTahunUpper,
  formatJamUtcBadge,
  formatUtcDateIndo,
  formatUtcDateNumeric,
  getTodayUtcDateString,
} from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { rasonService } from '@/src/services/rasonService';
import { settingsService } from '@/src/services/settingsService';
import {
  ObservationStatus,
  RasonObservation,
  StationSettings,
} from '@/src/types/aerologi';

function fmtNum(val: number | null | undefined, dec = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '-';
  return dec === 0 ? String(Math.round(val)) : val.toFixed(dec);
}

export function MonitoringRasonPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const todayParts = getTodayUtcDateString().split('-').map(Number);
  const [selectedMonth, setSelectedMonth] = useState<number>(todayParts[1] || 11);
  const [selectedYear, setSelectedYear] = useState<number>(todayParts[0] || 2026);
  const [viewMode, setViewMode] = useState<'table' | 'list'>('table');

  const [data, setData] = useState<RasonObservation[]>([]);
  const [settings, setSettings] = useState<StationSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [jamFilter, setJamFilter] = useState<'ALL' | '00' | '12'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ObservationStatus>('ALL');
  const [petugasFilter, setPetugasFilter] = useState('ALL');
  const [showFilters, setShowFilters] = useState(false);

  const [stepperOpen, setStepperOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<RasonObservation | null>(null);
  const [detailRecord, setDetailRecord] = useState<RasonObservation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RasonObservation | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [rows, st] = await Promise.all([
      rasonService.list(),
      settingsService.get(),
    ]);
    setData(rows);
    setSettings(st);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const bulanTahunLabel = formatBulanTahunUpper(selectedMonth, selectedYear);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([2025, 2026, 2027]);
    data.forEach((d) => {
      const y = Number(d.tanggal.slice(0, 4));
      if (y) yrs.add(y);
    });
    return Array.from(yrs).sort((a, b) => a - b);
  }, [data]);

  const petugasList = useMemo(() => {
    const set = new Set<string>();
    data.forEach((d) => {
      if (d.petugas) set.add(d.petugas);
    });
    return Array.from(set).sort();
  }, [data]);

  const monthlyData = useMemo(() => {
    return data
      .filter((r) => r.tanggal.startsWith(monthPrefix))
      .sort((a, b) => {
        if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
        return a.jam_utc.localeCompare(b.jam_utc);
      });
  }, [data, monthPrefix]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthlyData.filter((r) => {
      if (jamFilter !== 'ALL' && r.jam_utc !== jamFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (petugasFilter !== 'ALL' && r.petugas !== petugasFilter) return false;
      if (!q) return true;
      return (
        r.tanggal.includes(q) ||
        formatUtcDateNumeric(r.tanggal).includes(q) ||
        r.no_tr.toLowerCase().includes(q) ||
        r.petugas.toLowerCase().includes(q) ||
        r.keterangan.toLowerCase().includes(q) ||
        r.present_weather.toLowerCase().includes(q)
      );
    });
  }, [monthlyData, search, jamFilter, statusFilter, petugasFilter]);

  // Hitung tanggal span untuk merge TGL di Tampilan Tabel
  const dateGroupSpan = useMemo(() => {
    const map = new Map<string, { firstIdx: number; count: number }>();
    filtered.forEach((row, idx) => {
      const cur = map.get(row.tanggal);
      if (!cur) {
        map.set(row.tanggal, { firstIdx: idx, count: 1 });
      } else {
        cur.count += 1;
      }
    });
    return map;
  }, [filtered]);

  // Validasi per baris untuk highlight merah/oranye di tabel
  const validationMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof validateRasonRow>>();
    filtered.forEach((r) => {
      map.set(r.id, validateRasonRow(r, data, r.id));
    });
    return map;
  }, [filtered, data]);

  // Total Pemakaian Alat bulan ini
  const pemakaianAlat = useMemo(() => {
    return filtered.reduce(
      (acc, r) => ({
        b_putih: acc.b_putih + r.b_putih,
        trf: acc.trf + r.trf,
        parasut: acc.parasut + r.parasut,
      }),
      { b_putih: 0, trf: 0, parasut: 0 }
    );
  }, [filtered]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await rasonService.remove(deleteTarget.id);
      if (user) {
        await activityService.log({
          pengguna: user.nama,
          role: user.role,
          modul: 'Monitoring RASON',
          aksi: 'Hapus pengamatan RASON',
          detail: `Menghapus pengamatan RASON tanggal ${deleteTarget.tanggal} ${deleteTarget.jam_utc} UTC (NO TR ${deleteTarget.no_tr || '-'}).`,
          status: 'Warning',
        });
      }
      toast.success('Data berhasil dihapus.');
      setDeleteTarget(null);
      loadData();
    } catch {
      toast.error('Data gagal diproses.');
    }
  };

  const handleExportExcel = async () => {
    if (filtered.length === 0 || !settings) {
      toast.error('Tidak ada data untuk diekspor.');
      return;
    }
    await exportRasonWorkbookExcel(
      filtered,
      selectedMonth,
      selectedYear,
      settings,
      `monitoring_rason_${monthPrefix}.xlsx`
    );
    toast.success('Export Excel RASON berhasil diunduh.');
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.error('Tidak ada data untuk diekspor.');
      return;
    }
    exportCsvSections(
      [
        {
          title: `MONITORING OPERASIONAL RASON — ${bulanTahunLabel}`,
          rows: filtered.map((r, i) => ({
            No: i + 1,
            TGL: formatUtcDateNumeric(r.tanggal),
            JAM: r.jam_utc,
            TAB_PAB: r.tab_pab,
            TCD_PCD: r.tcd_pcd,
            B_PUTIH: r.b_putih,
            TRF: r.trf,
            PARASUT: r.parasut,
            KET_HARIAN: r.ket_harian,
            TEKANAN: r.pressure ?? '',
            BK: r.bk ?? '',
            BB: r.bb ?? '',
            RH: r.rh ?? '',
            ARAH: r.arah_angin ?? '',
            KEC: r.kecepatan_angin ?? '',
            AWAN_L: r.awan_l,
            AWAN_M: r.awan_m,
            AWAN_H: r.awan_h,
            PRESENT_WEATHER: r.present_weather,
          })),
        },
        {
          title: `MONITORING BALON RASON — ${bulanTahunLabel}`,
          rows: filtered.map((r, i) => ({
            No: i + 1,
            TGL: formatUtcDateNumeric(r.tanggal),
            JAM: r.jam_utc,
            FREK: r.frek ?? '',
            DELTA_T: r.delta_t ?? '',
            DELTA_RH: r.delta_rh ?? '',
            DELTA_H: r.delta_h ?? '',
            OPS_SD: r.ops,
            PRESS_AKHIR: r.press_akhir ?? '',
            KET: r.keterangan,
            NO_TR: r.no_tr,
            FOTO_NO_TR: r.foto_no_tr?.name ?? '',
            PETUGAS: r.petugas,
            STATUS: r.status,
          })),
        },
      ],
      `monitoring_rason_${monthPrefix}.csv`,
      filtered.some((row) => row.is_simulasi)
        ? 'DATA SIMULASI — BUKAN DATA OPERASIONAL'
        : undefined
    );
    toast.success('Export CSV RASON berhasil diunduh.');
  };

  const cellHighlight = (
    rowId: string,
    field: string
  ): { className: string; title?: string } => {
    const val = validationMap.get(rowId);
    if (!val) return { className: '' };
    if (val.cellErrors[field]) {
      return {
        className: 'bg-[#DC2626]/10 ring-1 ring-inset ring-[#DC2626]',
        title: val.cellErrors[field],
      };
    }
    if (val.cellWarnings[field]) {
      return {
        className: 'bg-[#F59E0B]/10 ring-1 ring-inset ring-[#F59E0B]',
        title: val.cellWarnings[field],
      };
    }
    return { className: '' };
  };

  return (
    <div className="space-y-6">
      {/* Header & Aksi Utama */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#12304A]">
              Monitoring RASON
            </h1>
            <span className="rounded-xl border border-[#0057B8]/25 bg-[#EAF4FF] px-3 py-1 text-xs font-extrabold tracking-wide text-[#0057B8] font-mono">
              BULAN : {bulanTahunLabel}
            </span>
          </div>
          <p className="text-sm text-[#64748B] mt-1">
            Monitoring Operasional &amp; Balon RASON Stasiun Meteorologi Kelas II Minangkabau (00 &amp; 12 UTC)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            onClick={() => {
              setEditingRecord(null);
              setStepperOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Pengamatan</span>
          </Button>
          <Button variant="outline" onClick={() => navigate('/data/import')}>
            <Upload className="h-4 w-4" />
            <span>Import Excel</span>
          </Button>
          <Button variant="outline" onClick={handleExportExcel}>
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Excel</span>
          </Button>
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            <span>CSV</span>
          </Button>
        </div>
      </div>

      {/* Pemilih Bulan + Tahun, Toggle Tampilan, Search & Filter */}
      <Card>
        <CardHeader className="pb-4 space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Bulan + Tahun + Toggle Tampilan */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <SelectNative
                  aria-label="Pilih Bulan"
                  value={String(selectedMonth)}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="w-[148px] font-semibold"
                >
                  {BULAN_ID.map((nama, idx) => (
                    <option key={nama} value={idx + 1}>
                      {nama}
                    </option>
                  ))}
                </SelectNative>
                <SelectNative
                  aria-label="Pilih Tahun"
                  value={String(selectedYear)}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="w-[100px] font-mono font-semibold"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </SelectNative>
              </div>

              <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F5FAFF] p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                    viewMode === 'table'
                      ? 'bg-[#0057B8] text-white shadow-xs'
                      : 'text-[#64748B] hover:text-[#12304A]'
                  )}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  <span>Tampilan Tabel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                    viewMode === 'list'
                      ? 'bg-[#0057B8] text-white shadow-xs'
                      : 'text-[#64748B] hover:text-[#12304A]'
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>Tampilan Daftar</span>
                </button>
              </div>
            </div>

            {/* Search & Filter Toggle */}
            <div className="flex flex-wrap items-center gap-2.5 flex-1 xl:justify-end">
              <div className="relative flex-1 min-w-[210px] max-w-xs">
                <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari NO TR, petugas, ket..."
                  className="pl-9"
                />
              </div>
              <Button
                variant={showFilters ? 'default' : 'outline'}
                size="sm"
                onClick={() => setShowFilters((p) => !p)}
              >
                <Filter className="h-4 w-4" />
                <span>Filter</span>
              </Button>
            </div>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-[#E2E8F0]">
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] mb-1">
                  Jam UTC
                </p>
                <SelectNative
                  value={jamFilter}
                  onChange={(e) =>
                    setJamFilter(e.target.value as 'ALL' | '00' | '12')
                  }
                >
                  <option value="ALL">Semua Jam (00 &amp; 12)</option>
                  <option value="00">00 UTC</option>
                  <option value="12">12 UTC</option>
                </SelectNative>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] mb-1">
                  Status
                </p>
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
              <div>
                <p className="text-[11px] font-semibold text-[#64748B] mb-1">
                  Petugas
                </p>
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
              <div className="flex items-end">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setJamFilter('ALL');
                    setStatusFilter('ALL');
                    setPetugasFilter('ALL');
                  }}
                >
                  Reset Filter
                </Button>
              </div>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum ada data pengamatan RASON."
                description={`Tidak ditemukan pengamatan RASON pada ${BULAN_ID[selectedMonth - 1]} ${selectedYear}.`}
                action={
                  <Button
                    onClick={() => {
                      setEditingRecord(null);
                      setStepperOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Pengamatan RASON</span>
                  </Button>
                }
              />
            </div>
          ) : viewMode === 'table' ? (
            <div className="space-y-3">
              <div className="px-5 pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                <span>
                  Klik baris untuk langsung menyunting pengamatan. Sel berbingkai merah menandakan data belum valid/lengkap; oranye menandakan peringatan (BB &gt; BK atau &gt;100mb).
                </span>
                <span className="font-mono font-semibold text-[#12304A]">
                  {filtered.length} baris ({bulanTahunLabel})
                </span>
              </div>

              <div className="overflow-x-auto border-t border-[#E2E8F0]">
                <table className="w-full border-collapse text-[11.5px] whitespace-nowrap">
                  <thead>
                    <tr className="bg-[#EAF4FF] text-[#12304A] border-b border-[#CBD5E1]">
                      <th
                        rowSpan={2}
                        className="sticky left-0 z-20 bg-[#EAF4FF] border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold min-w-[88px]"
                      >
                        TGL
                      </th>
                      <th
                        rowSpan={2}
                        className="sticky left-[88px] z-20 bg-[#EAF4FF] border-r-2 border-[#94A3B8] px-2 py-2 text-center font-extrabold min-w-[50px]"
                      >
                        JAM
                      </th>
                      <th
                        colSpan={2}
                        className="border-r border-[#CBD5E1] px-2 py-1.5 text-center font-extrabold"
                      >
                        WAKTU
                      </th>
                      <th
                        colSpan={3}
                        className="border-r border-[#CBD5E1] px-2 py-1.5 text-center font-extrabold"
                      >
                        FASILITAS
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        KET
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        TEKANAN
                      </th>
                      <th
                        colSpan={2}
                        className="border-r border-[#CBD5E1] px-2 py-1.5 text-center font-extrabold"
                      >
                        SUHU
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        RH
                      </th>
                      <th
                        colSpan={2}
                        className="border-r border-[#CBD5E1] px-2 py-1.5 text-center font-extrabold"
                      >
                        ANGIN
                      </th>
                      <th
                        colSpan={3}
                        className="border-r border-[#CBD5E1] px-2 py-1.5 text-center font-extrabold"
                      >
                        JMLH &amp; JENIS AWAN
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r-2 border-[#0057B8]/40 px-2 py-2 text-center font-extrabold"
                      >
                        PRESENT WEATHER
                      </th>
                      {/* Monitoring Balon RASON */}
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        FREK
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        ΔT
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        ΔRH
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        ΔH
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        OPS s/d
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        Press (hpa)
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        KET
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        NO TR
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        FOTO NO TR
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#DCEBFF] border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold"
                      >
                        PETUGAS
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#EAF4FF] border-r border-[#CBD5E1] px-2 py-2 text-center font-extrabold"
                      >
                        STATUS
                      </th>
                      <th
                        rowSpan={2}
                        className="bg-[#EAF4FF] px-2.5 py-2 text-center font-extrabold"
                      >
                        AKSI
                      </th>
                    </tr>
                    <tr className="bg-[#F5FAFF] text-[#12304A] border-b border-[#CBD5E1]">
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">TAB/PAB</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">TCD/PCD</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">B. PUTIH</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">TRF</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">PARASUT</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">BK</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">BB</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">ARAH</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">KEC</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">L</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">M</th>
                      <th className="border-r border-[#CBD5E1] px-2 py-1 text-center font-bold">H</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#E2E8F0] bg-white font-mono tabular-nums">
                    {filtered.map((row, idx) => {
                      const grp = dateGroupSpan.get(row.tanggal);
                      const isFirstOfDate = grp?.firstIdx === idx;
                      const val = validationMap.get(row.id);

                      const hlTab = cellHighlight(row.id, 'tab_pab');
                      const hlTcd = cellHighlight(row.id, 'tcd_pcd');
                      const hlPress = cellHighlight(row.id, 'pressure');
                      const hlBb = cellHighlight(row.id, 'bb');
                      const hlRh = cellHighlight(row.id, 'rh');
                      const hlArah = cellHighlight(row.id, 'arah_angin');
                      const hlOps = cellHighlight(row.id, 'ops');
                      const hlNoTr = cellHighlight(row.id, 'no_tr');

                      return (
                        <tr
                          key={row.id}
                          onClick={() => {
                            setEditingRecord(row);
                            setStepperOpen(true);
                          }}
                          className="hover:bg-[#EAF4FF]/45 transition-colors cursor-pointer"
                        >
                          {isFirstOfDate && (
                            <td
                              rowSpan={grp.count}
                              className="sticky left-0 z-10 bg-white border-r border-[#CBD5E1] px-2.5 py-2 text-center font-bold text-[#12304A] align-middle"
                            >
                              {formatUtcDateNumeric(row.tanggal)}
                            </td>
                          )}
                          <td className="sticky left-[88px] z-10 bg-white border-r-2 border-[#94A3B8] px-2 py-2 text-center font-bold text-[#0057B8]">
                            {row.jam_utc}
                          </td>
                          <td className={cn('border-r border-[#E2E8F0] px-2 py-2 text-center', hlTab.className)} title={hlTab.title}>
                            {row.tab_pab || '-'}
                          </td>
                          <td className={cn('border-r border-[#E2E8F0] px-2 py-2 text-center', hlTcd.className)} title={hlTcd.title}>
                            {row.tcd_pcd || '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">{row.b_putih}</td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">{row.trf}</td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">{row.parasut}</td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center font-sans">{row.ket_harian || '-'}</td>
                          <td className={cn('border-r border-[#E2E8F0] px-2 py-2 text-center', hlPress.className)} title={hlPress.title}>
                            {fmtNum(row.pressure, 1)}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">{fmtNum(row.bk, 1)}</td>
                          <td className={cn('border-r border-[#E2E8F0] px-2 py-2 text-center', hlBb.className)} title={hlBb.title}>
                            {fmtNum(row.bb, 1)}
                          </td>
                          <td className={cn('border-r border-[#E2E8F0] px-2 py-2 text-center', hlRh.className)} title={hlRh.title}>
                            {row.rh ?? '-'}
                          </td>
                          <td className={cn('border-r border-[#E2E8F0] px-2 py-2 text-center', hlArah.className)} title={hlArah.title}>
                            {row.arah_angin ?? '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">{fmtNum(row.kecepatan_angin, 1)}</td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center font-sans">{row.awan_l || '-'}</td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center font-sans">{row.awan_m || '-'}</td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center font-sans">{row.awan_h || '-'}</td>
                          <td className="border-r-2 border-[#0057B8]/40 px-2 py-2 text-center">{row.present_weather || '-'}</td>

                          {/* Balon RASON */}
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">{fmtNum(row.frek, 5)}</td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">{fmtNum(row.delta_t, 2)}</td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">{fmtNum(row.delta_rh, 1)}</td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">{fmtNum(row.delta_h, 1)}</td>
                          <td
                            className={cn(
                              'border-r border-[#E2E8F0] px-2 py-2 text-center font-bold',
                              row.ops.toUpperCase() === 'NIL' && 'text-[#DC2626]',
                              hlOps.className
                            )}
                            title={hlOps.title}
                          >
                            {row.ops || '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center">
                            {row.press_akhir !== null ? row.press_akhir.toFixed(1) : '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center font-sans font-semibold">
                            {row.keterangan || '-'}
                          </td>
                          <td className={cn('border-r border-[#E2E8F0] px-2 py-2 text-center font-semibold text-[#12304A]', hlNoTr.className)} title={hlNoTr.title}>
                            {row.no_tr || '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center font-sans">
                            {row.foto_no_tr ? (
                              <span className="text-[#0057B8] underline">{row.foto_no_tr.name.slice(0, 12)}</span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-2 text-left font-sans text-[#12304A]">
                            {row.petugas || '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-2 py-2 text-center font-sans">
                            <div className="inline-flex items-center gap-1">
                              <StatusBadge status={row.status} />
                              {val && val.warningMessages.length > 0 && (
                                <span title={val.warningMessages.join(' | ')}>
                                  <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B]" />
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className="px-2.5 py-2 text-center font-sans"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-[#0057B8]"
                                onClick={() => setDetailRecord(row)}
                                title="Detail"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-[#12304A]"
                                onClick={() => {
                                  setEditingRecord(row);
                                  setStepperOpen(true);
                                }}
                                title="Edit"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-[#DC2626]"
                                onClick={() => setDeleteTarget(row)}
                                title="Hapus"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    <tr className="bg-[#EAF4FF]/80 border-t-2 border-[#0057B8]/30 font-extrabold text-[#12304A]">
                      <td
                        colSpan={4}
                        className="sticky left-0 z-10 bg-[#EAF4FF] border-r border-[#CBD5E1] px-3 py-2.5 text-center"
                      >
                        Pemakaian Alat ({BULAN_ID[selectedMonth - 1]})
                      </td>
                      <td className="border-r border-[#CBD5E1] px-2 py-2.5 text-center font-mono text-[#0057B8]">
                        {pemakaianAlat.b_putih}
                      </td>
                      <td className="border-r border-[#CBD5E1] px-2 py-2.5 text-center font-mono text-[#0057B8]">
                        {pemakaianAlat.trf}
                      </td>
                      <td className="border-r border-[#CBD5E1] px-2 py-2.5 text-center font-mono text-[#0057B8]">
                        {pemakaianAlat.parasut}
                      </td>
                      <td colSpan={23} className="px-3 py-2.5 text-left text-xs font-normal text-[#64748B]">
                        Total pemakaian fasilitas B. PUTIH, TRF, dan PARASUT terhitung otomatis dari baris yang tampil.
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-[#E2E8F0]">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-[#F5FAFF] text-[#64748B] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">No</th>
                    <th className="py-3 px-3 font-semibold">Tanggal (UTC)</th>
                    <th className="py-3 px-3 font-semibold">Jam UTC</th>
                    <th className="py-3 px-3 font-semibold">NO TR</th>
                    <th className="py-3 px-3 font-semibold">OPS s/d (ft)</th>
                    <th className="py-3 px-3 font-semibold">Press Akhir</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-3 font-semibold">Petugas</th>
                    <th className="py-3 px-3 font-semibold">Status Data</th>
                    <th className="py-3 px-4 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/80 bg-white">
                  {filtered.map((row, idx) => (
                    <tr
                      key={row.id}
                      className="hover:bg-[#EAF4FF]/35 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-[#64748B]">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3 font-medium text-[#12304A]">
                        {formatUtcDateIndo(row.tanggal)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold text-[#0057B8]">
                        {formatJamUtcBadge(row.jam_utc)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-bold text-[#12304A]">
                        {row.no_tr || '-'}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs">
                        {row.ops || '-'}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs">
                        {row.press_akhir !== null ? `${row.press_akhir.toFixed(1)} hPa` : '-'}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="py-3 px-3 text-xs text-[#1E293B]">
                        {row.petugas || '-'}
                      </td>
                      <td className="py-3 px-3">
                        <DataCompletenessBadge status={row.status_data} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-[#0057B8]"
                            onClick={() => setDetailRecord(row)}
                            title="Detail"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-[#12304A]"
                            onClick={() => {
                              setEditingRecord(row);
                              setStepperOpen(true);
                            }}
                            title="Edit"
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-[#DC2626]"
                            onClick={() => setDeleteTarget(row)}
                            title="Hapus"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <RasonStepperModal
        open={stepperOpen}
        onOpenChange={setStepperOpen}
        editingRecord={editingRecord}
        onSaved={loadData}
      />

      <RasonDetailModal
        record={detailRecord}
        open={Boolean(detailRecord)}
        onOpenChange={(open) => {
          if (!open) setDetailRecord(null);
        }}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#DC2626]">
              Hapus Data Pengamatan RASON?
            </DialogTitle>
            <DialogDescription>
              Anda akan menghapus pengamatan tanggal{' '}
              <strong>
                {deleteTarget
                  ? `${formatUtcDateIndo(deleteTarget.tanggal)} (${formatJamUtcBadge(deleteTarget.jam_utc)})`
                  : ''}
              </strong>{' '}
              dengan NO TR{' '}
              <strong className="font-mono">{deleteTarget?.no_tr || '-'}</strong>.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              Ya, Hapus Data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
