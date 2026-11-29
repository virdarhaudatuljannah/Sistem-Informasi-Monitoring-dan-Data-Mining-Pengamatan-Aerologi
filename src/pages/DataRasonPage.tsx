import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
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
  SectionTitle,
  Skeleton,
  StatusBadge,
} from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import {
  exportToCsv,
  exportToExcel,
  formatUtcDateIndo,
  getTodayUtcDateString,
} from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { rasonService } from '@/src/services/rasonService';
import { RasonObservation } from '@/src/types/aerologi';

export function DataRasonPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<RasonObservation[]>([]);

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [jamFilter, setJamFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [petugasFilter, setPetugasFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [stepperOpen, setStepperOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<RasonObservation | null>(
    null
  );
  const [detailRecord, setDetailRecord] = useState<RasonObservation | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<RasonObservation | null>(
    null
  );

  const loadData = async () => {
    setLoading(true);
    const data = await rasonService.list();
    setRows(data);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (dateFilter && r.tanggal !== dateFilter) return false;
      if (jamFilter !== 'ALL' && r.jam_utc !== jamFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (petugasFilter !== 'ALL' && r.petugas !== petugasFilter) return false;
      if (!q) return true;
      return (
        r.tanggal.includes(q) ||
        r.no_tr.toLowerCase().includes(q) ||
        r.petugas.toLowerCase().includes(q) ||
        r.keterangan.toLowerCase().includes(q)
      );
    });
  }, [rows, search, dateFilter, jamFilter, statusFilter, petugasFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page]
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    toast.info('Data sedang diproses.');
    try {
      await rasonService.remove(deleteTarget.id);
      if (user) {
        await activityService.log({
          pengguna: user.nama,
          role: user.role,
          modul: 'Data RASON',
          aksi: 'Hapus Data',
          detail: `Menghapus data RASON ${deleteTarget.tanggal} ${deleteTarget.jam_utc} (${deleteTarget.no_tr}).`,
        });
      }
      toast.success('Data berhasil disimpan.');
      setDeleteTarget(null);
      await loadData();
    } catch {
      toast.error('Data gagal diproses.');
    }
  };

  const mapExportRows = () =>
    filtered.map((r) => ({
      Tanggal_UTC: r.tanggal,
      Jam_UTC: r.jam_utc,
      TAB_PAB: r.tab_pab,
      TCD_PCD: r.tcd_pcd,
      B_PUTIH: r.b_putih,
      TRF: r.trf,
      PARASUT: r.parasut,
      Pressure_hPa: r.pressure,
      BK_C: r.bk,
      BB_C: r.bb,
      RH_Persen: r.rh,
      Arah_Derajat: r.arah_angin,
      Kecepatan_Knot: r.kecepatan_angin,
      Awan_L: r.awan_l,
      Awan_M: r.awan_m,
      Awan_H: r.awan_h,
      Present_Weather: r.present_weather,
      FREK: r.frek,
      Delta_T: r.delta_t,
      Delta_RH: r.delta_rh,
      Delta_H: r.delta_h,
      OPS: r.ops,
      Press_Akhir: r.press_akhir,
      NO_TR: r.no_tr,
      Petugas: r.petugas,
      Status: r.status,
      Status_Data: r.status_data,
      Keterangan: r.keterangan,
    }));

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      toast.error('Data belum lengkap.');
      return;
    }
    exportToExcel(
      mapExportRows(),
      `data_rason_minangkabau_${getTodayUtcDateString()}.xlsx`,
      'RASON'
    );
    toast.success('Data berhasil disimpan.');
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.error('Data belum lengkap.');
      return;
    }
    exportToCsv(
      mapExportRows(),
      `data_rason_minangkabau_${getTodayUtcDateString()}.csv`
    );
    toast.success('Data berhasil disimpan.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Data Pengamatan RASON
          </h1>
          <p className="text-sm text-[#64748B]">
            Arsip lengkap parameter Monitoring Harian & Balon RASON (UTC)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleExportExcel}>
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Excel</span>
          </Button>
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </Button>
          <Button
            onClick={() => {
              setEditingRecord(null);
              setStepperOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Pengamatan</span>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <SectionTitle
            title="FILTER & PENCARIAN DATA RASON"
            rightSlot={
              <span className="text-xs font-mono text-[#64748B] tabular-nums">
                Total: {filtered.length} baris
              </span>
            }
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari tanggal, NO TR, petugas..."
                className="pl-10"
              />
            </div>
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
            />
            <SelectNative
              value={jamFilter}
              onChange={(e) => {
                setJamFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Semua Jam UTC</option>
              <option value="00 UTC">00 UTC</option>
              <option value="12 UTC">12 UTC</option>
            </SelectNative>
            <SelectNative
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Semua Status</option>
              <option value="Completed">Completed</option>
              <option value="Pending">Pending</option>
              <option value="Trouble">Trouble</option>
            </SelectNative>
            <SelectNative
              value={petugasFilter}
              onChange={(e) => {
                setPetugasFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Semua Petugas</option>
              <option value="Petugas A">Petugas A</option>
              <option value="Petugas B">Petugas B</option>
              <option value="Petugas C">Petugas C</option>
            </SelectNative>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="space-y-2.5 py-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : paginated.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm font-bold text-[#12304A]">
                Belum ada data pengamatan RASON.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                    <tr className="border-b border-[#E2E8F0]">
                      <th className="py-3 px-3 font-bold">Tanggal (UTC)</th>
                      <th className="py-3 px-3 font-bold">Jam</th>
                      <th className="py-3 px-3 font-bold text-right">Press</th>
                      <th className="py-3 px-3 font-bold text-right">BK</th>
                      <th className="py-3 px-3 font-bold text-right">BB</th>
                      <th className="py-3 px-3 font-bold text-right">RH</th>
                      <th className="py-3 px-3 font-bold text-right">Arah</th>
                      <th className="py-3 px-3 font-bold text-right">Kec</th>
                      <th className="py-3 px-3 font-bold text-right">FREK</th>
                      <th className="py-3 px-3 font-bold text-right">ΔT</th>
                      <th className="py-3 px-3 font-bold text-right">ΔRH</th>
                      <th className="py-3 px-3 font-bold text-right">ΔH</th>
                      <th className="py-3 px-3 font-bold">OPS</th>
                      <th className="py-3 px-3 font-bold text-right">Press Akhir</th>
                      <th className="py-3 px-3 font-bold">NO TR</th>
                      <th className="py-3 px-3 font-bold">Petugas</th>
                      <th className="py-3 px-3 font-bold">Status</th>
                      <th className="py-3 px-3 font-bold text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                    {paginated.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F5FAFF]">
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {formatUtcDateIndo(r.tanggal, true)}
                        </td>
                        <td className="py-2.5 px-3 font-mono">{r.jam_utc}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.pressure.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.bk.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.bb.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.rh}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.arah_angin}°
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.kecepatan_angin}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.frek.toFixed(5)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.delta_t.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.delta_rh.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.delta_h.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 font-mono">{r.ops}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {r.press_akhir.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#12304A]">
                          {r.no_tr}
                        </td>
                        <td className="py-2.5 px-3">{r.petugas}</td>
                        <td className="py-2.5 px-3">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailRecord(r)}
                              className="p-1.5 rounded-lg text-[#0057B8] hover:bg-[#EAF4FF] cursor-pointer"
                              title="Detail"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRecord(r);
                                setStepperOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-[#12304A] hover:bg-[#EAF4FF] cursor-pointer"
                              title="Edit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                              title="Hapus"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between pt-4 text-xs text-[#64748B]">
                <span className="font-mono tabular-nums">
                  Halaman {page} dari {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Sebelumnya
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Berikutnya
                  </Button>
                </div>
              </div>
            </>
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
        onOpenChange={(o) => !o && setDetailRecord(null)}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Konfirmasi Hapus Data</DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menghapus data RASON{' '}
              <strong className="text-[#12304A]">
                {deleteTarget?.tanggal} ({deleteTarget?.jam_utc}) —{' '}
                {deleteTarget?.no_tr}
              </strong>
              ?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              Hapus Permanen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
