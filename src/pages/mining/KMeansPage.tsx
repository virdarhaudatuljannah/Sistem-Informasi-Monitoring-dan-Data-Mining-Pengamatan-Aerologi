import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3, Info, Play, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { Input, Label, SelectNative } from '@/src/components/ui/input';
import { SectionTitle, Skeleton } from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { activityService } from '@/src/services/activityService';
import { ALL_MINING_FEATURES, miningService } from '@/src/services/miningService';
import { rasonService } from '@/src/services/rasonService';
import { settingsService } from '@/src/services/settingsService';
import {
  MiningClusteringResult,
  RasonObservation,
  ScalingMethod,
} from '@/src/types/aerologi';

export function KMeansPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [executing, setExecuting] = useState(false);
  const [rows, setRows] = useState<RasonObservation[]>([]);
  const [kValue, setKValue] = useState(3);
  const [maxIter, setMaxIter] = useState(60);
  const [metodeSkala, setMetodeSkala] = useState<ScalingMethod>('zscore');
  const [periodeAwal, setPeriodeAwal] = useState('');
  const [periodeAkhir, setPeriodeAkhir] = useState('');
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([
    'pressure',
    'bk',
    'rh',
    'kecepatan_angin',
    'sin_arah',
    'cos_arah',
  ]);
  const [result, setResult] = useState<MiningClusteringResult | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [data, settings] = await Promise.all([
        rasonService.list(),
        settingsService.get(),
      ]);
      setRows(data);

      const dates = data.map((d) => d.tanggal).sort((a, b) => a.localeCompare(b));
      const minDate = dates[0] ?? '';
      const maxDate = dates[dates.length - 1] ?? '';

      const ws = miningService.getWorkspace();
      if (ws.feature_selection?.fitur_terpilih?.length) {
        setSelectedFeatures(ws.feature_selection.fitur_terpilih);
      }
      if (ws.feature_engineering?.metode_skala) {
        setMetodeSkala(ws.feature_engineering.metode_skala);
      }
      if (ws.clustering) {
        setKValue(ws.clustering.k);
        setMaxIter(ws.clustering.max_iter);
        setMetodeSkala(ws.clustering.metode_skala);
        setPeriodeAwal(ws.clustering.periode_awal || minDate);
        setPeriodeAkhir(ws.clustering.periode_akhir || maxDate);
        if (ws.clustering.fitur_digunakan.length >= 2) {
          setSelectedFeatures(ws.clustering.fitur_digunakan);
        }
        setResult(ws.clustering);
      } else {
        setKValue(settings.default_k);
        setPeriodeAwal(minDate);
        setPeriodeAkhir(maxDate);
      }
      setLoading(false);
    };
    load();
  }, []);

  const filteredRowCount = useMemo(() => {
    return rows.filter((r) => {
      if (periodeAwal && r.tanggal < periodeAwal) return false;
      if (periodeAkhir && r.tanggal > periodeAkhir) return false;
      return true;
    }).length;
  }, [rows, periodeAwal, periodeAkhir]);

  const toggleFeature = (key: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleRunKMeans = async () => {
    if (selectedFeatures.length < 2) {
      toast.error('Pilih minimal 2 fitur untuk menjalankan K-Means Clustering.');
      return;
    }
    if (filteredRowCount < kValue) {
      toast.error(
        `Jumlah data pada periode terpilih (${filteredRowCount}) harus minimal sama dengan K (${kValue}).`
      );
      return;
    }

    setExecuting(true);
    await new Promise((r) => setTimeout(r, 420));

    const res = miningService.runKMeans(rows, {
      k: kValue,
      max_iter: maxIter,
      fitur: selectedFeatures,
      metode_skala: metodeSkala,
      periode_awal: periodeAwal,
      periode_akhir: periodeAkhir,
    });
    setResult(res);
    setExecuting(false);

    if (user) {
      await activityService.log({
        pengguna: user.nama,
        role: user.role,
        modul: 'Data Mining · K-Means',
        aksi: 'Eksekusi K-Means Clustering',
        detail: `Clustering K=${res.k} (${res.anggota.length} observasi, skala ${res.metode_skala}) konvergen pada iterasi ke-${res.iterasi_selesai} (Silhouette: ${res.silhouette_score}).`,
      });
    }
    toast.success(`K-Means (K=${res.k}) selesai dijalankan!`);
  };

  if (loading) {
    return <Skeleton className="h-80 rounded-[24px]" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            K-Means Clustering (Data RASON)
          </h1>
          <p className="text-sm text-[#64748B]">
            Pengelompokan pola pengamatan aerologi RASON menggunakan K-Means++ hingga konvergen serta evaluasi Elbow &amp; Silhouette Score
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => navigate('/data-mining/hasil')}
        >
          <span>Lihat Hasil Clustering</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Catatan Wajib */}
      <div className="rounded-2xl border border-[#0057B8]/25 bg-[#EAF4FF] p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-[#0057B8] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm font-bold text-[#12304A]">
          K-Means digunakan untuk pengelompokan data pengamatan RASON, bukan prediksi cuaca.
        </p>
      </div>

      {/* Panel Parameter */}
      <Card>
        <CardHeader>
          <SectionTitle title="KONFIGURASI DATASET, FITUR, SCALING & PARAMETER K" />
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <div className="space-y-1.5">
              <Label>Tanggal Awal (UTC)</Label>
              <Input
                type="date"
                value={periodeAwal}
                onChange={(e) => setPeriodeAwal(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Tanggal Akhir (UTC)</Label>
              <Input
                type="date"
                value={periodeAkhir}
                onChange={(e) => setPeriodeAkhir(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Metode Scaling</Label>
              <SelectNative
                value={metodeSkala}
                onChange={(e) =>
                  setMetodeSkala(e.target.value as ScalingMethod)
                }
              >
                <option value="zscore">StandardScaler (Z-Score)</option>
                <option value="minmax">Min-Max Scaler (0–1)</option>
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label>Jumlah Cluster (K)</Label>
              <SelectNative
                value={String(kValue)}
                onChange={(e) => setKValue(Number(e.target.value))}
              >
                <option value="2">K = 2 Cluster</option>
                <option value="3">K = 3 Cluster (Direkomendasikan)</option>
                <option value="4">K = 4 Cluster</option>
                <option value="5">K = 5 Cluster</option>
                <option value="6">K = 6 Cluster</option>
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label>Maksimum Iterasi</Label>
              <Input
                type="number"
                min={10}
                max={200}
                value={maxIter}
                onChange={(e) => setMaxIter(Number(e.target.value))}
                className="font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Fitur Clustering RASON ({selectedFeatures.length} dipilih)</Label>
            <div className="flex flex-wrap gap-2">
              {ALL_MINING_FEATURES.map((feat) => {
                const active = selectedFeatures.includes(feat.key);
                return (
                  <button
                    key={feat.key}
                    type="button"
                    onClick={() => toggleFeature(feat.key)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0057B8] bg-[#EAF4FF] text-[#0057B8]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F5F7FA]'
                    }`}
                  >
                    {feat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
            <p className="text-xs text-[#64748B]">
              Dataset periode terpilih:{' '}
              <strong className="font-mono text-[#12304A]">
                {filteredRowCount} baris RASON
              </strong>
            </p>
            <Button onClick={handleRunKMeans} disabled={executing}>
              <Play className="h-4 w-4" />
              <span>
                {executing
                  ? 'Menjalankan K-Means++...'
                  : 'Jalankan K-Means Clustering'}
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {executing ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Skeleton className="h-24 rounded-[24px]" />
            <Skeleton className="h-24 rounded-[24px]" />
            <Skeleton className="h-24 rounded-[24px]" />
            <Skeleton className="h-24 rounded-[24px]" />
          </div>
          <Skeleton className="h-56 rounded-[24px]" />
        </div>
      ) : (
        result && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold text-[#64748B]">
                    Jumlah Cluster (K)
                  </p>
                  <p className="mt-1 font-mono text-3xl font-extrabold text-[#0057B8] tabular-nums">
                    {result.k}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold text-[#64748B]">
                    Silhouette Score
                  </p>
                  <p className="mt-1 font-mono text-3xl font-extrabold text-[#16A34A] tabular-nums">
                    {result.silhouette_score.toFixed(3)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold text-[#64748B]">
                    Inertia (WCSS)
                  </p>
                  <p className="mt-1 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                    {result.inertia_wcss}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold text-[#64748B]">
                    Iterasi Konvergen
                  </p>
                  <p className="mt-1 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
                    {result.iterasi_selesai}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <SectionTitle title="TABEL EVALUASI ELBOW & SILHOUETTE (K = 2..6)" />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/grafik?chart=dm-elbow')}
                >
                  <BarChart3 className="h-4 w-4" />
                  <span>Lihat di Grafik</span>
                </Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                      <tr className="border-b border-[#E2E8F0]">
                        <th className="py-2.5 px-3 font-bold">Jumlah Cluster</th>
                        <th className="py-2.5 px-3 font-bold text-right">
                          Inertia (WCSS)
                        </th>
                        <th className="py-2.5 px-3 font-bold text-right">
                          Silhouette Score
                        </th>
                        <th className="py-2.5 px-3 font-bold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                      {result.elbow_points.map((pt) => {
                        const isSelected = pt.k === result.k;
                        return (
                          <tr
                            key={pt.k}
                            className={
                              isSelected ? 'bg-[#EAF4FF]/55 font-semibold' : ''
                            }
                          >
                            <td className="py-2.5 px-3 font-mono text-[#12304A]">
                              K = {pt.k}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {pt.wcss}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#16A34A] tabular-nums">
                              {pt.silhouette.toFixed(3)}
                            </td>
                            <td className="py-2.5 px-3">
                              {isSelected ? (
                                <span className="inline-flex items-center gap-1 text-[#0057B8] font-bold">
                                  <Sparkles className="h-3.5 w-3.5" />
                                  Aktif
                                </span>
                              ) : (
                                <span className="text-[#64748B]">Pembanding</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </>
        )
      )}
    </div>
  );
}
