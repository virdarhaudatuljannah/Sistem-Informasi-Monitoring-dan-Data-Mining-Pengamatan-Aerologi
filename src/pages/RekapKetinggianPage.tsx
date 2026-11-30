import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { BmkgLogo } from '@/src/components/brand/BmkgLogo';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { SelectNative } from '@/src/components/ui/input';
import { Skeleton } from '@/src/components/ui/status-badge';
import { exportRekapKetinggianExcel } from '@/src/lib/excelExport';
import { exportBmkgPdf } from '@/src/lib/pdfExport';
import { computeRekapPibal, computeRekapRason } from '@/src/lib/rekapKetinggian';
import {
  BULAN_ID,
  formatBulanTahunUpper,
  getTodayUtcDateString,
} from '@/src/lib/utils';
import { pibalService } from '@/src/services/pibalService';
import { rasonService } from '@/src/services/rasonService';
import { settingsService } from '@/src/services/settingsService';
import {
  PibalObservation,
  RasonObservation,
  StationSettings,
} from '@/src/types/aerologi';

export function RekapKetinggianPage() {
  const todayParts = getTodayUtcDateString().split('-').map(Number);
  const [selectedMonth, setSelectedMonth] = useState<number>(todayParts[1] || 11);
  const [selectedYear, setSelectedYear] = useState<number>(todayParts[0] || 2026);

  const [rasonList, setRasonList] = useState<RasonObservation[]>([]);
  const [pibalList, setPibalList] = useState<PibalObservation[]>([]);
  const [settings, setSettings] = useState<StationSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      rasonService.list(),
      pibalService.list(),
      settingsService.get(),
    ]).then(([r, p, st]) => {
      setRasonList(r);
      setPibalList(p);
      setSettings(st);
      setLoading(false);
    });
  }, []);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([2025, 2026, 2027]);
    rasonList.forEach((r) => yrs.add(Number(r.tanggal.slice(0, 4))));
    pibalList.forEach((p) => yrs.add(Number(p.tanggal.slice(0, 4))));
    return Array.from(yrs).filter(Boolean).sort((a, b) => a - b);
  }, [rasonList, pibalList]);

  const rasonRekap = useMemo(
    () => computeRekapRason(rasonList, selectedMonth, selectedYear),
    [rasonList, selectedMonth, selectedYear]
  );

  const pibalRekap = useMemo(
    () => computeRekapPibal(pibalList, selectedMonth, selectedYear),
    [pibalList, selectedMonth, selectedYear]
  );

  const bulanTahun = formatBulanTahunUpper(selectedMonth, selectedYear);
  const simulationActive =
    rasonList.some((row) => row.is_simulasi) ||
    pibalList.some((row) => row.is_simulasi);

  const handleExportExcel = async () => {
    if (!settings) return;
    await exportRekapKetinggianExcel(
      rasonList,
      pibalList,
      selectedMonth,
      selectedYear,
      settings,
      `rekap_ketinggian${simulationActive ? '_simulasi' : ''}_${selectedYear}-${String(selectedMonth).padStart(2, '0')}.xlsx`
    );
    toast.success('Rekap Ketinggian (Excel) berhasil diunduh.');
  };

  const handleExportPdf = async () => {
    try {
      await exportBmkgPdf({
      title: `GRAFIK KETINGGIAN${simulationActive ? ' — DATA SIMULASI' : ''}`,
      subtitle: `${simulationActive ? 'DATA SIMULASI · ' : ''}BULAN : ${bulanTahun}`,
      landscape: true,
      settings: settings ?? undefined,
      filename: `rekap_ketinggian${simulationActive ? '_simulasi' : ''}_${selectedYear}-${String(selectedMonth).padStart(2, '0')}.pdf`,
      sections: [
        {
          sectionTitle: `Tabel Rekapitulasi Ketinggian RASON (${bulanTahun})`,
          headers: [
            'TGL',
            'Rasond Jam 00 Z OPS s/d (FT)',
            'Rasond Jam 12 Z OPS s/d (FT)',
            'Jumlah OPR',
            'Jumlah TOP',
            'Persen',
            'Jumlah <100mb',
            'Jumlah >100mb',
            'Persen',
            'Jumlah <30mb',
            'Jumlah >30mb',
            'Persen',
          ],
          rows: rasonRekap.rows.map((r) => [
            r.day,
            r.ops00,
            r.ops12,
            r.jumlahOpr,
            r.jumlahTop,
            `${r.persenTop}%`,
            r.lt100mb,
            r.gt100mb,
            `${r.persen100mb}%`,
            r.lt30mb,
            r.gt30mb,
            `${r.persen30mb}%`,
          ]),
          foot: [
            [
              'TOTAL',
              '-',
              '-',
              rasonRekap.summary.jumlahOpr,
              rasonRekap.summary.jumlahTop,
              `${rasonRekap.summary.persenTop}%`,
              rasonRekap.summary.lt100mb,
              rasonRekap.summary.gt100mb,
              `${rasonRekap.summary.persen100mb}%`,
              rasonRekap.summary.lt30mb,
              rasonRekap.summary.gt30mb,
              `${rasonRekap.summary.persen30mb}%`,
            ],
          ],
        },
        {
          sectionTitle: `Tabel Rekapitulasi Ketinggian PIBAL (${bulanTahun})`,
          headers: [
            'TGL',
            'PIBAL 06Z (FT)',
            'PIBAL 18Z (FT)',
            'Jml OPR',
            'Jml TOP',
            '%',
            '>10000ft',
            '<10000ft',
            '%',
            '>19000ft',
            '<19000ft',
            '%',
          ],
          rows: pibalRekap.rows.map((r) => [
            r.day,
            r.ops06,
            r.ops18,
            r.jumlahOpr,
            r.jumlahTop,
            `${r.persenTop}%`,
            r.gt10000ft,
            r.lt10000ft,
            `${r.persen10000ft}%`,
            r.gt19000ft,
            r.lt19000ft,
            `${r.persen19000ft}%`,
          ]),
          foot: [
            [
              'TOTAL',
              '-',
              '-',
              pibalRekap.summary.jumlahOpr,
              pibalRekap.summary.jumlahTop,
              `${pibalRekap.summary.persenTop}%`,
              pibalRekap.summary.gt10000ft,
              pibalRekap.summary.lt10000ft,
              `${pibalRekap.summary.persen10000ft}%`,
              pibalRekap.summary.gt19000ft,
              pibalRekap.summary.lt19000ft,
              `${pibalRekap.summary.persen19000ft}%`,
            ],
          ],
        },
      ],
      });
      toast.success('Rekap Ketinggian (PDF) berhasil diekspor.');
    } catch (error) {
      toast.error(
        `Gagal mengekspor PDF: ${error instanceof Error ? error.message : 'Kesalahan tidak diketahui.'}`
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#12304A]">
              Rekap Ketinggian RASON &amp; PIBAL
            </h1>
            <span className="rounded-xl border border-[#0057B8]/25 bg-[#EAF4FF] px-3 py-1 text-xs font-extrabold tracking-wide text-[#0057B8] font-mono">
              BULAN : {bulanTahun}
            </span>
          </div>
          <p className="text-sm text-[#64748B] mt-1">
            Ringkasan capaian ketinggian (ft) dan ambang batas tekanan (&lt;100mb, &lt;30mb) RASON serta ambang ketinggian (&gt;10000ft, &gt;19000ft) PIBAL per bulan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SelectNative
            value={String(selectedMonth)}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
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
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="w-[95px] font-mono font-semibold"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </SelectNative>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            <span>Print</span>
          </Button>
          <Button variant="outline" onClick={handleExportPdf}>
            <FileText className="h-4 w-4" />
            <span>Export PDF</span>
          </Button>
          <Button onClick={handleExportExcel}>
            <FileSpreadsheet className="h-4 w-4" />
            <span>Export Excel</span>
          </Button>
        </div>
      </div>

      {/* Ringkasan Angka Cepat */}
      <div className="no-print grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B] font-semibold">RASON TOP / OPR</p>
            <p className="text-2xl font-extrabold font-mono text-[#0057B8] mt-1">
              {rasonRekap.summary.jumlahTop} / {rasonRekap.summary.jumlahOpr}{' '}
              <span className="text-sm">({rasonRekap.summary.persenTop}%)</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B] font-semibold">RASON &lt;100mb / &lt;30mb</p>
            <p className="text-2xl font-extrabold font-mono text-[#16A34A] mt-1">
              {rasonRekap.summary.persen100mb}% / {rasonRekap.summary.persen30mb}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B] font-semibold">PIBAL TOP / OPR</p>
            <p className="text-2xl font-extrabold font-mono text-[#0057B8] mt-1">
              {pibalRekap.summary.jumlahTop} / {pibalRekap.summary.jumlahOpr}{' '}
              <span className="text-sm">({pibalRekap.summary.persenTop}%)</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[#64748B] font-semibold">PIBAL &gt;10k / &gt;19k ft</p>
            <p className="text-2xl font-extrabold font-mono text-[#0EA5E9] mt-1">
              {pibalRekap.summary.persen10000ft}% / {pibalRekap.summary.persen19000ft}%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Kontainer Cetak */}
      <Card className="print-only-container print-landscape">
        <CardHeader className="border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center justify-between gap-4 border-b-2 border-[#12304A] pb-3">
            <div className="flex items-center gap-3">
              <BmkgLogo className="h-12 w-12 shrink-0" />
              <div>
                <p className="text-[11px] font-bold uppercase text-[#64748B]">
                  {settings?.nama_instansi || 'BADAN METEOROLOGI, KLIMATOLOGI, DAN GEOFISIKA'}
                </p>
                <p className="text-sm font-extrabold uppercase text-[#12304A]">
                  {settings?.nama_stasiun || 'STASIUN METEOROLOGI KELAS II MINANGKABAU'}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {settings?.alamat_stasiun} · {settings?.telepon_fax}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-extrabold text-[#0057B8] uppercase">
                REKAP KETINGGIAN (GRAFIK KETINGGIAN)
              </p>
              <p className="text-xs font-mono font-bold text-[#12304A]">
                BULAN : {bulanTahun}
              </p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5 space-y-8">
          {loading ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <>
              {/* TABEL 1: RASON */}
              <div className="space-y-2">
                <h2 className="text-sm font-extrabold text-[#12304A] uppercase">
                  1. Rekapitulasi Ketinggian RASON ({bulanTahun})
                </h2>
                <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                  <table className="w-full border-collapse text-[11.5px] font-mono tabular-nums whitespace-nowrap">
                    <thead className="bg-[#EAF4FF] text-[#12304A] font-sans">
                      <tr className="border-b border-[#CBD5E1]">
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">TGL</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Rasond 00 Z OPS (FT)</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Rasond 12 Z OPS (FT)</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Jml OPR</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Jml TOP</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Persen (%)</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">&lt;100mb</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">&gt;100mb</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Persen (%)</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">&lt;30mb</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">&gt;30mb</th>
                        <th className="px-2.5 py-2 text-center font-extrabold">Persen (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] bg-white">
                      {rasonRekap.rows.map((r) => (
                        <tr key={r.day} className="hover:bg-[#F5FAFF]">
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center font-bold">{r.day}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.ops00}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.ops12}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.jumlahOpr}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.jumlahTop}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center font-bold text-[#0057B8]">{r.persenTop}%</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.lt100mb}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.gt100mb}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center font-bold text-[#16A34A]">{r.persen100mb}%</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.lt30mb}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.gt30mb}</td>
                          <td className="px-2.5 py-1.5 text-center font-bold text-[#0EA5E9]">{r.persen30mb}%</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-[#EAF4FF]/80 border-t-2 border-[#0057B8]/30 font-extrabold text-[#12304A]">
                      <tr>
                        <td colSpan={3} className="border-r border-[#CBD5E1] px-3 py-2 text-center font-sans">
                          JUMLAH / PERSENTASE BULAN INI
                        </td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{rasonRekap.summary.jumlahOpr}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{rasonRekap.summary.jumlahTop}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center text-[#0057B8]">{rasonRekap.summary.persenTop}%</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{rasonRekap.summary.lt100mb}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{rasonRekap.summary.gt100mb}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center text-[#16A34A]">{rasonRekap.summary.persen100mb}%</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{rasonRekap.summary.lt30mb}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{rasonRekap.summary.gt30mb}</td>
                        <td className="px-2.5 py-2 text-center text-[#0EA5E9]">{rasonRekap.summary.persen30mb}%</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* TABEL 2: PIBAL */}
              <div className="space-y-2">
                <h2 className="text-sm font-extrabold text-[#12304A] uppercase">
                  2. Rekapitulasi Ketinggian PIBAL ({bulanTahun})
                </h2>
                <div className="overflow-x-auto rounded-xl border border-[#CBD5E1]">
                  <table className="w-full border-collapse text-[11.5px] font-mono tabular-nums whitespace-nowrap">
                    <thead className="bg-[#EAF4FF] text-[#12304A] font-sans">
                      <tr className="border-b border-[#CBD5E1]">
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">TGL</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">PIBAL 06 Z OPS (FT)</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">PIBAL 18 Z OPS (FT)</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Jml OPR</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Jml TOP</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Persen (%)</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">&gt;10000ft</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">&lt;10000ft</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">Persen (%)</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">&gt;19000ft</th>
                        <th className="border-r border-[#CBD5E1] px-2.5 py-2 text-center font-extrabold">&lt;19000ft</th>
                        <th className="px-2.5 py-2 text-center font-extrabold">Persen (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] bg-white">
                      {pibalRekap.rows.map((r) => (
                        <tr key={r.day} className="hover:bg-[#F5FAFF]">
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center font-bold">{r.day}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.ops06}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.ops18}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.jumlahOpr}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.jumlahTop}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center font-bold text-[#0057B8]">{r.persenTop}%</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.gt10000ft}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.lt10000ft}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center font-bold text-[#16A34A]">{r.persen10000ft}%</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.gt19000ft}</td>
                          <td className="border-r border-[#E2E8F0] px-2.5 py-1.5 text-center">{r.lt19000ft}</td>
                          <td className="px-2.5 py-1.5 text-center font-bold text-[#0EA5E9]">{r.persen19000ft}%</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-[#EAF4FF]/80 border-t-2 border-[#0057B8]/30 font-extrabold text-[#12304A]">
                      <tr>
                        <td colSpan={3} className="border-r border-[#CBD5E1] px-3 py-2 text-center font-sans">
                          JUMLAH / PERSENTASE BULAN INI
                        </td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{pibalRekap.summary.jumlahOpr}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{pibalRekap.summary.jumlahTop}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center text-[#0057B8]">{pibalRekap.summary.persenTop}%</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{pibalRekap.summary.gt10000ft}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{pibalRekap.summary.lt10000ft}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center text-[#16A34A]">{pibalRekap.summary.persen10000ft}%</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{pibalRekap.summary.gt19000ft}</td>
                        <td className="border-r border-[#CBD5E1] px-2.5 py-2 text-center">{pibalRekap.summary.lt19000ft}</td>
                        <td className="px-2.5 py-2 text-center text-[#0EA5E9]">{pibalRekap.summary.persen19000ft}%</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
