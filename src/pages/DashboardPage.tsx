import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Radio,
  Wind,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import {
  SectionTitle,
  Skeleton,
  StatusBadge,
} from '@/src/components/ui/status-badge';
import { formatUtcDateIndo, getTodayUtcDateString } from '@/src/lib/utils';
import { pibalService } from '@/src/services/pibalService';
import { rasonService } from '@/src/services/rasonService';
import {
  ObservationStatus,
  PibalObservation,
  RasonObservation,
} from '@/src/types/aerologi';

export function DashboardPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [rasonList, setRasonList] = useState<RasonObservation[]>([]);
  const [pibalList, setPibalList] = useState<PibalObservation[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const [rason, pibal] = await Promise.all([
        rasonService.list(),
        pibalService.list(),
      ]);
      if (active) {
        setRasonList(rason);
        setPibalList(pibal);
        setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const todayUtc = getTodayUtcDateString();
  const currentMonthPrefix = todayUtc.slice(0, 7);

  const stats = useMemo(() => {
    const allObs = [...rasonList, ...pibalList];
    return {
      totalRason: rasonList.length,
      totalPibal: pibalList.length,
      rason00: rasonList.filter((r) => r.jam_utc === '00').length,
      rason12: rasonList.filter((r) => r.jam_utc === '12').length,
      pibal06: pibalList.filter((p) => p.jam_utc === '06').length,
      pibal18: pibalList.filter((p) => p.jam_utc === '18').length,
      bulanIni: allObs.filter((o) => o.tanggal.startsWith(currentMonthPrefix)).length,
      dataNormal: allObs.filter((o) => o.status === 'Completed').length,
      dataTrouble: allObs.filter((o) => o.status === 'Trouble').length,
    };
  }, [rasonList, pibalList, currentMonthPrefix]);

  const todayMonitoring = useMemo(() => {
    const findSlot = <
      T extends {
        tanggal: string;
        jam_utc: string;
        status: ObservationStatus;
        petugas: string;
        keterangan: string;
      },
    >(
      list: T[],
      jam: string
    ) => list.find((item) => item.tanggal === todayUtc && item.jam_utc === jam) ?? null;

    return [
      {
        label: 'RASON 00 UTC',
        jenis: 'Radiosonde',
        record: findSlot(rasonList, '00'),
        to: '/monitoring/rason',
      },
      {
        label: 'RASON 12 UTC',
        jenis: 'Radiosonde',
        record: findSlot(rasonList, '12'),
        to: '/monitoring/rason',
      },
      {
        label: 'PIBAL 06 UTC',
        jenis: 'Pilot Balon',
        record: findSlot(pibalList, '06'),
        to: '/monitoring/pibal',
      },
      {
        label: 'PIBAL 18 UTC',
        jenis: 'Pilot Balon',
        record: findSlot(pibalList, '18'),
        to: '/monitoring/pibal',
      },
    ];
  }, [rasonList, pibalList, todayUtc]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-80" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-[24px]" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#12304A]">
            Dashboard Monitoring Aerologi
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Stasiun Meteorologi Kelas II Minangkabau Padang Pariaman
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#64748B]">
          <span>Referensi Pengamatan:</span>
          <span className="font-mono font-bold text-[#0057B8] tabular-nums">
            {formatUtcDateIndo(todayUtc)} (UTC)
          </span>
        </div>
      </div>

      {/* 9 KARTU STATISTIK */}
      <section>
        <SectionTitle
          title="RINGKASAN STATISTIK PENGAMATAN"
          infoText="Statistik RASON (00 & 12 UTC) dan PIBAL (06 & 18 UTC) dari penyimpanan aktif."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card>
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  Total Pengamatan RASON
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                  {stats.totalRason}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#0057B8]">
                <Radio className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  Total Pengamatan PIBAL
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                  {stats.totalPibal}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#1677C8]">
                <Wind className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  Data Bulan Ini
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                  {stats.bulanIni}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#0057B8]">
                <Calendar className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  RASON 00 UTC
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                  {stats.rason00}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0057B8]/10 text-[#0057B8]">
                <Clock className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  RASON 12 UTC
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                  {stats.rason12}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1677C8]/12 text-[#1677C8]">
                <Clock className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  PIBAL 06 UTC
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                  {stats.pibal06}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0EA5E9]/12 text-[#0EA5E9]">
                <Clock className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  PIBAL 18 UTC
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                  {stats.pibal18}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0EA5E9]/12 text-[#0057B8]">
                <Clock className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  Data Normal
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#16A34A] tabular-nums">
                  {stats.dataNormal}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#16A34A]/12 text-[#16A34A]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  Data Trouble
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#DC2626] tabular-nums">
                  {stats.dataTrouble}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#DC2626]/12 text-[#DC2626]">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* STATUS MONITORING HARI INI & KARTU PINTASAN LIHAT GRAFIK */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Card className="lg:col-span-8">
          <CardHeader className="pb-2">
            <SectionTitle
              title="STATUS MONITORING HARI INI (UTC)"
              infoText="Status operasional jadwal RASON (00 & 12 UTC) dan PIBAL (06 & 18 UTC) hari ini."
              rightSlot={
                <span className="text-xs font-mono font-semibold text-[#0057B8] tabular-nums">
                  {formatUtcDateIndo(todayUtc)}
                </span>
              }
            />
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {todayMonitoring.map((slot) => (
              <div
                key={slot.label}
                className="flex flex-col justify-between gap-3 rounded-[16px] border border-[#E2E8F0] bg-[#F5FAFF]/80 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#12304A]">
                      {slot.label}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      {slot.jenis} · Petugas:{' '}
                      <span className="font-semibold text-[#1E293B]">
                        {slot.record?.petugas || 'Belum ditetapkan'}
                      </span>
                    </p>
                  </div>
                  <StatusBadge status={slot.record?.status ?? 'Pending'} />
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]/70">
                  <span className="text-[11px] text-[#64748B] truncate">
                    {slot.record?.keterangan || 'Menunggu pencatatan jadwal hari ini.'}
                  </span>
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() => navigate(slot.to)}
                  >
                    Kelola
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4 flex flex-col justify-between bg-[#F5FAFF]/90">
          <CardHeader className="pb-2">
            <SectionTitle title="VISUALISASI DATA" />
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#0057B8] border border-[#0057B8]/15">
                <BarChart3 className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-extrabold text-[#12304A]">
                Lihat Grafik
              </h3>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Seluruh grafik RASON (termasuk ketinggian, &lt;100mb/&lt;30mb, KET balon, dan pemakaian alat), PIBAL (06 &amp; 18 UTC), serta Data Mining terpusat di halaman Grafik.
              </p>
            </div>
            <Button onClick={() => navigate('/grafik')} className="w-full">
              <span>Buka Halaman Grafik</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
