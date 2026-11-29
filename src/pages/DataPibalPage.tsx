import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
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
import { pibalService } from '@/src/services/pibalService';
import { PibalObservation } from '@/src/types/aerologi';

export function DataPibalPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<PibalObservation[]>([]);

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [jamFilter, setJamFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [petugasFilter, setPetugasFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PibalObservation | null>(
    null
  );
  const [detailRecord, setDetailRecord] = useState<PibalObservation | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<PibalObservation | null>(
    null
  );

  const loadData = async () => {
    setLoading(true);
    const data = await pibalService.list();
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
        r.petugas.toLowerCase().includes(q) ||
        r.dokumen.toLowerCase().includes(q) ||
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
      await pibalService.remove(deleteTarget.id);
      if (user) {
        await activityService.log({
          pengguna: user.nama,
          role: user.role,
          modul: 'Data PIBAL',
          aksi: 'Hapus Data',
          detail: `Menghapus data PIBAL ${deleteTarget.tanggal} ${deleteTarget.jam_utc}.`,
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
    filtered.map((r) => {
      const dynamicCols: Record<string, string> = {};
      r.parameter_dinamis.forEach((p) => {
        dynamicCols[p.nama] = p.nilai;
      });
      return {
        Tanggal_UTC: r.tanggal,
        Jam_UTC: r.jam_utc,
        Status: r.status,
        Status_Data: r.status_data,
        Petugas: r.petugas,
        Dokumen: r.dokumen,
        Keterangan: r.keterangan,
        ...dynamicCols,
      };
    });

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      toast.error('Data belum lengkap.');
      return;
    }
    exportToExcel(
      mapExportRows(),
      `data_pibal_minangkabau_${getTodayUtcDateString()}.xlsx`,
      'PIBAL'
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
      `data_pibal_minangkabau_${getTodayUtcDateString()}.csv`
    );
    toast.success('Data berhasil disimpan.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Data Pengamatan PIBAL
          </h1>
          <p className="text-sm text-[#64748B]">
            Arsip terstruktur PIBAL dengan parameter dinamis fleksibel tanpa mencampur field RASON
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
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Data PIBAL</span>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <SectionTitle
            title="FILTER & ARSIP DATA PIBAL"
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
                placeholder="Cari tanggal, petugas, dokumen..."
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
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-bold text-[#12304A]">
                Belum ada data pengamatan PIBAL.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                    <tr className="border-b border-[#E2E8F0]">
                      <th className="py-3 px-3 font-bold">Tanggal (UTC)</th>
                      <th className="py-3 px-3 font-bold">Jam UTC</th>
                      <th className="py-3 px-3 font-bold">Status</th>
                      <th className="py-3 px-3 font-bold">Petugas</th>
                      <th className="py-3 px-3 font-bold">Status Data</th>
                      <th className="py-3 px-3 font-bold">Dokumen</th>
                      <th className="py-3 px-3 font-bold">Parameter Dinamis (Demo)</th>
                      <th className="py-3 px-3 font-bold">Keterangan</th>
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
                        <td className="py-2.5 px-3">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="py-2.5 px-3">{r.petugas}</td>
                        <td className="py-2.5 px-3 font-semibold text-[#12304A]">
                          {r.status_data}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#0057B8]">
                          <span className="inline-flex items-center gap-1">
                            <FileText className="h-3.5 w-3.5" />
                            {r.dokumen}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[#12304A]">
                          {r.parameter_dinamis.map((p, idx) => (
                            <span key={p.id}>
                              {idx > 0 && ' · '}
                              <span className="text-[#64748B]">{p.nama}:</span>{' '}
                              <strong className="font-mono">{p.nilai}</strong>
                            </span>
                          ))}
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B] max-w-[240px] truncate">
                          {r.keterangan}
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
                                setFormOpen(true);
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

      <PibalFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingRecord={editingRecord}
        onSaved={loadData}
      />

      <PibalDetailModal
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
            <DialogTitle>Konfirmasi Hapus Data PIBAL</DialogTitle>
            <DialogDescription>
              Hapus arsip PIBAL tanggal{' '}
              <strong className="text-[#12304A]">
                {deleteTarget?.tanggal} ({deleteTarget?.jam_utc})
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
