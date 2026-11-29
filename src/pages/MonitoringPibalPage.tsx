import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import { PibalDetailModal } from '@/src/components/pibal/PibalDetailModal';
import { PibalFormModal } from '@/src/components/pibal/PibalFormModal';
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
import { validatePibalRow } from '@/src/lib/aerologiValidation';
import { exportPibalWorkbookExcel } from '@/src/lib/excelExport';
import {
  BULAN_ID,
  cn,
  exportToCsv,
  formatBulanTahunUpper,
  formatJamUtcBadge,
  formatUtcDateIndo,
  formatUtcDateNumeric,
  getTodayUtcDateString,
} from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { pibalService } from '@/src/services/pibalService';
import { settingsService } from '@/src/services/settingsService';
import {
  ObservationStatus,
  PibalObservation,
  StationSettings,
} from '@/src/types/aerologi';

export function MonitoringPibalPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const todayParts = getTodayUtcDateString().split('-').map(Number);
  const [selectedMonth, setSelectedMonth] = useState<number>(todayParts[1] || 11);
  const [selectedYear, setSelectedYear] = useState<number>(todayParts[0] || 2026);
  const [viewMode, setViewMode] = useState<'table' | 'list'>('table');

  const [data, setData] = useState<PibalObservation[]>([]);
  const [settings, setSettings] = useState<StationSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [jamFilter, setJamFilter] = useState<'ALL' | '06' | '18'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ObservationStatus>('ALL');
  const [petugasFilter, setPetugasFilter] = useState('ALL');
  const [showFilters, setShowFilters] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PibalObservation | null>(null);
  const [detailRecord, setDetailRecord] = useState<PibalObservation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PibalObservation | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [rows, st] = await Promise.all([
      pibalService.list(),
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

  const petugasList = useMemo(
    () => Array.from(new Set(data.map((d) => d.petugas).filter(Boolean))).sort(),
    [data]
  );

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
        r.petugas.toLowerCase().includes(q) ||
        r.ket_kode.toLowerCase().includes(q) ||
        r.keterangan.toLowerCase().includes(q) ||
        r.ops.toLowerCase().includes(q)
      );
    });
  }, [monthlyData, search, jamFilter, statusFilter, petugasFilter]);

  const dateGroupSpan = useMemo(() => {
    const map = new Map<string, { firstIdx: number; count: number }>();
    filtered.forEach((row, idx) => {
      const cur = map.get(row.tanggal);
      if (!cur) map.set(row.tanggal, { firstIdx: idx, count: 1 });
      else cur.count += 1;
    });
    return map;
  }, [filtered]);

  const validationMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof validatePibalRow>>();
    filtered.forEach((p) => map.set(p.id, validatePibalRow(p)));
    return map;
  }, [filtered]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, p) => ({
        b_merah: acc.b_merah + p.b_merah,
        lampion: acc.lampion + p.lampion,
      }),
      { b_merah: 0, lampion: 0 }
    );
  }, [filtered]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await pibalService.remove(deleteTarget.id);
      if (user) {
        await activityService.log({
          pengguna: user.nama,
          role: user.role,
          modul: 'Monitoring PIBAL',
          aksi: 'Hapus pengamatan PIBAL',
          detail: `Menghapus pengamatan PIBAL tanggal ${deleteTarget.tanggal} (${deleteTarget.jam_utc} UTC).`,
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
    await exportPibalWorkbookExcel(
      filtered,
      selectedMonth,
      selectedYear,
      settings,
      `monitoring_pibal_${monthPrefix}.xlsx`
    );
    toast.success('Export Excel PIBAL berhasil diunduh.');
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.error('Tidak ada data untuk diekspor.');
      return;
    }
    exportToCsv(
      filtered.map((p, idx) => ({
        No_Urut: idx + 1,
        TGL: formatUtcDateNumeric(p.tanggal),
        JAM: p.jam_utc,
        B_MERAH: p.b_merah,
        LAMPION: p.lampion,
        OPS_SD: p.ops,
        KET: p.ket_kode,
        BMKG_Soft: p.bmkg_soft,
        PETUGAS: p.petugas,
        KET_Catatan: p.keterangan,
        Status: p.status,
      })),
      `monitoring_pibal_${monthPrefix}.csv`
    );
    toast.success('Export CSV PIBAL berhasil diunduh.');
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
    return { className: '' };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#12304A]">
              Monitoring PIBAL
            </h1>
            <span className="rounded-xl border border-[#0057B8]/25 bg-[#EAF4FF] px-3 py-1 text-xs font-extrabold tracking-wide text-[#0057B8] font-mono">
              BULAN : {bulanTahunLabel}
            </span>
          </div>
          <p className="text-sm text-[#64748B] mt-1">
            Pemantauan Balon Pilot Stasiun Meteorologi Kelas II Minangkabau (06 &amp; 18 UTC) sesuai format lembar kerja PIBAL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            onClick={() => {
              setEditingRecord(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Pengamatan PIBAL</span>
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

      <Card>
        <CardHeader className="pb-4 space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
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

            <div className="flex flex-wrap items-center gap-2.5 flex-1 xl:justify-end">
              <div className="relative flex-1 min-w-[210px] max-w-xs">
                <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari petugas, kode KET, catatan..."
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
                    setJamFilter(e.target.value as 'ALL' | '06' | '18')
                  }
                >
                  <option value="ALL">Semua Jam (06 &amp; 18)</option>
                  <option value="06">06 UTC</option>
                  <option value="18">18 UTC</option>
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
                title="Belum ada data pengamatan PIBAL."
                description={`Tidak ditemukan pengamatan PIBAL pada ${BULAN_ID[selectedMonth - 1]} ${selectedYear}.`}
                action={
                  <Button
                    onClick={() => {
                      setEditingRecord(null);
                      setFormOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Pengamatan PIBAL</span>
                  </Button>
                }
              />
            </div>
          ) : viewMode === 'table' ? (
            <div className="space-y-3">
              <div className="px-5 pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                <span>
                  Klik baris untuk langsung menyunting pengamatan PIBAL. No. Urut dihitung otomatis 1..n per bulan.
                </span>
                <span className="font-mono font-semibold text-[#12304A]">
                  {filtered.length} baris ({bulanTahunLabel})
                </span>
              </div>

              <div className="overflow-x-auto border-t border-[#E2E8F0]">
                <table className="w-full border-collapse text-xs whitespace-nowrap">
                  <thead>
                    <tr className="bg-[#EAF4FF] text-[#12304A] border-b border-[#CBD5E1]">
                      <th
                        rowSpan={2}
                        className="sticky left-0 z-20 bg-[#EAF4FF] border-r border-[#CBD5E1] px-3 py-2 text-center font-extrabold min-w-[92px]"
                      >
                        TGL
                      </th>
                      <th
                        rowSpan={2}
                        className="sticky left-[92px] z-20 bg-[#EAF4FF] border-r-2 border-[#94A3B8] px-2.5 py-2 text-center font-extrabold min-w-[54px]"
                      >
                        JAM
                      </th>
                      <th
                        colSpan={2}
                        className="border-r border-[#CBD5E1] px-3 py-1.5 text-center font-extrabold"
                      >
                        FASILITAS (JUMLAH)
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-3 py-2 text-center font-extrabold"
                      >
                        OPS s/d
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-3 py-2 text-center font-extrabold"
                      >
                        KET
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-3 py-2 text-center font-extrabold"
                      >
                        BMKG Soft
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-3 py-2 text-center font-extrabold"
                      >
                        PETUGAS
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-3 py-2 text-center font-extrabold min-w-[180px]"
                      >
                        KET (catatan)
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-3 py-2 text-center font-extrabold"
                      >
                        No. Urut
                      </th>
                      <th
                        rowSpan={2}
                        className="border-r border-[#CBD5E1] px-3 py-2 text-center font-extrabold"
                      >
                        Status
                      </th>
                      <th
                        rowSpan={2}
                        className="px-3 py-2 text-center font-extrabold"
                      >
                        Action
                      </th>
                    </tr>
                    <tr className="bg-[#F5FAFF] text-[#12304A] border-b border-[#CBD5E1]">
                      <th className="border-r border-[#CBD5E1] px-3 py-1 text-center font-bold">
                        B.MERAH
                      </th>
                      <th className="border-r border-[#CBD5E1] px-3 py-1 text-center font-bold">
                        LAMPION
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#E2E8F0] bg-white font-mono tabular-nums">
                    {filtered.map((row, idx) => {
                      const grp = dateGroupSpan.get(row.tanggal);
                      const isFirstOfDate = grp?.firstIdx === idx;
                      const hlOps = cellHighlight(row.id, 'ops');
                      const hlSoft = cellHighlight(row.id, 'bmkg_soft');

                      return (
                        <tr
                          key={row.id}
                          onClick={() => {
                            setEditingRecord(row);
                            setFormOpen(true);
                          }}
                          className="hover:bg-[#EAF4FF]/45 transition-colors cursor-pointer"
                        >
                          {isFirstOfDate && (
                            <td
                              rowSpan={grp.count}
                              className="sticky left-0 z-10 bg-white border-r border-[#CBD5E1] px-3 py-2.5 text-center font-bold text-[#12304A] align-middle"
                            >
                              {formatUtcDateNumeric(row.tanggal)}
                            </td>
                          )}
                          <td className="sticky left-[92px] z-10 bg-white border-r-2 border-[#94A3B8] px-2.5 py-2.5 text-center font-bold text-[#0057B8]">
                            {row.jam_utc}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-3 py-2.5 text-center">
                            {row.b_merah}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-3 py-2.5 text-center">
                            {row.lampion}
                          </td>
                          <td
                            className={cn(
                              'border-r border-[#E2E8F0] px-3 py-2.5 text-center font-bold',
                              row.ops.toUpperCase() === 'NIL' && 'text-[#DC2626]',
                              hlOps.className
                            )}
                            title={hlOps.title}
                          >
                            {row.ops || '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-3 py-2.5 text-center font-sans font-semibold text-[#12304A]">
                            {row.ket_kode || '-'}
                          </td>
                          <td
                            className={cn(
                              'border-r border-[#E2E8F0] px-3 py-2.5 text-center',
                              hlSoft.className
                            )}
                            title={hlSoft.title}
                          >
                            {row.bmkg_soft || '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-3 py-2.5 text-left font-sans text-[#12304A]">
                            {row.petugas || '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-3 py-2.5 text-left font-sans text-[#475569] max-w-[240px] truncate">
                            {row.keterangan || '-'}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-3 py-2.5 text-center font-bold text-[#64748B]">
                            {idx + 1}
                          </td>
                          <td className="border-r border-[#E2E8F0] px-3 py-2.5 text-center font-sans">
                            <StatusBadge status={row.status} />
                          </td>
                          <td
                            className="px-3 py-2.5 text-center font-sans"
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
                                  setFormOpen(true);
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
                        colSpan={2}
                        className="sticky left-0 z-10 bg-[#EAF4FF] border-r-2 border-[#94A3B8] px-3 py-2.5 text-center tracking-widest"
                      >
                        J U M L A H
                      </td>
                      <td className="border-r border-[#CBD5E1] px-3 py-2.5 text-center font-mono text-[#0057B8]">
                        {totals.b_merah}
                      </td>
                      <td className="border-r border-[#CBD5E1] px-3 py-2.5 text-center font-mono text-[#0057B8]">
                        {totals.lampion}
                      </td>
                      <td colSpan={8} className="px-3 py-2.5 text-left text-xs font-normal text-[#64748B]">
                        Jumlah pemakaian B.MERAH &amp; LAMPION untuk {BULAN_ID[selectedMonth - 1]} {selectedYear}.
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
                    <th className="py-3 px-3 font-semibold">OPS s/d</th>
                    <th className="py-3 px-3 font-semibold">KET</th>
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
                      <td className="py-3 px-3 font-mono text-xs font-bold">
                        {row.ops || '-'}
                      </td>
                      <td className="py-3 px-3 text-xs font-semibold text-[#12304A]">
                        {row.ket_kode || '-'}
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
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-[#12304A]"
                            onClick={() => {
                              setEditingRecord(row);
                              setFormOpen(true);
                            }}
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-[#DC2626]"
                            onClick={() => setDeleteTarget(row)}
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

      <PibalFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingRecord={editingRecord}
        onSaved={loadData}
      />

      <PibalDetailModal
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
              Hapus Data Pengamatan PIBAL?
            </DialogTitle>
            <DialogDescription>
              Anda akan menghapus pengamatan PIBAL tanggal{' '}
              <strong>
                {deleteTarget
                  ? `${formatUtcDateIndo(deleteTarget.tanggal)} (${formatJamUtcBadge(deleteTarget.jam_utc)})`
                  : ''}
              </strong>
              .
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
