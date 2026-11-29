import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { SelectNative } from '@/src/components/ui/input';
import {
  SectionTitle,
  Skeleton,
  StatusBadge,
} from '@/src/components/ui/status-badge';
import { formatUtcDateIndo } from '@/src/lib/utils';
import { pibalService } from '@/src/services/pibalService';
import { rasonService } from '@/src/services/rasonService';
import { PibalObservation, RasonObservation } from '@/src/types/aerologi';

export function MonitoringStatusPage() {
  const [loading, setLoading] = useState(true);
  const [rasonList, setRasonList] = useState<RasonObservation[]>([]);
  const [pibalList, setPibalList] = useState<PibalObservation[]>([]);
  const [windowDays, setWindowDays] = useState<number>(14);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [r, p] = await Promise.all([
        rasonService.list(),
        pibalService.list(),
      ]);
      setRasonList(r);
      setPibalList(p);
      setLoading(false);
    };
    load();
  }, []);

  const matrix = useMemo(() => {
    const dates = Array.from(
      new Set([
        ...rasonList.map((r) => r.tanggal),
        ...pibalList.map((p) => p.tanggal),
      ])
    )
      .sort((a, b) => b.localeCompare(a))
      .slice(0, windowDays);

    return dates.map((tanggal) => ({
      tanggal,
      rason00:
        rasonList.find((r) => r.tanggal === tanggal && r.jam_utc === '00')
          ?.status ?? 'Pending',
      rason12:
        rasonList.find((r) => r.tanggal === tanggal && r.jam_utc === '12')
          ?.status ?? 'Pending',
      pibal06:
        pibalList.find((p) => p.tanggal === tanggal && p.jam_utc === '06')
          ?.status ?? 'Pending',
      pibal18:
        pibalList.find((p) => p.tanggal === tanggal && p.jam_utc === '18')
          ?.status ?? 'Pending',
    }));
  }, [rasonList, pibalList, windowDays]);

  const summary = useMemo(() => {
    const allSlots = matrix.flatMap((m) => [
      m.rason00,
      m.rason12,
      m.pibal06,
      m.pibal18,
    ]);
    const completed = allSlots.filter((s) => s === 'Completed').length;
    const rate =
      allSlots.length > 0 ? Math.round((completed / allSlots.length) * 100) : 0;
    return { total: allSlots.length, completed, rate };
  }, [matrix]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-96 rounded-[24px]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Status Monitoring Terpadu
          </h1>
          <p className="text-sm text-[#64748B]">
            Matriks kepatuhan jadwal pengamatan RASON (00 &amp; 12 UTC) &amp; PIBAL (06 &amp; 18 UTC)
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-[#EAF4FF] px-3.5 py-2 text-xs font-semibold text-[#0057B8] font-mono tabular-nums">
            Kepatuhan: {summary.rate}% ({summary.completed}/{summary.total})
          </div>
          <SelectNative
            value={String(windowDays)}
            onChange={(e) => setWindowDays(Number(e.target.value))}
            className="w-36 text-xs"
          >
            <option value="14">14 Hari Terakhir</option>
            <option value="30">30 Hari Terakhir</option>
            <option value="60">60 Hari Terakhir</option>
            <option value="90">90 Hari Terakhir</option>
          </SelectNative>
        </div>
      </div>

      <Card>
        <CardHeader>
          <SectionTitle
            title="MATRIKS STATUS HARIAN RASON & PIBAL (UTC)"
            infoText="Memantau kelengkapan slot RASON 00/12 UTC dan PIBAL 06/18 UTC."
          />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-3 px-3 font-semibold">Tanggal (UTC)</th>
                  <th className="py-3 px-3 font-semibold">RASON 00 UTC</th>
                  <th className="py-3 px-3 font-semibold">RASON 12 UTC</th>
                  <th className="py-3 px-3 font-semibold">PIBAL 06 UTC</th>
                  <th className="py-3 px-3 font-semibold">PIBAL 18 UTC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/70">
                {matrix.map((row) => (
                  <tr key={row.tanggal} className="hover:bg-[#F5FAFF]">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#12304A] tabular-nums">
                      {formatUtcDateIndo(row.tanggal)}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={row.rason00} />
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={row.rason12} />
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={row.pibal06} />
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={row.pibal18} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
