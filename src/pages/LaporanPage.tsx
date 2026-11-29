import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { BmkgLogo } from '@/src/components/brand/BmkgLogo';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input, Label, SelectNative } from '@/src/components/ui/input';
import {
  SectionTitle,
  Skeleton,
  StatusBadge,
} from '@/src/components/ui/status-badge';
import { exportBmkgPdf } from '@/src/lib/pdfExport';
import {
  exportToExcel,
  formatUtcDateIndo,
  getTodayUtcDateString,
  shiftUtcDate,
} from '@/src/lib/utils';
import { ALL_MINING_FEATURES, miningService } from '@/src/services/miningService';
import { pibalService } from '@/src/services/pibalService';
import { rasonService } from '@/src/services/rasonService';
import {
  MiningClusteringResult,
  MiningPreprocessingResult,
  PibalObservation,
  RasonObservation,
} from '@/src/types/aerologi';

export type LaporanMode = 'rason' | 'pibal' | 'gabungan' | 'data-mining';

const TITLES: Record<LaporanMode, { title: string; subtitle: string }> = {
  rason: {
    title: 'Laporan RASON',
    subtitle: 'Rekapitulasi Pengamatan Radiosonde (00 UTC & 12 UTC)',
  },
  pibal: {
    title: 'Laporan PIBAL',
    subtitle: 'Rekapitulasi Pengamatan Balon Pilot dengan Parameter Dinamis',
  },
  gabungan: {
    title: 'Laporan PIBAL & RASON',
    subtitle: 'Ringkasan Terpadu Status Pengamatan Harian Aerologi',
  },
  'data-mining': {
    title: 'Laporan Data Mining',
    subtitle: 'Ringkasan Hasil Pengelompokan K-Means Data Pengamatan RASON',
  },
};

export function LaporanPage({ mode }: { mode: LaporanMode }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [rasonList, setRasonList] = useState<RasonObservation[]>([]);
  const [pibalList, setPibalList] = useState<PibalObservation[]>([]);
  const [miningResult, setMiningResult] =
    useState<MiningClusteringResult | null>(null);
  const [prepResult, setPrepResult] =
    useState<MiningPreprocessingResult | null>(null);

  const today = getTodayUtcDateString();
  const [startDate, setStartDate] = useState(() => shiftUtcDate(today, -29));
  const [endDate, setEndDate] = useState(today);
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [utcFilter, setUtcFilter] = useState('ALL');
  const [petugasFilter, setPetugasFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [jenisFilter, setJenisFilter] = useState<'ALL' | 'RASON' | 'PIBAL'>(
    'ALL'
  );

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [r, p] = await Promise.all([
        rasonService.list(),
        pibalService.list(),
      ]);
      setRasonList(r);
      setPibalList(p);
      const ws = miningService.getWorkspace();
      setPrepResult(ws.preprocessing);
      let cluster = ws.clustering;
      if (!cluster && mode === 'data-mining') {
        cluster = miningService.runKMeans(r, { k: 3 });
      }
      setMiningResult(cluster);
      setLoading(false);
    };
    load();
  }, [mode]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    [...rasonList, ...pibalList].forEach((x) =>
      years.add(x.tanggal.slice(0, 4))
    );
    return Array.from(years).sort();
  }, [rasonList, pibalList]);

  const matchPeriod = (tanggal: string, jamUtc: string) => {
    if (startDate && tanggal < startDate) return false;
    if (endDate && tanggal > endDate) return false;
    if (monthFilter !== 'ALL' && tanggal.slice(5, 7) !== monthFilter)
      return false;
    if (yearFilter !== 'ALL' && tanggal.slice(0, 4) !== yearFilter)
      return false;
    if (utcFilter !== 'ALL' && jamUtc !== utcFilter) return false;
    return true;
  };

  const filteredRason = useMemo(
    () =>
      rasonList.filter((r) => {
        if (!matchPeriod(r.tanggal, r.jam_utc)) return false;
        if (petugasFilter !== 'ALL' && r.petugas !== petugasFilter)
          return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        return true;
      }),
    [rasonList, startDate, endDate, monthFilter, yearFilter, utcFilter, petugasFilter, statusFilter]
  );

  const filteredPibal = useMemo(
    () =>
      pibalList.filter((p) => {
        if (!matchPeriod(p.tanggal, p.jam_utc)) return false;
        if (petugasFilter !== 'ALL' && p.petugas !== petugasFilter)
          return false;
        if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
        return true;
      }),
    [pibalList, startDate, endDate, monthFilter, yearFilter, utcFilter, petugasFilter, statusFilter]
  );

  const combinedRows = useMemo(() => {
    const slots = new Map<
      string,
      {
        tanggal: string;
        jam_utc: string;
        rason?: RasonObservation;
        pibal?: PibalObservation;
      }
    >();

    if (jenisFilter === 'ALL' || jenisFilter === 'RASON') {
      filteredRason.forEach((r) => {
        const key = `${r.tanggal}_${r.jam_utc}`;
        const cur = slots.get(key) ?? { tanggal: r.tanggal, jam_utc: r.jam_utc };
        cur.rason = r;
        slots.set(key, cur);
      });
    }

    if (jenisFilter === 'ALL' || jenisFilter === 'PIBAL') {
      filteredPibal.forEach((p) => {
        const key = `${p.tanggal}_${p.jam_utc}`;
        const cur = slots.get(key) ?? { tanggal: p.tanggal, jam_utc: p.jam_utc };
        cur.pibal = p;
        slots.set(key, cur);
      });
    }

    return Array.from(slots.values()).sort((a, b) => {
      if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
      return b.jam_utc.localeCompare(a.jam_utc);
    });
  }, [filteredRason, filteredPibal, jenisFilter]);

  const isEmpty =
    (mode === 'rason' && filteredRason.length === 0) ||
    (mode === 'pibal' && filteredPibal.length === 0) ||
    (mode === 'gabungan' && combinedRows.length === 0) ||
    (mode === 'data-mining' && !miningResult);

  const handleExportExcel = () => {
    if (isEmpty) {
      toast.error('Tidak ada data untuk periode yang dipilih.');
      return;
    }

    if (mode === 'rason') {
      exportToExcel(
        filteredRason.map((r) => ({
          Tanggal: r.tanggal,
          Jam_UTC: r.jam_utc,
          Monitoring_Harian: `Press ${r.pressure} hPa | BK ${r.bk}°C | BB ${r.bb}°C | RH ${r.rh}% | Angin ${r.arah_angin}°/${r.kecepatan_angin}kt`,
          Monitoring_Balon_RASON: `NO TR ${r.no_tr} | FREK ${r.frek} | OPS ${r.ops} | Press ${r.press_akhir}`,
          Status: r.status,
          Petugas: r.petugas,
        })),
        `laporan_rason_${today}.xlsx`,
        'Laporan_RASON'
      );
    } else if (mode === 'pibal') {
      exportToExcel(
        filteredPibal.map((p) => ({
          Tanggal: p.tanggal,
          Jam_UTC: p.jam_utc,
          Petugas: p.petugas,
          Parameter: p.parameter_dinamis
            .map((d) => `${d.nama}: ${d.nilai}`)
            .join(' | '),
          Dokumen: p.dokumen,
          Status: p.status,
          Keterangan: p.keterangan,
        })),
        `laporan_pibal_${today}.xlsx`,
        'Laporan_PIBAL'
      );
    } else if (mode === 'gabungan') {
      exportToExcel(
        combinedRows.map((c) => ({
          Tanggal: c.tanggal,
          Jam_UTC: c.jam_utc,
          Status_RASON: c.rason?.status ?? '-',
          Status_PIBAL: c.pibal?.status ?? '-',
          Petugas: c.rason?.petugas ?? c.pibal?.petugas ?? '-',
          Ringkasan: `RASON: ${c.rason?.no_tr ?? '-'} | PIBAL: ${c.pibal?.dokumen ?? '-'}`,
        })),
        `laporan_gabungan_pibal_rason_${today}.xlsx`,
        'Gabungan'
      );
    } else if (miningResult) {
      exportToExcel(
        miningResult.anggota.map((a) => ({
          ID: a.rason_id,
          Tanggal: a.tanggal,
          Jam_UTC: a.jam_utc,
          Pressure: a.pressure,
          Temperature: a.temperature,
          RH: a.rh,
          Wind_Speed: a.wind_speed,
          Cluster: `Cluster ${a.cluster_id + 1}`,
          Jarak_Centroid: a.jarak_centroid,
        })),
        `laporan_data_mining_${today}.xlsx`,
        'Hasil_Clustering'
      );
    }
    toast.success('Laporan Excel berhasil diunduh.');
  };

  const handleExportPdf = () => {
    if (isEmpty) {
      toast.error('Tidak ada data untuk periode yang dipilih.');
      return;
    }

    if (mode === 'rason') {
      exportBmkgPdf({
        title: TITLES.rason.title,
        subtitle: TITLES.rason.subtitle,
        metaLines: [
          `Periode: ${formatUtcDateIndo(startDate, true)} s/d ${formatUtcDateIndo(endDate, true)} (UTC)`,
          `Total Baris: ${filteredRason.length}`,
        ],
        landscape: true,
        filename: `laporan_rason_${today}.pdf`,
        sections: [
          {
            headers: [
              'Tanggal',
              'Jam UTC',
              'Monitoring Harian',
              'Monitoring Balon RASON',
              'Status',
              'Petugas',
            ],
            rows: filteredRason.map((r) => [
              r.tanggal,
              r.jam_utc,
              `P:${r.pressure} | BK:${r.bk} | BB:${r.bb} | RH:${r.rh}% | ${r.arah_angin}°/${r.kecepatan_angin}kt`,
              `${r.no_tr} | F:${r.frek} | ${r.ops}`,
              r.status,
              r.petugas,
            ]),
          },
        ],
      });
    } else if (mode === 'pibal') {
      exportBmkgPdf({
        title: TITLES.pibal.title,
        subtitle: TITLES.pibal.subtitle,
        metaLines: [
          `Periode: ${formatUtcDateIndo(startDate, true)} s/d ${formatUtcDateIndo(endDate, true)} (UTC)`,
          `Total Baris: ${filteredPibal.length}`,
        ],
        landscape: true,
        filename: `laporan_pibal_${today}.pdf`,
        sections: [
          {
            headers: [
              'Tanggal',
              'Jam UTC',
              'Petugas',
              'Parameter Pengamatan',
              'Dokumen',
              'Status',
            ],
            rows: filteredPibal.map((p) => [
              p.tanggal,
              p.jam_utc,
              p.petugas,
              p.parameter_dinamis.map((d) => `${d.nama}:${d.nilai}`).join(', '),
              p.dokumen,
              p.status,
            ]),
          },
        ],
      });
    } else if (mode === 'gabungan') {
      exportBmkgPdf({
        title: TITLES.gabungan.title,
        subtitle: TITLES.gabungan.subtitle,
        metaLines: [
          `Periode: ${formatUtcDateIndo(startDate, true)} s/d ${formatUtcDateIndo(endDate, true)} (UTC)`,
          `Jenis: ${jenisFilter}`,
        ],
        landscape: true,
        filename: `laporan_gabungan_pibal_rason_${today}.pdf`,
        sections: [
          {
            headers: [
              'Tanggal',
              'Jam UTC',
              'Status RASON',
              'Status PIBAL',
              'Petugas',
              'Ringkasan',
            ],
            rows: combinedRows.map((c) => [
              c.tanggal,
              c.jam_utc,
              c.rason?.status ?? '-',
              c.pibal?.status ?? '-',
              c.rason?.petugas ?? c.pibal?.petugas ?? '-',
              `RASON: ${c.rason?.no_tr ?? '-'} | PIBAL: ${c.pibal?.dokumen ?? '-'}`,
            ]),
          },
        ],
      });
    } else if (miningResult) {
      exportBmkgPdf({
        title: TITLES['data-mining'].title,
        subtitle: TITLES['data-mining'].subtitle,
        metaLines: [
          `Periode Dataset: ${miningResult.periode_awal} s/d ${miningResult.periode_akhir} (UTC) · Jumlah Data: ${miningResult.anggota.length}`,
          `K = ${miningResult.k} · Silhouette Score = ${miningResult.silhouette_score} · Scaling = ${miningResult.metode_skala}`,
          `Fitur: ${miningResult.fitur_digunakan.join(', ')}`,
          'Catatan: K-Means digunakan untuk pengelompokan data pengamatan RASON, bukan prediksi cuaca.',
        ],
        landscape: true,
        filename: `laporan_data_mining_${today}.pdf`,
        sections: [
          {
            sectionTitle: 'Ringkasan Profil & Centroid Cluster',
            headers: [
              'Cluster',
              'Jumlah',
              'Persen',
              ...miningResult.fitur_digunakan,
              'Karakteristik',
            ],
            rows: miningResult.profil_cluster.map((c) => [
              c.nama_cluster,
              c.jumlah_anggota,
              `${c.persentase}%`,
              ...miningResult.fitur_digunakan.map((f) => c.centroid[f] ?? '-'),
              c.ringkasan,
            ]),
          },
          {
            sectionTitle: 'Hasil Pengelompokan Data RASON (30 Baris Pertama)',
            headers: [
              'ID',
              'Tanggal',
              'Jam UTC',
              'Pressure',
              'Temperature',
              'RH',
              'Wind Speed',
              'Cluster',
            ],
            rows: miningResult.anggota
              .slice(0, 30)
              .map((a) => [
                a.rason_id,
                a.tanggal,
                a.jam_utc,
                a.pressure,
                a.temperature,
                a.rh,
                a.wind_speed,
                `Cluster ${a.cluster_id + 1}`,
              ]),
          },
        ],
      });
    }

    toast.success('Laporan PDF berhasil diunduh.');
  };

  if (loading) {
    return <Skeleton className="h-96 rounded-[24px]" />;
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <Button
            variant="ghost"
            size="sm"
            className="px-0 text-xs text-[#0057B8] hover:bg-transparent"
            onClick={() => navigate('/laporan')}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Pusat Laporan</span>
          </Button>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            {TITLES[mode].title}
          </h1>
          <p className="text-sm text-[#64748B]">{TITLES[mode].subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleExportExcel}>
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Excel</span>
          </Button>
          <Button variant="outline" onClick={handleExportPdf}>
            <FileText className="h-4 w-4" />
            <span>Export PDF</span>
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            <span>Print</span>
          </Button>
        </div>
      </div>

      {/* Filter Periode untuk Laporan RASON, PIBAL, dan Gabungan */}
      {mode !== 'data-mining' && (
        <Card className="no-print">
          <CardHeader className="pb-4">
            <SectionTitle title="FILTER PERIODE & KRITERIA LAPORAN (UTC)" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="space-y-1">
                <Label>Tanggal Awal</Label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Tanggal Akhir</Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Bulan</Label>
                <SelectNative
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                >
                  <option value="ALL">Semua Bulan</option>
                  {[
                    ['01', 'Januari'],
                    ['02', 'Februari'],
                    ['03', 'Maret'],
                    ['04', 'April'],
                    ['05', 'Mei'],
                    ['06', 'Juni'],
                    ['07', 'Juli'],
                    ['08', 'Agustus'],
                    ['09', 'September'],
                    ['10', 'Oktober'],
                    ['11', 'November'],
                    ['12', 'Desember'],
                  ].map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </SelectNative>
              </div>
              <div className="space-y-1">
                <Label>Tahun</Label>
                <SelectNative
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                >
                  <option value="ALL">Semua Tahun</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </SelectNative>
              </div>
              <div className="space-y-1">
                <Label>Jam UTC</Label>
                <SelectNative
                  value={utcFilter}
                  onChange={(e) => setUtcFilter(e.target.value)}
                >
                  <option value="ALL">Semua Jam</option>
                  <option value="00 UTC">00 UTC</option>
                  <option value="12 UTC">12 UTC</option>
                </SelectNative>
              </div>

              {mode === 'gabungan' ? (
                <div className="space-y-1">
                  <Label>Jenis Pengamatan</Label>
                  <SelectNative
                    value={jenisFilter}
                    onChange={(e) =>
                      setJenisFilter(
                        e.target.value as 'ALL' | 'RASON' | 'PIBAL'
                      )
                    }
                  >
                    <option value="ALL">Semua</option>
                    <option value="RASON">RASON</option>
                    <option value="PIBAL">PIBAL</option>
                  </SelectNative>
                </div>
              ) : (
                <div className="space-y-1">
                  <Label>Status & Petugas</Label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <SelectNative
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="text-xs px-2"
                    >
                      <option value="ALL">Status</option>
                      <option value="Completed">Completed</option>
                      <option value="Pending">Pending</option>
                      <option value="Trouble">Trouble</option>
                    </SelectNative>
                    <SelectNative
                      value={petugasFilter}
                      onChange={(e) => setPetugasFilter(e.target.value)}
                      className="text-xs px-2"
                    >
                      <option value="ALL">Petugas</option>
                      <option value="Petugas A">Petugas A</option>
                      <option value="Petugas B">Petugas B</option>
                      <option value="Petugas C">Petugas C</option>
                    </SelectNative>
                  </div>
                </div>
              )}
            </div>
          </CardHeader>
        </Card>
      )}

      {/* Kertas Pratinjau & Cetak Resmi BMKG */}
      <Card className="print-only-container">
        <CardContent className="p-6 sm:p-8 space-y-6">
          {/* Kop Resmi BMKG Minangkabau */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b-2 border-[#12304A]">
            <div className="flex items-center gap-3">
              <BmkgLogo className="h-12 w-12" />
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  BADAN METEOROLOGI KLIMATOLOGI DAN GEOFISIKA
                </p>
                <h2 className="text-base font-extrabold uppercase text-[#12304A]">
                  STASIUN METEOROLOGI KELAS II MINANGKABAU
                </h2>
                <p className="text-xs text-[#64748B]">
                  Padang Pariaman · Laporan Operasional Pengamatan Aerologi
                </p>
              </div>
            </div>
            <div className="sm:text-right text-xs font-mono text-[#12304A]">
              <p className="font-bold">{TITLES[mode].title}</p>
              {mode !== 'data-mining' ? (
                <p className="text-[#64748B]">
                  Periode: {formatUtcDateIndo(startDate, true)} –{' '}
                  {formatUtcDateIndo(endDate, true)}
                </p>
              ) : (
                miningResult && (
                  <p className="text-[#64748B]">
                    Dataset: {miningResult.periode_awal} –{' '}
                    {miningResult.periode_akhir}
                  </p>
                )
              )}
            </div>
          </div>

          {isEmpty ? (
            <div className="py-12 text-center text-sm font-semibold text-[#64748B]">
              Tidak ada data untuk periode yang dipilih.
            </div>
          ) : (
            <>
              {mode === 'rason' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#EAF4FF]/60 text-[#12304A]">
                        <th className="py-2.5 px-3">Tanggal</th>
                        <th className="py-2.5 px-3">Jam UTC</th>
                        <th className="py-2.5 px-3">Monitoring Harian</th>
                        <th className="py-2.5 px-3">Monitoring Balon RASON</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Petugas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]/70">
                      {filteredRason.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {formatUtcDateIndo(r.tanggal, true)}
                          </td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {r.jam_utc}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            Press {r.pressure} hPa · BK {r.bk}°C · BB {r.bb}°C ·
                            RH {r.rh}% · {r.arah_angin}°/{r.kecepatan_angin}kt ·{' '}
                            {r.tab_pab}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            NO TR {r.no_tr} · FREK {r.frek} · {r.ops} · Press{' '}
                            {r.press_akhir}
                          </td>
                          <td className="py-2.5 px-3">
                            <StatusBadge status={r.status} />
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {r.petugas}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {mode === 'pibal' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#EAF4FF]/60 text-[#12304A]">
                        <th className="py-2.5 px-3">Tanggal</th>
                        <th className="py-2.5 px-3">Jam UTC</th>
                        <th className="py-2.5 px-3">Petugas</th>
                        <th className="py-2.5 px-3">Parameter Pengamatan</th>
                        <th className="py-2.5 px-3">Dokumen</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]/70">
                      {filteredPibal.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {formatUtcDateIndo(p.tanggal, true)}
                          </td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {p.jam_utc}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {p.petugas}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            {p.parameter_dinamis
                              .map((d) => `${d.nama}: ${d.nilai}`)
                              .join(' · ')}
                          </td>
                          <td className="py-2.5 px-3 font-mono">{p.dokumen}</td>
                          <td className="py-2.5 px-3">
                            <StatusBadge status={p.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {mode === 'gabungan' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#EAF4FF]/60 text-[#12304A]">
                        <th className="py-2.5 px-3">Tanggal</th>
                        <th className="py-2.5 px-3">Jam UTC</th>
                        <th className="py-2.5 px-3">Status RASON</th>
                        <th className="py-2.5 px-3">Status PIBAL</th>
                        <th className="py-2.5 px-3">Petugas</th>
                        <th className="py-2.5 px-3">Ringkasan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]/70">
                      {combinedRows.map((c) => (
                        <tr key={`${c.tanggal}_${c.jam_utc}`}>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {formatUtcDateIndo(c.tanggal, true)}
                          </td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {c.jam_utc}
                          </td>
                          <td className="py-2.5 px-3">
                            {c.rason ? (
                              <StatusBadge status={c.rason.status} />
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {c.pibal ? (
                              <StatusBadge status={c.pibal.status} />
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {c.rason?.petugas ?? c.pibal?.petugas ?? '-'}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-[#64748B]">
                            RASON: {c.rason?.no_tr ?? '-'} · PIBAL:{' '}
                            {c.pibal?.dokumen ?? '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {mode === 'data-mining' && miningResult && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[#0057B8]/20 bg-[#EAF4FF]/60 p-3.5 text-xs font-semibold text-[#12304A]">
                    K-Means digunakan untuk pengelompokan data pengamatan RASON, bukan prediksi cuaca.
                  </div>

                  {/* Ringkasan Dataset & Preprocessing */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-4">
                      <p className="text-[#64748B]">Jumlah Data RASON</p>
                      <p className="font-mono text-xl font-extrabold text-[#12304A] mt-1">
                        {miningResult.anggota.length}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-4">
                      <p className="text-[#64748B]">Jumlah Cluster (K)</p>
                      <p className="font-mono text-xl font-extrabold text-[#0057B8] mt-1">
                        {miningResult.k}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-4">
                      <p className="text-[#64748B]">Silhouette Score</p>
                      <p className="font-mono text-xl font-extrabold text-[#16A34A] mt-1">
                        {miningResult.silhouette_score}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-4">
                      <p className="text-[#64748B]">Preprocessing</p>
                      <p className="font-mono text-xs font-bold text-[#12304A] mt-1.5">
                        {prepResult
                          ? `${prepResult.total_bersih}/${prepResult.total_awal} bersih`
                          : 'Standar IQR'}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-[#64748B]">
                    <strong className="text-[#12304A]">Fitur Clustering:</strong>{' '}
                    {miningResult.fitur_digunakan
                      .map(
                        (fk) =>
                          ALL_MINING_FEATURES.find((m) => m.key === fk)?.label ??
                          fk
                      )
                      .join(' · ')}
                  </div>

                  {/* Visualisasi Ringkas */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="rounded-2xl border border-[#E2E8F0] p-4">
                      <p className="text-xs font-bold text-[#12304A] mb-3">
                        Distribusi Anggota per Cluster
                      </p>
                      <div className="h-[220px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={miningResult.profil_cluster}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis
                              dataKey="nama_cluster"
                              tick={{ fontSize: 11, fill: '#64748B' }}
                            />
                            <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                            <Tooltip />
                            <Bar dataKey="jumlah_anggota" name="Jumlah" radius={[6, 6, 0, 0]}>
                              {miningResult.profil_cluster.map((entry) => (
                                <Cell key={entry.cluster_id} fill={entry.warna} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#E2E8F0] p-4">
                      <p className="text-xs font-bold text-[#12304A] mb-3">
                        Visualisasi Cluster (Proyeksi PCA 2D)
                      </p>
                      <div className="h-[220px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis
                              type="number"
                              dataKey="pc1"
                              name="PC1"
                              tick={{ fontSize: 11, fill: '#64748B' }}
                            />
                            <YAxis
                              type="number"
                              dataKey="pc2"
                              name="PC2"
                              tick={{ fontSize: 11, fill: '#64748B' }}
                            />
                            <Tooltip />
                            {miningResult.profil_cluster.map((c) => (
                              <Scatter
                                key={c.cluster_id}
                                name={c.nama_cluster}
                                data={miningResult.anggota.filter(
                                  (a) => a.cluster_id === c.cluster_id
                                )}
                                fill={c.warna}
                              />
                            ))}
                          </ScatterChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  {/* Tabel Centroid */}
                  <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                        <tr className="border-b border-[#E2E8F0]">
                          <th className="py-2.5 px-3">Cluster</th>
                          <th className="py-2.5 px-3 text-right">Jumlah</th>
                          <th className="py-2.5 px-3 text-right">Persen</th>
                          {miningResult.fitur_digunakan.map((fk) => (
                            <th key={fk} className="py-2.5 px-3 text-right">
                              Centroid {fk}
                            </th>
                          ))}
                          <th className="py-2.5 px-3">Profil</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                        {miningResult.profil_cluster.map((c) => (
                          <tr key={c.cluster_id}>
                            <td className="py-2.5 px-3 font-bold">
                              {c.nama_cluster}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">
                              {c.jumlah_anggota}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">
                              {c.persentase}%
                            </td>
                            {miningResult.fitur_digunakan.map((fk) => (
                              <td
                                key={fk}
                                className="py-2.5 px-3 text-right font-mono"
                              >
                                {c.centroid[fk]}
                              </td>
                            ))}
                            <td className="py-2.5 px-3 text-[#64748B]">
                              {c.ringkasan}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
