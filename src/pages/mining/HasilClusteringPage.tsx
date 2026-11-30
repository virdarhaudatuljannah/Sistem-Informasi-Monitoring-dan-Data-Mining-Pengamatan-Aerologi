import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, Download, FileText, Info, Play } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { SelectNative } from '@/src/components/ui/input';
import { SectionTitle, Skeleton } from '@/src/components/ui/status-badge';
import {
  exportToExcel,
  formatUtcDateIndo,
  getTodayUtcDateString,
} from '@/src/lib/utils';
import { ALL_MINING_FEATURES, miningService } from '@/src/services/miningService';
import { rasonService } from '@/src/services/rasonService';
import { MiningClusteringResult } from '@/src/types/aerologi';

export function HasilClusteringPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<MiningClusteringResult | null>(null);
  const [clusterFilter, setClusterFilter] = useState('ALL');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      let existing = miningService.getWorkspace().clustering;
      if (!existing) {
        const rows = await rasonService.list();
        existing = miningService.runKMeans(rows, { k: 3 });
      }
      setResult(existing);
      setLoading(false);
    };
    load();
  }, []);

  const filteredMembers = useMemo(() => {
    if (!result) return [];
    if (clusterFilter === 'ALL') return result.anggota;
    return result.anggota.filter(
      (a) => String(a.cluster_id) === clusterFilter
    );
  }, [result, clusterFilter]);

  const handleExport = () => {
    if (!result) return;
    exportToExcel(
      result.anggota.map((a) => ({
        ID: a.rason_id,
        Tanggal_UTC: a.tanggal,
        Jam_UTC: a.jam_utc,
        Pressure_hPa: a.pressure,
        Temperature_C: a.temperature,
        RH_Persen: a.rh,
        Wind_Speed_kt: a.wind_speed,
        Cluster: `Cluster ${a.cluster_id + 1}`,
        PC1: a.pc1,
        PC2: a.pc2,
        Jarak_Centroid: a.jarak_centroid,
      })),
      `hasil_clustering_rason_${getTodayUtcDateString()}.xlsx`,
      'Clustering'
    );
    toast.success('Hasil clustering berhasil diekspor ke Excel.');
  };

  if (loading) {
    return <Skeleton className="h-96 rounded-[24px]" />;
  }

  if (!result) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-3">
          <p className="text-base font-bold text-[#12304A]">
            Belum Ada Hasil Clustering
          </p>
          <Button onClick={() => navigate('/data-mining/kmeans')}>
            <Play className="h-4 w-4" />
            <span>Jalankan K-Means Sekarang</span>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Hasil Clustering K-Means (Data RASON)
          </h1>
          <p className="text-sm text-[#64748B]">
            Profil {result.k} kelompok pola atmosfer RASON · Silhouette Score:{' '}
            <strong className="font-mono text-[#16A34A]">
              {result.silhouette_score}
            </strong>{' '}
            · Total {result.anggota.length} observasi
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => navigate('/data-mining/kmeans')}
          >
            Ubah Parameter K
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate('/laporan/data-mining')}
          >
            <FileText className="h-4 w-4" />
            <span>Laporan Data Mining</span>
          </Button>
          <Button onClick={handleExport}>
            <Download className="h-4 w-4" />
            <span>Ekspor Excel</span>
          </Button>
        </div>
      </div>

      {/* Catatan Pengelompokan */}
      <div className="rounded-2xl border border-[#0057B8]/25 bg-[#EAF4FF] p-3.5 flex items-center gap-2.5 text-xs font-semibold text-[#12304A]">
        <Info className="h-4 w-4 text-[#0057B8] shrink-0" />
        <span>
          K-Means digunakan untuk pengelompokan data pengamatan RASON, bukan prediksi cuaca.
        </span>
      </div>

      {/* Kartu Profil Cluster */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {result.profil_cluster.map((c) => (
          <Card key={c.cluster_id}>
            <CardContent className="p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-lg text-white"
                  style={{ backgroundColor: c.warna }}
                >
                  {c.nama_cluster}
                </span>
                <span className="font-mono text-sm font-bold text-[#12304A] tabular-nums">
                  {c.jumlah_anggota} obs ({c.persentase}%)
                </span>
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">
                {c.ringkasan}
              </p>
              <div className="pt-2 border-t border-[#E2E8F0] grid grid-cols-2 gap-1.5 text-[11px]">
                {result.fitur_digunakan.map((fk) => (
                  <div key={fk} className="flex justify-between gap-1">
                    <span className="text-[#64748B] truncate">{fk}:</span>
                    <span className="font-mono font-bold text-[#12304A]">
                      {c.centroid[fk]}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Pintasan Visualisasi Clustering di Fitur Grafik */}
      <Card className="bg-[#F5FAFF]/80">
        <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#12304A]">
              VISUALISASI HASIL CLUSTERING
            </p>
            <p className="text-xs text-[#64748B]">
              Buka scatter plot PCA 2D, distribusi anggota, atau perbandingan profil centroid secara interaktif di fitur Grafik.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/grafik?chart=dm-cluster-pca')}
            >
              <BarChart3 className="h-4 w-4 text-[#0057B8]" />
              <span>Scatter PCA di Grafik</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/grafik?chart=dm-cluster-dist')}
            >
              <BarChart3 className="h-4 w-4 text-[#0057B8]" />
              <span>Distribusi Cluster di Grafik</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/grafik?chart=dm-cluster-profile')}
            >
              <BarChart3 className="h-4 w-4 text-[#0057B8]" />
              <span>Cluster Profile di Grafik</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabel Centroid */}
      <Card>
        <CardHeader>
          <SectionTitle title="TABEL CENTROID TIAP CLUSTER (RATA-RATA PARAMETER)" />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                <tr className="border-b border-[#E2E8F0]">
                  <th className="py-2.5 px-3">Cluster</th>
                  <th className="py-2.5 px-3 text-right">Jumlah</th>
                  <th className="py-2.5 px-3 text-right">Persentase</th>
                  {result.fitur_digunakan.map((fk) => (
                    <th key={fk} className="py-2.5 px-3 text-right">
                      {ALL_MINING_FEATURES.find((m) => m.key === fk)?.label ?? fk}
                    </th>
                  ))}
                  <th className="py-2.5 px-3">Karakteristik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                {result.profil_cluster.map((c) => (
                  <tr key={c.cluster_id} className="hover:bg-[#F5FAFF]">
                    <td className="py-2.5 px-3">
                      <span
                        className="inline-block rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: c.warna }}
                      >
                        {c.nama_cluster}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">
                      {c.jumlah_anggota}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {c.persentase}%
                    </td>
                    {result.fitur_digunakan.map((fk) => (
                      <td key={fk} className="py-2.5 px-3 text-right font-mono">
                        {c.centroid[fk]}
                      </td>
                    ))}
                    <td className="py-2.5 px-3 text-[#64748B]">{c.ringkasan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Tabel Anggota Cluster (Kolom Wajib: ID, Tanggal, Jam, Pressure, Temperature, RH, Wind Speed, Cluster) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <SectionTitle title="TABEL ANGGOTA OBSERVASI PER CLUSTER" />
          <SelectNative
            value={clusterFilter}
            onChange={(e) => setClusterFilter(e.target.value)}
            className="w-44 text-xs"
          >
            <option value="ALL">Semua Cluster</option>
            {result.profil_cluster.map((c) => (
              <option key={c.cluster_id} value={String(c.cluster_id)}>
                {c.nama_cluster}
              </option>
            ))}
          </SelectNative>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                <tr className="border-b border-[#E2E8F0]">
                  <th className="py-2.5 px-3 font-bold">ID</th>
                  <th className="py-2.5 px-3 font-bold">Tanggal (UTC)</th>
                  <th className="py-2.5 px-3 font-bold">Jam</th>
                  <th className="py-2.5 px-3 font-bold text-right">Pressure (hPa)</th>
                  <th className="py-2.5 px-3 font-bold text-right">Temperature (°C)</th>
                  <th className="py-2.5 px-3 font-bold text-right">RH (%)</th>
                  <th className="py-2.5 px-3 font-bold text-right">Wind Speed (kt)</th>
                  <th className="py-2.5 px-3 font-bold">Cluster</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                {filteredMembers.slice(0, 60).map((m) => {
                  const prof = result.profil_cluster.find(
                    (c) => c.cluster_id === m.cluster_id
                  );
                  return (
                    <tr key={m.rason_id} className="hover:bg-[#F5FAFF]">
                      <td className="py-2 px-3 font-mono text-[#64748B]">
                        {m.rason_id}
                      </td>
                      <td className="py-2 px-3 font-mono">
                        {formatUtcDateIndo(m.tanggal, true)}
                      </td>
                      <td className="py-2 px-3 font-mono">{m.jam_utc}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {m.pressure}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {m.temperature}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {m.rh}%
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {m.wind_speed}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className="inline-block rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                          style={{ backgroundColor: prof?.warna ?? '#0057B8' }}
                        >
                          {prof?.nama_cluster ?? `Cluster ${m.cluster_id + 1}`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filteredMembers.length > 60 && (
            <p className="mt-2.5 text-xs text-[#64748B]">
              Menampilkan 60 dari {filteredMembers.length} observasi. Gunakan Ekspor Excel untuk mengunduh seluruh baris.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
