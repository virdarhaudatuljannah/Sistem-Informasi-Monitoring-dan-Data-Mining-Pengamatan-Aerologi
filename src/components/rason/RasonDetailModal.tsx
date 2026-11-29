import React, { useEffect, useMemo, useState } from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { Activity, Cpu, History, Info, Radio, Wind } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { StatusBadge } from '@/src/components/ui/status-badge';
import {
  cn,
  formatJamUtcBadge,
  formatUtcDateIndo,
  formatUtcIsoToDisplay,
} from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { miningService } from '@/src/services/miningService';
import { ActivityLog, RasonObservation } from '@/src/types/aerologi';

export function RasonDetailModal({
  record,
  open,
  onOpenChange,
}: {
  record: RasonObservation | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  useEffect(() => {
    if (open && record) {
      activityService.list().then(setLogs);
    }
  }, [open, record]);

  const miningInfo = useMemo(() => {
    if (!record) return null;
    const ws = miningService.getWorkspace();
    const clustering = ws.clustering;
    const member = clustering?.anggota.find((a) => a.rason_id === record.id);
    const profile = member
      ? clustering?.profil_cluster.find(
          (c) => c.cluster_id === member.cluster_id
        )
      : null;
    const isOutlier =
      Boolean(record.is_outlier) ||
      Boolean(ws.preprocessing?.outlier_ids.includes(record.id));
    return { clustering, member, profile, isOutlier };
  }, [record]);

  const relatedLogs = useMemo(() => {
    if (!record) return [];
    return logs.filter(
      (l) =>
        l.detail.includes(record.tanggal) ||
        (record.no_tr && l.detail.includes(record.no_tr)) ||
        l.modul.toLowerCase().includes('rason')
    );
  }, [logs, record]);

  if (!record) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2.5">
            <span>Detail Pengamatan RASON</span>
            <span className="font-mono text-sm text-[#0057B8]">
              {record.no_tr || 'Belum ada NO TR'}
            </span>
            <StatusBadge status={record.status} />
          </DialogTitle>
          <DialogDescription>
            {formatUtcDateIndo(record.tanggal)} · {formatJamUtcBadge(record.jam_utc)} · Petugas:{' '}
            {record.petugas || '-'}
          </DialogDescription>
        </DialogHeader>

        <TabsPrimitive.Root defaultValue="overview" className="space-y-4">
          <TabsPrimitive.List className="flex flex-wrap gap-1 rounded-xl bg-[#F5F7FA] p-1 border border-[#E2E8F0]">
            {[
              { value: 'overview', label: 'Overview', icon: Info },
              { value: 'harian', label: 'Monitoring Harian', icon: Wind },
              { value: 'balon', label: 'Monitoring Balon RASON', icon: Radio },
              { value: 'mining', label: 'Data Mining', icon: Cpu },
              { value: 'history', label: 'History', icon: History },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <TabsPrimitive.Trigger
                  key={tab.value}
                  value={tab.value}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#64748B] transition-colors cursor-pointer data-[state=active]:bg-white data-[state=active]:text-[#0057B8] data-[state=active]:shadow-xs'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </TabsPrimitive.Trigger>
              );
            })}
          </TabsPrimitive.List>

          {/* TAB 1: OVERVIEW */}
          <TabsPrimitive.Content value="overview" className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3.5">
                <p className="text-[11px] text-[#64748B]">Tekanan</p>
                <p className="font-mono text-lg font-extrabold text-[#12304A]">
                  {record.pressure !== null ? `${record.pressure} hPa` : '-'}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3.5">
                <p className="text-[11px] text-[#64748B]">BK / BB</p>
                <p className="font-mono text-lg font-extrabold text-[#12304A]">
                  {record.bk ?? '-'}° / {record.bb ?? '-'}°
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3.5">
                <p className="text-[11px] text-[#64748B]">OPS s/d · Press</p>
                <p className="font-mono text-base font-extrabold text-[#12304A]">
                  {record.ops || '-'} · {record.press_akhir ?? '-'}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3.5">
                <p className="text-[11px] text-[#64748B]">Status Data</p>
                <p className="text-sm font-bold text-[#0057B8] mt-1">
                  {record.status_data}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 text-xs space-y-1.5">
              <p className="font-bold text-[#12304A]">Kode KET Balon &amp; Catatan Harian</p>
              <p className="text-[#64748B]">
                Kode Balon: <strong className="font-mono text-[#12304A]">{record.keterangan || '-'}</strong>
                {record.ket_harian ? ` · Catatan Harian: ${record.ket_harian}` : ''}
              </p>
            </div>
          </TabsPrimitive.Content>

          {/* TAB 2: MONITORING HARIAN */}
          <TabsPrimitive.Content value="harian">
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                  {[
                    ['TGL (UTC)', formatUtcDateIndo(record.tanggal)],
                    ['JAM', formatJamUtcBadge(record.jam_utc)],
                    ['TAB / PAB', record.tab_pab || '-'],
                    ['TCD / PCD', record.tcd_pcd || '-'],
                    ['B. PUTIH / TRF / PARASUT', `${record.b_putih} / ${record.trf} / ${record.parasut}`],
                    ['TEKANAN', record.pressure !== null ? `${record.pressure} hPa` : '-'],
                    ['BK / BB', `${record.bk ?? '-'} °C / ${record.bb ?? '-'} °C`],
                    ['RH', record.rh !== null ? `${record.rh} %` : '-'],
                    [
                      'ARAH / KEC',
                      `${record.arah_angin ?? '-'}° / ${record.kecepatan_angin ?? '-'} knot`,
                    ],
                    [
                      'AWAN (L / M / H)',
                      `${record.awan_l || '-'} · ${record.awan_m || '-'} · ${record.awan_h || '-'}`,
                    ],
                    ['PRESENT WEATHER', record.present_weather || '-'],
                    ['KET', record.ket_harian || '-'],
                  ].map(([k, v]) => (
                    <tr key={k}>
                      <td className="py-2 px-3.5 font-semibold text-[#64748B] w-48 bg-[#F5FAFF]">
                        {k}
                      </td>
                      <td className="py-2 px-3.5 font-mono text-[#12304A]">
                        {v}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsPrimitive.Content>

          {/* TAB 3: MONITORING BALON RASON */}
          <TabsPrimitive.Content value="balon" className="space-y-4">
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                  {[
                    ['TGL / JAM', `${formatUtcDateIndo(record.tanggal)} · ${formatJamUtcBadge(record.jam_utc)}`],
                    ['FREK', record.frek !== null ? `${record.frek.toFixed(5)} MHz` : '-'],
                    ['ΔT', record.delta_t !== null ? `${record.delta_t.toFixed(2)}` : '-'],
                    ['ΔRH', record.delta_rh !== null ? `${record.delta_rh.toFixed(1)}` : '-'],
                    ['ΔH', record.delta_h !== null ? `${record.delta_h.toFixed(1)}` : '-'],
                    ['OPS s/d', record.ops || '-'],
                    ['Press (hPa)', record.press_akhir !== null ? `${record.press_akhir.toFixed(1)}` : '-'],
                    ['KET', record.keterangan || '-'],
                    ['NO TR', record.no_tr || '-'],
                    ['PETUGAS', record.petugas || '-'],
                  ].map(([k, v]) => (
                    <tr key={k}>
                      <td className="py-2 px-3.5 font-semibold text-[#64748B] w-48 bg-[#F5FAFF]">
                        {k}
                      </td>
                      <td className="py-2 px-3.5 font-mono text-[#12304A]">
                        {v}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {record.foto_no_tr && (
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-4 space-y-2">
                <p className="text-xs font-bold text-[#12304A]">
                  FOTO NO TR ({record.foto_no_tr.name})
                </p>
                <img
                  src={record.foto_no_tr.dataUrl}
                  alt={record.foto_no_tr.name}
                  className="max-h-60 rounded-xl border border-[#E2E8F0] object-contain bg-white"
                />
              </div>
            )}
          </TabsPrimitive.Content>

          {/* TAB 4: DATA MINING */}
          <TabsPrimitive.Content value="mining" className="space-y-3">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#12304A] flex items-center gap-1.5">
                  <Activity className="h-4 w-4 text-[#0057B8]" />
                  Status Analisis K-Means Clustering
                </span>
                {miningInfo?.isOutlier && (
                  <span className="rounded-md bg-[#F59E0B]/15 px-2 py-0.5 font-bold text-[#B45309]">
                    Terdeteksi Outlier
                  </span>
                )}
              </div>

              {miningInfo?.member && miningInfo.profile ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="rounded-lg px-2.5 py-1 text-xs font-bold text-white"
                      style={{ backgroundColor: miningInfo.profile.warna }}
                    >
                      {miningInfo.profile.nama_cluster}
                    </span>
                    <span className="font-mono text-[#64748B]">
                      Jarak ke centroid: {miningInfo.member.jarak_centroid}
                    </span>
                  </div>
                  <p className="text-[#64748B]">
                    {miningInfo.profile.ringkasan}
                  </p>
                </div>
              ) : (
                <p className="text-[#64748B]">
                  Observasi ini belum dikelompokkan dalam hasil clustering aktif (atau tersisih sebagai outlier pada Preprocessing). Jalankan menu Data Mining → K-Means Clustering untuk memperbarui.
                </p>
              )}
            </div>
          </TabsPrimitive.Content>

          {/* TAB 5: HISTORY */}
          <TabsPrimitive.Content value="history">
            {relatedLogs.length === 0 ? (
              <p className="text-xs text-[#64748B] py-4">
                Belum ada log aktivitas terkait pengamatan ini.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {relatedLogs.slice(0, 15).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <div>
                      <span className="font-bold text-[#12304A]">
                        {log.aksi}
                      </span>{' '}
                      <span className="text-[#64748B]">— {log.detail}</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#64748B] shrink-0">
                      {formatUtcIsoToDisplay(log.waktu_utc)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </TabsPrimitive.Content>
        </TabsPrimitive.Root>
      </DialogContent>
    </Dialog>
  );
}
