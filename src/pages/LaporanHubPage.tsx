import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Cpu,
  FileText,
  Layers,
  Radio,
  TrendingUp,
  Wind,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { useAuth } from '@/src/context/AuthContext';

export function LaporanHubPage() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const mainCards = [
    {
      title: 'Laporan RASON',
      desc: 'Rekapitulasi operasional RASON bulanan (Monitoring Harian & Balon RASON, Pemakaian Alat, kolom lengkap A–AE), pratinjau kop resmi BMKG, cetak landscape, serta ekspor PDF & Excel.',
      icon: <Radio className="h-7 w-7 text-[#0057B8]" />,
      to: '/laporan/rason',
    },
    {
      title: 'Laporan PIBAL',
      desc: 'Laporan bulanan Balon Pilot (06 & 18 UTC) mencakup B.MERAH, LAMPION, OPS s/d, KET, BMKG Soft, PETUGAS, No. Urut, dan total J U M L A H dengan cetak portrait resmi.',
      icon: <Wind className="h-7 w-7 text-[#0EA5E9]" />,
      to: '/laporan/pibal',
    },
    {
      title: 'Laporan PIBAL & RASON',
      desc: 'Laporan gabungan 3 blok (RASON Harian, RASON Balon, PIBAL) yang dapat dipilih semua atau per blok dengan tata letak cetak terstruktur dan ekspor workbook Excel.',
      icon: <Layers className="h-7 w-7 text-[#16A34A]" />,
      to: '/laporan/gabungan',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#12304A]">
          Pusat Laporan Pengamatan Aerologi
        </h1>
        <p className="text-sm text-[#64748B]">
          Pratinjau resmi dengan kop dan penandatangan BMKG Minangkabau, cetak langsung, serta ekspor PDF dan ExcelJS
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {mainCards.map((item) => (
          <Card key={item.to} className="flex flex-col justify-between">
            <CardContent className="p-6 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF4FF]">
                  {item.icon}
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-extrabold text-[#12304A]">
                    {item.title}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#64748B]">
                    {item.desc}
                  </p>
                </div>
              </div>
              <Button
                className="w-full justify-between"
                onClick={() => navigate(item.to)}
              >
                <span>Buka Laporan</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#0057B8]">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#12304A]">
                Rekap Ketinggian (Sheet Grafik Ketinggian)
              </h3>
              <p className="text-xs text-[#64748B]">
                Rekapitulasi harian &amp; persentase capaian tekanan (&lt;100mb, &lt;30mb) RASON dan ketinggian (&gt;10000ft, &gt;19000ft) PIBAL per bulan.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => navigate('/laporan/rekap-ketinggian')}
          >
            <TrendingUp className="h-4 w-4" />
            <span>Buka Rekap Ketinggian</span>
          </Button>
        </CardContent>
      </Card>

      {isAdmin && (
        <Card>
          <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#0057B8]">
                <Cpu className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#12304A]">
                  Laporan Data Mining (Khusus Admin)
                </h3>
                <p className="text-xs text-[#64748B]">
                  Laporan hasil clustering K-Means RASON lengkap dengan centroid, profil cluster, dan ekspor PDF/Excel.
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              onClick={() => navigate('/laporan/data-mining')}
            >
              <FileText className="h-4 w-4" />
              <span>Buka Laporan Data Mining</span>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
