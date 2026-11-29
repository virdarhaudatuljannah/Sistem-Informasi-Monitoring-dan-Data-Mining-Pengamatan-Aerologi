import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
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

export function MonitoringRasonPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<RasonObservation[]>([]);

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [utcFilter, setUtcFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [petugasFilter, setPetugasFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 10;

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
      if (utcFilter !== 'ALL' && r.jam_utc !== utcFilter) return false;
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
  }, [rows, search, dateFilter, utcFilter, statusFilter, petugasFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page]
  );

  const handleOpenAdd = () => {
    setEditingRecord(null);
    setStepperOpen(true);
  };

  const handleOpenEdit = (row: RasonObservation) => {
    setEditingRecord(row);
    setStepperOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    toast.info('Data sedang diproses.');
    try {
      await rasonService.remove(deleteTarget.id);
      if (user) {
        await activityService.log({
          pengguna: user.nama,
          role: user.role,
          modul: 'Monitoring RASON',
          aksi: 'Hapus Pengamatan RASON',
          detail: `Menghapus RASON ${deleteTarget.tanggal} ${deleteTarget.jam_utc} (${deleteTarget.no_tr}).`,
        });
      }
      toast.success('Data berhasil disimpan.');
      setDeleteTarget(null);
      await loadData();
    } catch {
      toast.error('Data gagal diproses.');
    }
  };

  const mapExport = () =>
    filtered.map((r, i) => ({
      No: i + 1,
      Tanggal_UTC: r.tanggal,
      Jam_UTC: r.jam_utc,
      Status: r.status,
      Petugas: r.petugas,
      Status_Data: r.status_data,
      NO_TR: r.no_tr,
      Pressure_hPa: r.pressure,
      BK_C: r.bk,
      BB_C: r.bb,
      RH_Persen: r.rh,
      Arah: r.arah_angin,
      Kec_Knot: r.kecepatan_angin,
      FREK: r.frek,
    }));

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      toast.error('Data belum lengkap.');
      return;
    }
    exportToExcel(
      mapExport(),
      `monitoring_rason_${getTodayUtcDateString()}.xlsx`,
      'Monitoring_RASON'
    );
    toast.success('Data berhasil disimpan.');
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.error('Data belum lengkap.');
      return;
    }
    exportToCsv(mapExport(), `monitoring_rason_${getTodayUtcDateString()}.csv`);
    toast.success('Data berhasil disimpan.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Monitoring RASON
          </h1>
          <p className="text-sm text-[#64748B]">
            Pemantauan pengamatan Radiosonde harian dan balon RASON (00 UTC & 12 UTC)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => navigate('/data/import?target=RASON')}
          >
            <Upload className="h-4 w-4" />
            <span>Import Excel</span>
          </Button>
          <Button variant="outline" onClick={handleExportExcel}>
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Excel</span>
          </Button>
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </Button>
          <Button onClick={handleOpenAdd}>
            <Plus className="h-4 w-4" />
            <span>Tambah Pengamatan</span>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <SectionTitle
            title="FILTER & PENCARIAN MONITORING RASON"
            rightSlot={
              <span className="text-xs font-mono text-[#64748B] tabular-nums">
                Menampilkan {filtered.length} pengamatan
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
                placeholder="Cari NO TR, petugas, ket..."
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
              aria-label="Filter tanggal UTC"
            />
            <SelectNative
              value={utcFilter}
              onChange={(e) => {
                setUtcFilter(e.target.value);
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
            <div className="space-y-2.5 py-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : paginated.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm font-bold text-[#12304A]">
                Belum ada data pengamatan RASON.
              </p>
              <Button size="sm" onClick={handleOpenAdd}>
                <Plus className="h-4 w-4" />
                <span>Tambah Pengamatan</span>
              </Button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                    <tr className="border-b border-[#E2E8F0]">
                      <th className="py-3 px-3.5 font-bold">No</th>
                      <th className="py-3 px-3.5 font-bold">Tanggal</th>
                      <th className="py-3 px-3.5 font-bold">Jam UTC</th>
                      <th className="py-3 px-3.5 font-bold">Status</th>
                      <th className="py-3 px-3.5 font-bold">Petugas</th>
                      <th className="py-3 px-3.5 font-bold">Status Data</th>
                      <th className="py-3 px-3.5 font-bold text-center">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                    {paginated.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-[#F5FAFF]">
                        <td className="py-2.5 px-3.5 font-mono text-[#64748B] tabular-nums">
                          {(page - 1) * pageSize + idx + 1}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono font-semibold text-[#12304A] tabular-nums">
                          {formatUtcDateIndo(row.tanggal)}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono">{row.jam_utc}</td>
                        <td className="py-2.5 px-3.5">
                          <StatusBadge status={row.status} />
                        </td>
                        <td className="py-2.5 px-3.5 font-medium">
                          {row.petugas}
                        </td>
                        <td className="py-2.5 px-3.5">
                          <span
                            className={
                              row.status_data === 'Lengkap'
                                ? 'text-xs font-semibold text-[#16A34A]'
                                : 'text-xs font-semibold text-[#B45309]'
                            }
                          >
                            {row.status_data}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-center">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2 text-[#0057B8]"
                              onClick={() => setDetailRecord(row)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Detail</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2 text-[#12304A]"
                              onClick={() => handleOpenEdit(row)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2 text-[#DC2626] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </Button>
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

      {/* Stepper 4 Langkah Tambah/Edit */}
      <RasonStepperModal
        open={stepperOpen}
        onOpenChange={setStepperOpen}
        editingRecord={editingRecord}
        onSaved={loadData}
      />

      {/* Detail 5 Tab RASON */}
      <RasonDetailModal
        record={detailRecord}
        open={Boolean(detailRecord)}
        onOpenChange={(o) => !o && setDetailRecord(null)}
      />

      {/* Dialog Konfirmasi Hapus */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Konfirmasi Hapus Pengamatan RASON</DialogTitle>
            <DialogDescription>
              Anda yakin ingin menghapus pengamatan RASON tanggal{' '}
              <strong className="text-[#12304A]">
                {deleteTarget?.tanggal} ({deleteTarget?.jam_utc})
              </strong>{' '}
              dengan NO TR{' '}
              <strong className="font-mono text-[#12304A]">
                {deleteTarget?.no_tr}
              </strong>
              ?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Hapus Data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
