import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3 } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { SectionTitle, Skeleton } from '@/src/components/ui/status-badge';
import {
  computeStats,
  EDA_VARIABLES,
  extractNumericValue,
  miningService,
  pearsonCorrelation,
} from '@/src/services/miningService';
import { rasonService } from '@/src/services/rasonService';
import { RasonObservation } from '@/src/types/aerologi';

export function EdaPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<RasonObservation[]>([]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const data = await rasonService.list();
      const prep = miningService.getWorkspace().preprocessing;
      const filtered =
        prep && prep.hapus_outlier
          ? data.filter((r) => !prep.outlier_ids.includes(r.id))
          : data;
      setRows(filtered);
      setLoading(false);
    };
    load();
  }, []);

  const statsTable = useMemo(() => {
    return EDA_VARIABLES.map((f) => {
      const vals = rows.map((r) => extractNumericValue(r, f.key));
      const st = computeStats(vals);
      const iqr = Number((st.q3 - st.q1).toFixed(2));
      return {
        ...f,
        ...st,
        iqr,
      };
    });
  }, [rows]);

  const correlationSummary = useMemo(() => {
    const vectors = new Map<string, number[]>();
    for (const v of EDA_VARIABLES) {
      vectors.set(
        v.key,
        rows.map((r) => extractNumericValue(r, v.key))
      );
    }
    const pairs: Array<{ pair: string; r: number }> = [];
    for (let i = 0; i < EDA_VARIABLES.length; i++) {
      for (let j = i + 1; j < EDA_VARIABLES.length; j++) {
        const a = EDA_VARIABLES[i];
        const b = EDA_VARIABLES[j];
        const r = pearsonCorrelation(
          vectors.get(a.key) ?? [],
          vectors.get(b.key) ?? []
        );
        pairs.push({ pair: `${a.label} × ${b.label}`, r });
      }
    }
    return pairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
  }, [rows]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-72 rounded-[24px]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Exploratory Data Analysis (EDA)
          </h1>
          <p className="text-sm text-[#64748B]">
            Statistik deskriptif dan ringkasan korelasi 5 variabel RASON ({rows.length} observasi)
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => navigate('/data-mining/feature-engineering')}
        >
          <span>Lanjut ke Feature Engineering</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Tabel Statistik Deskriptif */}
      <Card>
        <CardHeader>
          <SectionTitle title="STATISTIK DESKRIPTIF (5 VARIABEL RASON)" />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                <tr className="border-b border-[#E2E8F0]">
                  <th className="py-3 px-3 font-bold">Variabel</th>
                  <th className="py-3 px-3 font-bold">Satuan</th>
                  <th className="py-3 px-3 font-bold text-right">Min</th>
                  <th className="py-3 px-3 font-bold text-right">Q1</th>
                  <th className="py-3 px-3 font-bold text-right">Median</th>
                  <th className="py-3 px-3 font-bold text-right">Mean</th>
                  <th className="py-3 px-3 font-bold text-right">Q3</th>
                  <th className="py-3 px-3 font-bold text-right">Max</th>
                  <th className="py-3 px-3 font-bold text-right">IQR</th>
                  <th className="py-3 px-3 font-bold text-right">Std Dev</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                {statsTable.map((s) => (
                  <tr key={s.key} className="hover:bg-[#F5FAFF]">
                    <td className="py-2.5 px-3 font-semibold text-[#12304A]">
                      {s.label}
                    </td>
                    <td className="py-2.5 px-3 text-[#64748B]">{s.satuan}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {s.min}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {s.q1}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {s.median}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#0057B8] tabular-nums">
                      {s.mean}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {s.q3}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {s.max}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {s.iqr}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {s.std}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Ringkasan Korelasi Numerik + Pintasan ke Fitur Grafik */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <SectionTitle title="PASANGAN KORELASI PEARSON (TERURUT |r|)" />
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                  <tr className="border-b border-[#E2E8F0]">
                    <th className="py-2.5 px-3 font-bold">Pasangan Variabel</th>
                    <th className="py-2.5 px-3 font-bold text-right">Nilai r</th>
                    <th className="py-2.5 px-3 font-bold">Arah Hubungan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                  {correlationSummary.map((item) => (
                    <tr key={item.pair} className="hover:bg-[#F5FAFF]">
                      <td className="py-2 px-3 font-semibold text-[#12304A]">
                        {item.pair}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-[#0057B8] tabular-nums">
                        {item.r.toFixed(3)}
                      </td>
                      <td className="py-2 px-3 text-[#64748B]">
                        {item.r > 0.1
                          ? 'Korelasi Positif'
                          : item.r < -0.1
                            ? 'Korelasi Negatif'
                            : 'Lemah / Mendekati Nol'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 bg-[#F5FAFF]/80">
          <CardHeader>
            <SectionTitle title="VISUALISASI EDA DI FITUR GRAFIK" />
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-[#64748B] leading-relaxed">
              Seluruh grafik eksplorasi (Histogram, Boxplot, Heatmap Correlation Matrix, dan Scatter Plot Bivariat) kini tersedia interaktif di halaman Grafik.
            </p>
            <div className="grid grid-cols-1 gap-2">
              <Button
                variant="outline"
                className="justify-between"
                onClick={() => navigate('/grafik?chart=dm-histogram')}
              >
                <span className="inline-flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#0057B8]" />
                  Lihat Histogram Variabel di Grafik
                </span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="justify-between"
                onClick={() => navigate('/grafik?chart=dm-boxplot')}
              >
                <span className="inline-flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#0057B8]" />
                  Lihat Boxplot Variabel di Grafik
                </span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="justify-between"
                onClick={() => navigate('/grafik?chart=dm-correlation')}
              >
                <span className="inline-flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#0057B8]" />
                  Lihat Correlation Matrix di Grafik
                </span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="justify-between"
                onClick={() => navigate('/grafik?chart=dm-scatter')}
              >
                <span className="inline-flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#0057B8]" />
                  Lihat Scatter Plot Dua Variabel di Grafik
                </span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
