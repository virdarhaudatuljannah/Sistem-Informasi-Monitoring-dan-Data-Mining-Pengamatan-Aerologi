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
      await new Promise((r) => setTimeout(r, 220));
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
    const totalRason = rasonList.length;
    const totalPibal = pibalList.length;
    const count00Utc = allObs.filter((o) => o.jam_utc === '00 UTC').length;
    const count12Utc = allObs.filter((o) => o.jam_utc === '12 UTC').length;
    const bulanIni = allObs.filter((o) =>
      o.tanggal.startsWith(currentMonthPrefix)
    ).length;
    const dataNormal = allObs.filter((o) => o.status === 'Completed').length;
    const dataTrouble = allObs.filter((o) => o.status === 'Trouble').length;

    return {
      totalRason,
      totalPibal,
      count00Utc,
      count12Utc,
      bulanIni,
      dataNormal,
      dataTrouble,
    };
  }, [rasonList, pibalList, currentMonthPrefix]);

  const todayMonitoring = useMemo(() => {
    const findStatus = (
      list: Array<{
        tanggal: string;
        jam_utc: string;
        status: ObservationStatus;
        petugas: string;
        keterangan: string;
      }>,
      jam: '00 UTC' | '12 UTC'
    ) => {
      return (
        list.find((item) => item.tanggal === todayUtc && item.jam_utc === jam) ??
        null
      );
    };

    return [
      {
        label: 'RASON 00 UTC',
        jenis: 'Radiosonde',
        record: findStatus(rasonList, '00 UTC'),
        to: '/monitoring/rason',
      },
      {
        label: 'RASON 12 UTC',
        jenis: 'Radiosonde',
        record: findStatus(rasonList, '12 UTC'),
        to: '/monitoring/rason',
      },
      {
        label: 'PIBAL 00 UTC',
        jenis: 'Pilot Balon',
        record: findStatus(pibalList, '00 UTC'),
        to: '/monitoring/pibal',
      },
      {
        label: 'PIBAL 12 UTC',
        jenis: 'Pilot Balon',
        record: findStatus(pibalList, '12 UTC'),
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-[24px]" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="h-72 rounded-[24px] lg:col-span-8" />
          <Skeleton className="h-72 rounded-[24px] lg:col-span-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Header Judul Dashboard */}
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

      {/* 7 KARTU STATISTIK */}
      <section>
        <SectionTitle
          title="RINGKASAN STATISTIK PENGAMATAN"
          infoText="Seluruh angka statistik dihitung langsung dari data RASON dan PIBAL pada penyimpanan aktif."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                  Pengamatan 00 UTC
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                  {stats.count00Utc}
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
                  Pengamatan 12 UTC
                </p>
                <p className="mt-1.5 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                  {stats.count12Utc}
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
              infoText="Status operasional jadwal 00 UTC dan 12 UTC untuk hari ini."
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
                        {slot.record?.petugas ?? 'Belum ditetapkan'}
                      </span>
                    </p>
                  </div>
                  <StatusBadge status={slot.record?.status ?? 'Pending'} />
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]/70">
                  <span className="text-[11px] text-[#64748B] truncate">
                    {slot.record?.keterangan ?? 'Jadwal pengamatan hari ini.'}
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

        {/* Kartu Pintasan Lihat Grafik */}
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
                Seluruh grafik RASON, PIBAL, perbandingan 00/12 UTC, serta visualisasi Data Mining (EDA, Boxplot, Heatmap, dan K-Means) kini terpusat di halaman Grafik dengan filter periode dan ekspor PNG/PDF.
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
