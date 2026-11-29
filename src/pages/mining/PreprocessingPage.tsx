import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Filter,
  Layers,
  Play,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { Label, SelectNative } from '@/src/components/ui/input';
import {
  SectionTitle,
  Skeleton,
  StatusBadge,
} from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { formatUtcDateIndo } from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { detectIqrOutliers, miningService } from '@/src/services/miningService';
import { rasonService } from '@/src/services/rasonService';
import { settingsService } from '@/src/services/settingsService';
import {
  MissingStrategy,
  PipelineStageMetric,
  RasonObservation,
} from '@/src/types/aerologi';

export function PreprocessingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState<RasonObservation[]>([]);
  const [ambangIqr, setAmbangIqr] = useState(1.5);
  const [hapusOutlier, setHapusOutlier] = useState(true);
  const [hapusDuplikat, setHapusDuplikat] = useState(true);
  const [strategiMissing, setStrategiMissing] =
    useState<MissingStrategy>('median');

  const [savedResult, setSavedResult] = useState(() =>
    miningService.getWorkspace().preprocessing
  );

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [rason, settings] = await Promise.all([
        rasonService.list(),
        settingsService.get(),
      ]);
      setRows(rason);
      setAmbangIqr(settings.ambang_iqr);
      const ws = miningService.getWorkspace().preprocessing;
      if (ws) {
        setHapusOutlier(ws.hapus_outlier);
        setHapusDuplikat(ws.hapus_duplikat);
        setStrategiMissing(ws.strategi_missing);
        setSavedResult(ws);
      } else if (rason.length > 0) {
        const init = miningService.runPreprocessing(rason, {
          hapus_outlier: true,
          hapus_duplikat: true,
          strategi_missing: 'median',
          ambang_iqr: settings.ambang_iqr,
        });
        setSavedResult(init);
      }
      setLoading(false);
    };
    load();
  }, []);

  const duplicateCount = useMemo(() => {
    const seen = new Set<string>();
    let dups = 0;
    for (const r of rows) {
      const key = `${r.tanggal}_${r.jam_utc}`;
      if (seen.has(key)) dups++;
      else seen.add(key);
    }
    return dups;
  }, [rows]);

  const detectedOutlierIds = useMemo(
    () => detectIqrOutliers(rows, ambangIqr),
    [rows, ambangIqr]
  );

  const outlierRows = useMemo(
    () => rows.filter((r) => detectedOutlierIds.includes(r.id)),
    [rows, detectedOutlierIds]
  );

  const liveStages: PipelineStageMetric[] = useMemo(() => {
    if (savedResult?.pipeline_stages?.length) {
      return savedResult.pipeline_stages;
    }
    const raw = rows.length;
    const afterDup = hapusDuplikat ? raw - duplicateCount : raw;
    const afterOut = hapusOutlier
      ? Math.max(0, afterDup - detectedOutlierIds.length)
      : afterDup;
    return [
      { tahap: 'Raw Data', deskripsi: 'Data RASON mentah', jumlah_sebelum: raw, jumlah_sesudah: raw },
      { tahap: 'Cleaning', deskripsi: 'Normalisasi format', jumlah_sebelum: raw, jumlah_sesudah: raw },
      { tahap: 'Missing Value', deskripsi: `Strategi ${strategiMissing}`, jumlah_sebelum: raw, jumlah_sesudah: raw },
      { tahap: 'Duplicate', deskripsi: 'Cek Tanggal + Jam UTC ganda', jumlah_sebelum: raw, jumlah_sesudah: afterDup },
      { tahap: 'Outlier (IQR)', deskripsi: `IQR × ${ambangIqr}`, jumlah_sebelum: afterDup, jumlah_sesudah: afterOut },
      { tahap: 'Encoding', deskripsi: 'sin(arah) & cos(arah)', jumlah_sebelum: afterOut, jumlah_sesudah: afterOut },
      { tahap: 'Feature Engineering', deskripsi: 'Fitur numerik atmosfer', jumlah_sebelum: afterOut, jumlah_sesudah: afterOut },
      { tahap: 'Feature Selection', deskripsi: 'Seleksi variabel clustering', jumlah_sebelum: afterOut, jumlah_sesudah: afterOut },
      { tahap: 'Scaling', deskripsi: 'Standardisasi fitur', jumlah_sebelum: afterOut, jumlah_sesudah: afterOut },
      { tahap: 'Ready for K-Means', deskripsi: 'Siap dikelompokkan', jumlah_sebelum: afterOut, jumlah_sesudah: afterOut },
    ];
  }, [savedResult, rows.length, hapusDuplikat, duplicateCount, hapusOutlier, detectedOutlierIds.length, strategiMissing, ambangIqr]);

  const handleRun = async () => {
    setRunning(true);
    await new Promise((r) => setTimeout(r, 300));
    const res = miningService.runPreprocessing(rows, {
      hapus_outlier: hapusOutlier,
      hapus_duplikat: hapusDuplikat,
      strategi_missing: strategiMissing,
      ambang_iqr: ambangIqr,
    });
    setSavedResult(res);
    setRunning(false);
    if (user) {
      await activityService.log({
        pengguna: user.nama,
        role: user.role,
        modul: 'Data Mining · Preprocessing',
        aksi: 'Jalankan Preprocessing',
        detail: `Pipeline 10 tahap selesai: ${res.total_awal} -> ${res.total_bersih} baris bersih (${res.jumlah_outlier_terdeteksi} outlier, ${res.jumlah_duplikat} duplikat).`,
      });
    }
    toast.success('Pipeline Preprocessing berhasil dijalankan dan disimpan.');
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-64 rounded-[24px]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Data Mining · Preprocessing (Khusus RASON)
          </h1>
          <p className="text-sm text-[#64748B]">
            Alur pembersihan data pengamatan RASON 10 tahap sebelum Exploratory Data Analysis &amp; K-Means
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate('/data-mining/eda')}>
          <span>Lanjut ke EDA</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Ringkasan KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold text-[#64748B]">Raw Data RASON</p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-[#12304A] tabular-nums">
              {rows.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold text-[#64748B]">Duplikat (Tgl+UTC)</p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-[#0EA5E9] tabular-nums">
              {duplicateCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold text-[#64748B]">
              Outlier Terdeteksi (IQR × {ambangIqr})
            </p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-[#F59E0B] tabular-nums">
              {detectedOutlierIds.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold text-[#64748B]">
              Ready for K-Means
            </p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-[#16A34A] tabular-nums">
              {savedResult?.total_bersih ??
                Math.max(
                  0,
                  rows.length -
                    (hapusDuplikat ? duplicateCount : 0) -
                    (hapusOutlier ? detectedOutlierIds.length : 0)
                )}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Pipeline Visual 10 Tahap */}
      <Card>
        <CardHeader>
          <SectionTitle
            title="PIPELINE PREPROCESSING DATA RASON (10 TAHAP)"
            infoText="Menampilkan jumlah baris sebelum dan sesudah pemrosesan pada setiap tahapan."
          />
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {liveStages.map((stage, idx) => {
              const delta = stage.jumlah_sesudah - stage.jumlah_sebelum;
              const isLast = idx === liveStages.length - 1;
              return (
                <div
                  key={stage.tahap}
                  className={`relative rounded-2xl border p-3.5 transition-colors ${
                    isLast
                      ? 'border-[#16A34A]/40 bg-[#16A34A]/5'
                      : 'border-[#E2E8F0] bg-[#F5FAFF]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0057B8]">
                      Tahap {idx + 1}
                    </span>
                    {!isLast && (
                      <ChevronRight className="h-3.5 w-3.5 text-[#64748B] hidden lg:block" />
                    )}
                  </div>
                  <p className="text-xs font-extrabold text-[#12304A]">
                    {stage.tahap}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B] leading-snug min-h-[28px]">
                    {stage.deskripsi}
                  </p>
                  <div className="mt-2.5 pt-2 border-t border-[#E2E8F0]/80 flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-[#64748B]">
                      {stage.jumlah_sebelum} →{' '}
                      <strong className="text-[#12304A]">
                        {stage.jumlah_sesudah}
                      </strong>
                    </span>
                    {delta !== 0 ? (
                      <span className="font-bold text-[#F59E0B]">{delta}</span>
                    ) : (
                      <span className="text-[#16A34A] font-semibold">Tetap</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Konfigurasi Preprocessing */}
      <Card>
        <CardHeader>
          <SectionTitle
            title="PENGATURAN PREPROCESSING"
            infoText="Outlier dideteksi dengan rentang antarkuartil (Q1 - 1.5*IQR hingga Q3 + 1.5*IQR)."
          />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Penanganan Nilai Kosong (Missing Value)</Label>
              <SelectNative
                value={strategiMissing}
                onChange={(e) =>
                  setStrategiMissing(e.target.value as MissingStrategy)
                }
              >
                <option value="median">Imputasi Median (Direkomendasikan)</option>
                <option value="mean">Imputasi Rata-Rata (Mean)</option>
                <option value="drop">Hapus Baris Tidak Lengkap</option>
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label>Kebijakan Duplikat (Tanggal + UTC)</Label>
              <SelectNative
                value={hapusDuplikat ? 'drop' : 'keep'}
                onChange={(e) => setHapusDuplikat(e.target.value === 'drop')}
              >
                <option value="drop">Hapus Baris Duplikat</option>
                <option value="keep">Pertahankan Duplikat</option>
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label>Kebijakan Outlier Terdeteksi</Label>
              <SelectNative
                value={hapusOutlier ? 'drop' : 'keep'}
                onChange={(e) => setHapusOutlier(e.target.value === 'drop')}
              >
                <option value="drop">Sisihkan Outlier dari Dataset Mining</option>
                <option value="keep">Pertahankan Outlier dalam Analisis</option>
              </SelectNative>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs text-[#64748B]">
              {savedResult ? (
                <span className="inline-flex items-center gap-1.5 text-[#16A34A] font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Tersimpan: {savedResult.total_bersih} dari {savedResult.total_awal} baris siap untuk K-Means
                </span>
              ) : (
                <span>Belum dijalankan. Klik tombol di kanan untuk memproses.</span>
              )}
            </div>
            <Button onClick={handleRun} disabled={running}>
              {running ? (
                <Layers className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>
                {running ? 'Memproses Pipeline...' : 'Jalankan Preprocessing'}
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Daftar Outlier */}
      <Card>
        <CardHeader>
          <SectionTitle
            title={`DAFTAR BARIS OUTLIER TERDETEKSI (${outlierRows.length})`}
          />
        </CardHeader>
        <CardContent>
          {outlierRows.length === 0 ? (
            <p className="text-sm text-[#16A34A] flex items-center gap-2">
              <Filter className="h-4 w-4" />
              Tidak ada outlier ekstrem ditemukan pada parameter saat ini.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                  <tr className="border-b border-[#E2E8F0]">
                    <th className="py-2.5 px-3">Tanggal (UTC)</th>
                    <th className="py-2.5 px-3">Jam</th>
                    <th className="py-2.5 px-3 text-right">Pressure</th>
                    <th className="py-2.5 px-3 text-right">BK (°C)</th>
                    <th className="py-2.5 px-3 text-right">BB (°C)</th>
                    <th className="py-2.5 px-3 text-right">RH (%)</th>
                    <th className="py-2.5 px-3 text-right">Kec (kt)</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                  {outlierRows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3 font-mono">
                        {formatUtcDateIndo(r.tanggal, true)}
                      </td>
                      <td className="py-2.5 px-3 font-mono">{r.jam_utc}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#DC2626]">
                        {r.pressure}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{r.bk}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{r.bb}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{r.rh}%</td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {r.kecepatan_angin}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="py-2.5 px-3 text-[#64748B]">
                        {r.keterangan}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
