import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Compass, Play } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { Label, SelectNative } from '@/src/components/ui/input';
import { SectionTitle, Skeleton } from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { activityService } from '@/src/services/activityService';
import {
  ALL_MINING_FEATURES,
  extractNumericValue,
  miningService,
} from '@/src/services/miningService';
import { rasonService } from '@/src/services/rasonService';
import { RasonObservation, ScalingMethod } from '@/src/types/aerologi';

export function FeatureEngineeringPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<RasonObservation[]>([]);
  const [metodeSkala, setMetodeSkala] = useState<ScalingMethod>('zscore');
  const [fiturTurunan, setFiturTurunan] = useState(true);
  const [saved, setSaved] = useState(() =>
    miningService.getWorkspace().feature_engineering
  );

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const data = await rasonService.list();
      setRows(data);
      const ws = miningService.getWorkspace().feature_engineering;
      if (ws) {
        setMetodeSkala(ws.metode_skala);
        setFiturTurunan(ws.fitur_turunan_aktif);
        setSaved(ws);
      }
      setLoading(false);
    };
    load();
  }, []);

  const beforeAfterRows = useMemo(() => {
    return rows.slice(0, 12).map((r) => ({
      id: r.id,
      tanggal: r.tanggal,
      jam_utc: r.jam_utc,
      arah_sebelum: r.arah_angin,
      kecepatan_angin: r.kecepatan_angin,
      sin_arah: extractNumericValue(r, 'sin_arah'),
      cos_arah: extractNumericValue(r, 'cos_arah'),
    }));
  }, [rows]);

  const handleSave = async () => {
    const res = miningService.runFeatureEngineering({
      metode_skala: metodeSkala,
      fitur_turunan_aktif: fiturTurunan,
    });
    setSaved(res);
    if (user) {
      await activityService.log({
        pengguna: user.nama,
        role: user.role,
        modul: 'Data Mining · Feature Engineering',
        aksi: 'Transformasi Arah Angin (sin/cos)',
        detail: `Metode skala: ${metodeSkala}, transformasi siklik sin(arah) & cos(arah): ${fiturTurunan ? 'Aktif' : 'Nonaktif'}.`,
      });
    }
    toast.success('Konfigurasi Feature Engineering disimpan.');
  };

  if (loading) {
    return <Skeleton className="h-80 rounded-[24px]" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Feature Engineering (Transformasi Siklik Arah Angin)
          </h1>
          <p className="text-sm text-[#64748B]">
            Mengubah arah angin (0°–360°) menjadi komponen trigonometri sin(arah) dan cos(arah) agar tidak diperlakukan sebagai angka linear
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => navigate('/data-mining/feature-selection')}
        >
          <span>Lanjut ke Feature Selection</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Penjelasan Domain Meteorologi */}
      <div className="rounded-2xl border border-[#0EA5E9]/30 bg-[#EAF4FF]/70 p-4 flex items-start gap-3">
        <Compass className="h-5 w-5 text-[#0057B8] shrink-0 mt-0.5" />
        <div className="text-xs text-[#12304A] space-y-1">
          <p className="font-bold">
            Mengapa Arah Angin Tidak Boleh Diperlakukan Sebagai Angka Linear?
          </p>
          <p className="text-[#64748B] leading-relaxed">
            Secara fisik, sudut <span className="font-mono font-semibold">355°</span> dan{' '}
            <span className="font-mono font-semibold">5°</span> berjarak hanya{' '}
            <span className="font-mono font-semibold">10°</span> (sama-sama angin utara), namun dalam skala linear selisihnya tampak sangat jauh (350). Transformasi ke{' '}
            <span className="font-mono font-semibold text-[#0057B8]">
              sin(θ)
            </span>{' '}
            dan{' '}
            <span className="font-mono font-semibold text-[#0057B8]">
              cos(θ)
            </span>{' '}
            menjaga jarak Euclidean tetap konsisten untuk K-Means Clustering.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <SectionTitle title="KONFIGURASI TRANSFORMASI & SKALA" />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Metode Standardisasi / Normalisasi</Label>
              <SelectNative
                value={metodeSkala}
                onChange={(e) => setMetodeSkala(e.target.value as ScalingMethod)}
              >
                <option value="zscore">Z-Score Standardization (μ=0, σ=1)</option>
                <option value="minmax">Min-Max Scaling (Rentang 0 – 1)</option>
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label>Transformasi Arah Angin</Label>
              <SelectNative
                value={fiturTurunan ? 'yes' : 'no'}
                onChange={(e) => setFiturTurunan(e.target.value === 'yes')}
              >
                <option value="yes">
                  Aktifkan Transformasi Siklik sin(arah) &amp; cos(arah) (Wajib Direkomendasikan)
                </option>
                <option value="no">Hanya Fitur Dasar Tanpa Arah</option>
              </SelectNative>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs text-[#64748B]">
              {saved ? (
                <span className="inline-flex items-center gap-1.5 text-[#16A34A] font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  {saved.fitur_tersedia.length} fitur aktif · Skala {saved.metode_skala.toUpperCase()}
                </span>
              ) : (
                <span>Klik terapkan untuk menyimpan konfigurasi transformasi.</span>
              )}
            </div>
            <Button onClick={handleSave}>
              <Play className="h-4 w-4" />
              <span>Terapkan Feature Engineering</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabel Sebelum & Sesudah */}
      <Card>
        <CardHeader>
          <SectionTitle title="PERBANDINGAN SEBELUM & SESUDAH TRANSFORMASI ARAH ANGIN" />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                <tr className="border-b border-[#E2E8F0]">
                  <th className="py-2.5 px-3">Tanggal UTC</th>
                  <th className="py-2.5 px-3">Jam</th>
                  <th className="py-2.5 px-3 text-right bg-[#F5F7FA]">
                    Sebelum: Arah Angin (°)
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    Sesudah: sin(arah)
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    Sesudah: cos(arah)
                  </th>
                  <th className="py-2.5 px-3 text-right">Wind Speed (kt)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                {beforeAfterRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F5FAFF]">
                    <td className="py-2 px-3 font-mono">{row.tanggal}</td>
                    <td className="py-2 px-3 font-mono">{row.jam_utc}</td>
                    <td className="py-2 px-3 text-right font-mono bg-[#F5F7FA]/70 text-[#64748B]">
                      {row.arah_sebelum}°
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-[#0057B8]">
                      {row.sin_arah.toFixed(4)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-[#16A34A]">
                      {row.cos_arah.toFixed(4)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {row.kecepatan_angin}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[#64748B]">
            Total kandidat fitur numerik siap seleksi: {ALL_MINING_FEATURES.filter((f) => fiturTurunan || !f.turunan).length} fitur.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
