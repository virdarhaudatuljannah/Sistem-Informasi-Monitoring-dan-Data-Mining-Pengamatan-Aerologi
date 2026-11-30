import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { RasonDetailModal } from '@/src/components/rason/RasonDetailModal';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { Input, Label, SelectNative } from '@/src/components/ui/input';
import { EmptyState, Skeleton, StatusBadge } from '@/src/components/ui/status-badge';
import { exportRasonWorkbookExcel } from '@/src/lib/excelExport';
import {
  BULAN_ID,
  exportCsvSections,
  formatBulanTahunUpper,
  formatJamUtcBadge,
  formatUtcDateIndo,
  formatUtcDateNumeric,
  getTodayUtcDateString,
} from '@/src/lib/utils';
import { rasonService } from '@/src/services/rasonService';
import { settingsService } from '@/src/services/settingsService';
import {
  ObservationStatus,
  RasonObservation,
  StationSettings,
} from '@/src/types/aerologi';

const PAGE_SIZE = 12;

export function DataRasonPage() {
  const todayParts = getTodayUtcDateString().split('-').map(Number);
  const [selectedMonth, setSelectedMonth] = useState<number>(todayParts[1] || 11);
  const [selectedYear, setSelectedYear] = useState<number>(todayParts[0] || 2026);
  const [allMonthsMode, setAllMonthsMode] = useState(false);

  const [data, setData] = useState<RasonObservation[]>([]);
  const [settings, setSettings] = useState<StationSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [jamFilter, setJamFilter] = useState<'ALL' | '00' | '12'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ObservationStatus>('ALL');
  const [petugasFilter, setPetugasFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [detailRecord, setDetailRecord] = useState<RasonObservation | null>(null);

  useEffect(() => {
    Promise.all([rasonService.list(), settingsService.get()]).then(([rows, st]) => {
      setData(rows);
      setSettings(st);
      setLoading(false);
    });
  }, []);

  const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const bulanTahunLabel = allMonthsMode
    ? 'SEMUA BULAN (SEP–NOV 2026)'
    : formatBulanTahunUpper(selectedMonth, selectedYear);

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((r) => {
      if (!allMonthsMode && !r.tanggal.startsWith(monthPrefix)) return false;
      if (dateFilter && r.tanggal !== dateFilter) return false;
      if (jamFilter !== 'ALL' && r.jam_utc !== jamFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (petugasFilter !== 'ALL' && r.petugas !== petugasFilter) return false;
      if (!q) return true;
      return (
        r.no_tr.toLowerCase().includes(q) ||
        r.petugas.toLowerCase().includes(q) ||
        r.keterangan.toLowerCase().includes(q) ||
        r.tanggal.includes(q) ||
        formatUtcDateNumeric(r.tanggal).includes(q)
      );
    });
  }, [
    data,
    allMonthsMode,
    monthPrefix,
    dateFilter,
    jamFilter,
    statusFilter,
    petugasFilter,
    search,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page, totalPages]);

  useEffect(() => {
    setPage(1);
  }, [search, dateFilter, jamFilter, statusFilter, petugasFilter, selectedMonth, selectedYear, allMonthsMode]);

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
      `data_rason_${allMonthsMode ? 'semua' : monthPrefix}.xlsx`
    );
    toast.success('Export Excel Data RASON berhasil.');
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
      `data_rason_${allMonthsMode ? 'semua' : monthPrefix}.csv`,
      filtered.some((row) => row.is_simulasi)
        ? 'DATA SIMULASI — BUKAN DATA OPERASIONAL'
        : undefined
    );
    toast.success('Export CSV Data RASON berhasil.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#12304A]">
              Data RASON
            </h1>
            <span className="rounded-xl border border-[#0057B8]/25 bg-[#EAF4FF] px-3 py-1 text-xs font-extrabold tracking-wide text-[#0057B8] font-mono">
              BULAN : {bulanTahunLabel}
            </span>
          </div>
          <p className="text-sm text-[#64748B] mt-1">
            Arsip pengamatan harian &amp; balon RASON (00 &amp; 12 UTC) dengan pencarian, filter multi-kriteria, dan ekspor Excel/CSV.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExportExcel}>
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Excel</span>
          </Button>
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SelectNative
                value={String(selectedMonth)}
                onChange={(e) => {
                  setSelectedMonth(Number(e.target.value));
                  setAllMonthsMode(false);
                }}
                disabled={allMonthsMode}
                className="w-[140px] font-semibold"
              >
                {BULAN_ID.map((n, i) => (
                  <option key={n} value={i + 1}>
                    {n}
                  </option>
                ))}
              </SelectNative>
              <SelectNative
                value={String(selectedYear)}
                onChange={(e) => {
                  setSelectedYear(Number(e.target.value));
                  setAllMonthsMode(false);
                }}
                disabled={allMonthsMode}
                className="w-[95px] font-mono font-semibold"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </SelectNative>
              <Button
                variant={allMonthsMode ? 'default' : 'outline'}
                size="sm"
                onClick={() => setAllMonthsMode((p) => !p)}
              >
                {allMonthsMode ? 'Tampil Per Bulan' : 'Tampil Semua Bulan'}
              </Button>
            </div>
            <span className="text-xs text-[#64748B] font-mono">
              {filtered.length} baris ditemukan
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1">
              <Label>Pencarian</Label>
              <div className="relative">
                <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="NO TR, petugas, ket..."
                  className="pl-9"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Tanggal UTC</Label>
              <Input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Jam UTC</Label>
              <SelectNative
                value={jamFilter}
                onChange={(e) => setJamFilter(e.target.value as 'ALL' | '00' | '12')}
              >
                <option value="ALL">Semua Jam</option>
                <option value="00">00 UTC</option>
                <option value="12">12 UTC</option>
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
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : paged.length === 0 ? (
            <div className="p-6">
              <EmptyState title="Belum ada data pengamatan RASON." />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto border-t border-[#E2E8F0]">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-[#EAF4FF]/80 text-[#12304A] border-b border-[#CBD5E1]">
                    <tr>
                      <th className="py-3 px-3 font-bold">No</th>
                      <th className="py-3 px-3 font-bold">TGL</th>
                      <th className="py-3 px-3 font-bold">JAM</th>
                      <th className="py-3 px-3 font-bold">TAB/PAB</th>
                      <th className="py-3 px-3 font-bold">TCD/PCD</th>
                      <th className="py-3 px-3 font-bold">TEKANAN</th>
                      <th className="py-3 px-3 font-bold">BK / BB</th>
                      <th className="py-3 px-3 font-bold">RH</th>
                      <th className="py-3 px-3 font-bold">ANGIN</th>
                      <th className="py-3 px-3 font-bold">FREK</th>
                      <th className="py-3 px-3 font-bold">OPS s/d</th>
                      <th className="py-3 px-3 font-bold">Press</th>
                      <th className="py-3 px-3 font-bold">KET</th>
                      <th className="py-3 px-3 font-bold">NO TR</th>
                      <th className="py-3 px-3 font-bold">Petugas</th>
                      <th className="py-3 px-3 font-bold">Status</th>
                      <th className="py-3 px-3 text-right font-bold">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/80 bg-white font-mono tabular-nums">
                    {paged.map((r, i) => (
                      <tr key={r.id} className="hover:bg-[#EAF4FF]/35">
                        <td className="py-2.5 px-3 text-[#64748B]">
                          {(page - 1) * PAGE_SIZE + i + 1}
                        </td>
                        <td className="py-2.5 px-3 font-sans font-semibold text-[#12304A]">
                          {formatUtcDateIndo(r.tanggal, true)}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-[#0057B8]">
                          {formatJamUtcBadge(r.jam_utc)}
                        </td>
                        <td className="py-2.5 px-3">{r.tab_pab || '-'}</td>
                        <td className="py-2.5 px-3">{r.tcd_pcd || '-'}</td>
                        <td className="py-2.5 px-3">
                          {r.pressure !== null ? `${r.pressure.toFixed(1)} hPa` : '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          {r.bk !== null ? r.bk.toFixed(1) : '-'} /{' '}
                          {r.bb !== null ? r.bb.toFixed(1) : '-'}
                        </td>
                        <td className="py-2.5 px-3">{r.rh !== null ? `${r.rh}%` : '-'}</td>
                        <td className="py-2.5 px-3">
                          {r.arah_angin !== null ? `${r.arah_angin}°` : '-'} /{' '}
                          {r.kecepatan_angin !== null ? `${r.kecepatan_angin}kt` : '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          {r.frek !== null ? r.frek.toFixed(5) : '-'}
                        </td>
                        <td className="py-2.5 px-3 font-bold">{r.ops || '-'}</td>
                        <td className="py-2.5 px-3">
                          {r.press_akhir !== null ? r.press_akhir.toFixed(1) : '-'}
                        </td>
                        <td className="py-2.5 px-3 font-sans font-semibold">{r.keterangan || '-'}</td>
                        <td className="py-2.5 px-3 font-bold text-[#12304A]">
                          {r.no_tr || '-'}
                        </td>
                        <td className="py-2.5 px-3 font-sans">{r.petugas || '-'}</td>
                        <td className="py-2.5 px-3 font-sans">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="py-2.5 px-3 text-right font-sans">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-[#0057B8]"
                            onClick={() => setDetailRecord(r)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-[#E2E8F0] text-xs text-[#64748B]">
                <span>
                  Menampilkan{' '}
                  <strong className="text-[#12304A]">{paged.length}</strong> dari{' '}
                  <strong className="text-[#12304A]">{filtered.length}</strong> data
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Sebelumnya</span>
                  </Button>
                  <span className="font-mono">
                    {page} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <span>Berikutnya</span>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <RasonDetailModal
        record={detailRecord}
        open={Boolean(detailRecord)}
        onOpenChange={(open) => {
          if (!open) setDetailRecord(null);
        }}
      />
    </div>
  );
}
