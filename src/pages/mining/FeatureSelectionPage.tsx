import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, GitBranch, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { SectionTitle, Skeleton } from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { activityService } from '@/src/services/activityService';
import { ALL_MINING_FEATURES, miningService } from '@/src/services/miningService';
import { rasonService } from '@/src/services/rasonService';
import {
  MiningFeatureSelectionResult,
  RasonObservation,
} from '@/src/types/aerologi';

const EXCLUDED_FIELDS = [
  { key: 'id', label: 'ID Observasi', alasan: 'Pengenal unik baris data' },
  { key: 'tanggal', label: 'Tanggal Pengamatan (UTC)', alasan: 'Atribut waktu / kronologi' },
  { key: 'jam_utc', label: 'Jam Pengamatan (UTC)', alasan: 'Atribut waktu siklus harian' },
  { key: 'no_tr', label: 'NO TR', alasan: 'Nomor seri balon/instrumen' },
  { key: 'petugas', label: 'Nama Petugas', alasan: 'Atribut administratif operator' },
  { key: 'foto_no_tr', label: 'Foto NO TR', alasan: 'Lampiran gambar dokumentasi' },
];

export function FeatureSelectionPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<RasonObservation[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([
    'pressure',
    'bk',
    'rh',
    'kecepatan_angin',
    'sin_arah',
    'cos_arah',
  ]);
  const [result, setResult] = useState<MiningFeatureSelectionResult | null>(
    null
  );

  const availableFeatures =
    miningService.getWorkspace().feature_engineering?.fitur_tersedia ??
    ALL_MINING_FEATURES;

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const data = await rasonService.list();
      setRows(data);
      const ws = miningService.getWorkspace().feature_selection;
      if (ws) {
        setSelectedKeys(ws.fitur_terpilih);
        setResult(ws);
      } else {
        const defaultKeys = [
          'pressure',
          'bk',
          'rh',
          'kecepatan_angin',
          'sin_arah',
          'cos_arah',
        ];
        const computed = miningService.runFeatureSelection(data, defaultKeys);
        setResult(computed);
      }
      setLoading(false);
    };
    load();
  }, []);

  const toggleFeature = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleApply = async () => {
    if (selectedKeys.length < 2) {
      toast.error('Pilih minimal 2 fitur untuk proses K-Means Clustering.');
      return;
    }
    const res = miningService.runFeatureSelection(rows, selectedKeys);
    setResult(res);
    if (user) {
      await activityService.log({
        pengguna: user.nama,
        role: user.role,
        modul: 'Data Mining · Feature Selection',
        aksi: 'Seleksi Fitur',
        detail: `Memilih ${selectedKeys.length} fitur: ${selectedKeys.join(', ')}.`,
      });
    }
    toast.success(`${selectedKeys.length} fitur terpilih disimpan.`);
  };

  if (loading) {
    return <Skeleton className="h-80 rounded-[24px]" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Feature Selection
          </h1>
          <p className="text-sm text-[#64748B]">
            Pemilihan kandidat fitur atmosfer (Pressure, Temperature, RH, Wind Speed, serta hasil transformasi Wind Direction)
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => navigate('/data-mining/kmeans')}
        >
          <span>Lanjut ke K-Means Clustering</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Kandidat Fitur Aktif */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SectionTitle
            title="KANDIDAT FITUR NUMERIK CLUSTERING"
            infoText="Centang minimal 2 fitur atmosfer RASON untuk digunakan pada algoritma K-Means."
          />
          <Button onClick={handleApply}>
            <GitBranch className="h-4 w-4" />
            <span>Simpan Fitur Terpilih ({selectedKeys.length})</span>
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                <tr className="border-b border-[#E2E8F0]">
                  <th className="py-3 px-3 font-bold">Pilih</th>
                  <th className="py-3 px-3 font-bold">Nama Fitur</th>
                  <th className="py-3 px-3 font-bold">Jenis</th>
                  <th className="py-3 px-3 font-bold text-right">Variansi</th>
                  <th className="py-3 px-3 font-bold text-right">
                    Korelasi Rata-Rata |r|
                  </th>
                  <th className="py-3 px-3 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                {availableFeatures.map((feat) => {
                  const score = result?.skor_fitur.find(
                    (s) => s.key === feat.key
                  );
                  const checked = selectedKeys.includes(feat.key);
                  return (
                    <tr
                      key={feat.key}
                      onClick={() => toggleFeature(feat.key)}
                      className="hover:bg-[#F5FAFF] cursor-pointer"
                    >
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {}}
                          className="h-4 w-4 accent-[#0057B8]"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#12304A]">
                        {feat.label}
                      </td>
                      <td className="py-2.5 px-3 text-[#64748B]">
                        {feat.turunan ? 'Transformasi Siklik' : 'Parameter Asli'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {score ? score.variansi.toFixed(4) : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {score ? score.korelasi_rata.toFixed(3) : '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        {checked ? (
                          <span className="inline-flex items-center gap-1 text-[#16A34A] font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Digunakan
                          </span>
                        ) : (
                          <span className="text-[#64748B]">Diabaikan</span>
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

      {/* Field Non-Clustering (Dikunci / Disabled) */}
      <Card>
        <CardHeader>
          <SectionTitle
            title="ATRIBUT IDENTITAS & NON-CLUSTERING (DIKECUALIKAN)"
            infoText="Atribut identitas seperti Tanggal, Jam, NO TR, Petugas, Foto, dan ID tidak boleh dipilih sebagai fitur clustering."
          />
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {EXCLUDED_FIELDS.map((ex) => (
              <div
                key={ex.key}
                className="flex items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F5F7FA] p-3.5 opacity-80"
              >
                <input
                  type="checkbox"
                  checked={false}
                  disabled
                  aria-label={`${ex.label} tidak dapat dipilih`}
                  className="mt-0.5 h-4 w-4 cursor-not-allowed"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#12304A]">
                      {ex.label}
                    </span>
                    <Lock className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    {ex.alasan}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
