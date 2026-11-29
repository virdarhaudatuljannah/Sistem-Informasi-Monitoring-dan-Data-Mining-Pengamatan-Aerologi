import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, History, Search } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { Input, SelectNative } from '@/src/components/ui/input';
import {
  ActivityStatusBadge,
  SectionTitle,
  Skeleton,
} from '@/src/components/ui/status-badge';
import { formatUtcDateIndo } from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { ActivityLog } from '@/src/types/aerologi';

const PAGE_SIZE = 15;

export function RiwayatAktivitasPage() {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState('ALL');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const data = await activityService.list();
      setLogs(data);
      setLoading(false);
    };
    load();
  }, []);

  const uniqueUsers = useMemo(
    () => Array.from(new Set(logs.map((l) => l.pengguna))).sort(),
    [logs]
  );

  const uniqueModules = useMemo(
    () => Array.from(new Set(logs.map((l) => l.modul))).sort(),
    [logs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (userFilter !== 'ALL' && l.pengguna !== userFilter) return false;
      if (moduleFilter !== 'ALL' && l.modul !== moduleFilter) return false;
      if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.pengguna.toLowerCase().includes(q) ||
        l.modul.toLowerCase().includes(q) ||
        l.aksi.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q)
      );
    });
  }, [logs, search, userFilter, moduleFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, userFilter, moduleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const parseUtcParts = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      return { tanggal: '-', jam: '-' };
    }
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const min = String(d.getUTCMinutes()).padStart(2, '0');
    const ss = String(d.getUTCSeconds()).padStart(2, '0');
    return {
      tanggal: formatUtcDateIndo(`${yyyy}-${mm}-${dd}`, true),
      jam: `${hh}:${min}:${ss} UTC`,
    };
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#12304A]">
          Riwayat Aktivitas Sistem
        </h1>
        <p className="text-sm text-[#64748B]">
          Rekam jejak otomatis seluruh aktivitas pengguna di sistem (menggunakan stempel waktu UTC)
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3 space-y-3">
          <SectionTitle
            title="LOG AUDIT OPERASIONAL"
            rightSlot={
              <span className="text-xs font-mono text-[#64748B] tabular-nums">
                {filtered.length} catatan
              </span>
            }
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari aktivitas atau detail data..."
                className="pl-10"
              />
            </div>
            <SelectNative
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
            >
              <option value="ALL">Semua User</option>
              {uniqueUsers.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </SelectNative>
            <SelectNative
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
            >
              <option value="ALL">Semua Module</option>
              {uniqueModules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </SelectNative>
            <SelectNative
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Semua Status</option>
              <option value="Success">Success</option>
              <option value="Warning">Warning</option>
              <option value="Failed">Failed</option>
            </SelectNative>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : paginated.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <History className="h-8 w-8 text-[#64748B]/50 mx-auto" />
              <p className="text-sm font-semibold text-[#12304A]">
                Belum ada riwayat aktivitas yang sesuai dengan filter.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                    <tr className="border-b border-[#E2E8F0]">
                      <th className="py-3 px-3 font-bold">Tanggal</th>
                      <th className="py-3 px-3 font-bold">Jam (UTC)</th>
                      <th className="py-3 px-3 font-bold">User</th>
                      <th className="py-3 px-3 font-bold">Module</th>
                      <th className="py-3 px-3 font-bold">Aktivitas</th>
                      <th className="py-3 px-3 font-bold">Data</th>
                      <th className="py-3 px-3 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                    {paginated.map((item) => {
                      const { tanggal, jam } = parseUtcParts(item.waktu_utc);
                      return (
                        <tr key={item.id} className="hover:bg-[#F5FAFF]">
                          <td className="py-2.5 px-3 font-mono text-[#12304A] tabular-nums">
                            {tanggal}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#64748B] tabular-nums">
                            {jam}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-[#12304A]">
                              {item.pengguna}
                            </span>
                            <span className="ml-1.5 text-[10px] font-mono font-bold text-[#0057B8]">
                              ({item.role})
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#12304A]">
                            {item.modul}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#12304A]">
                            {item.aksi}
                          </td>
                          <td className="py-2.5 px-3 text-[#64748B] max-w-[360px] truncate" title={item.detail}>
                            {item.detail}
                          </td>
                          <td className="py-2.5 px-3">
                            <ActivityStatusBadge status={item.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
                <span>
                  Halaman <strong className="text-[#12304A]">{page}</strong> dari{' '}
                  <strong className="text-[#12304A]">{totalPages}</strong> (
                  {filtered.length} catatan)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Sebelumnya</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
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
    </div>
  );
}
