import React, { useEffect, useState } from 'react';
import {
  FileSignature,
  KeyRound,
  RotateCcw,
  Save,
  UserCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input, Label } from '@/src/components/ui/input';
import {
  InfoRowCard,
  SectionTitle,
  Skeleton,
} from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { activityService } from '@/src/services/activityService';
import { settingsService } from '@/src/services/settingsService';
import { userService } from '@/src/services/userService';
import { SignatoryPair, StationSettings } from '@/src/types/aerologi';

export function PengaturanPage() {
  const { user, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<StationSettings | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const data = await settingsService.get();
      setForm(data);
      setLoading(false);
    };
    load();
  }, []);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!oldPassword || !newPassword || !confirmPassword) {
      toast.error('Lengkapi seluruh kolom kata sandi.');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Konfirmasi password baru tidak cocok.');
      return;
    }

    const users = await userService.list();
    const account = users.find((u) => u.id === user.id);
    if (!account || account.password !== oldPassword) {
      toast.error('Password lama tidak sesuai.');
      return;
    }

    await userService.update(account.id, { password: newPassword });
    await activityService.log({
      pengguna: user.nama,
      role: user.role,
      modul: 'Pengaturan · Keamanan',
      aksi: 'Ganti Password',
      detail: `Pengguna ${user.username} memperbarui kata sandi (simulasi lokal).`,
      status: 'Success',
    });
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    toast.success('Kata sandi berhasil diperbarui.');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !isAdmin) return;
    await settingsService.save(form);
    if (user) {
      await activityService.log({
        pengguna: user.nama,
        role: user.role,
        modul: 'Pengaturan',
        aksi: 'Simpan Pengaturan',
        detail: `Konfigurasi stasiun, kop laporan, penandatangan, & parameter (IQR=${form.ambang_iqr}, K=${form.default_k}) diperbarui.`,
        status: 'Success',
      });
    }
    toast.success('Pengaturan stasiun & penandatangan berhasil disimpan.');
  };

  const handleResetDemo = async () => {
    await settingsService.resetAllDemoData();
    const fresh = await settingsService.get();
    setForm(fresh);
    setResetConfirmOpen(false);
    if (user) {
      await activityService.log({
        pengguna: user.nama,
        role: user.role,
        modul: 'Pengaturan',
        aksi: 'Reset Data Demo',
        detail: 'Seluruh data demo localStorage (Sep–Nov 2026) dikembalikan ke kondisi awal.',
        status: 'Warning',
      });
    }
    toast.success('Seluruh data demo telah dikembalikan ke kondisi awal.');
  };

  const updateSignatory = (
    target: 'ttd_rason' | 'ttd_pibal' | 'ttd_gabungan',
    field: keyof SignatoryPair,
    value: string
  ) => {
    if (!form) return;
    setForm({
      ...form,
      [target]: {
        ...form[target],
        [field]: value,
      },
    });
  };

  if (loading || !form) {
    return <Skeleton className="h-80 rounded-[24px]" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#12304A]">
          Pengaturan &amp; Profil Pengguna
        </h1>
        <p className="text-sm text-[#64748B]">
          Informasi akun aktif, kop surat &amp; 3 penandatangan laporan, parameter analisis, serta pemulihan data demo
        </p>
      </div>

      {/* Profil & Ganti Password */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <SectionTitle title="PROFIL PENGGUNA AKTIF" />
          </CardHeader>
          <CardContent className="space-y-3">
            <InfoRowCard
              icon={<UserCircle2 className="h-4 w-4" />}
              label="Nama Lengkap"
              value={user?.nama ?? '-'}
            />
            <InfoRowCard
              icon={<UserCircle2 className="h-4 w-4" />}
              label="Username"
              value={user?.username ?? '-'}
            />
            <InfoRowCard
              icon={<UserCircle2 className="h-4 w-4" />}
              label="NIP (Demo)"
              value={user?.nip ?? '-'}
            />
            <InfoRowCard
              icon={<KeyRound className="h-4 w-4" />}
              label="Hak Akses (Role)"
              value={user?.role ?? '-'}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <SectionTitle
              title="GANTI PASSWORD (SIMULASI)"
              infoText="Mengubah password akun di localStorage untuk simulasi login."
            />
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div className="space-y-1">
                <Label>Password Saat Ini</Label>
                <Input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="Masukkan password saat ini"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Password Baru (Min. 6 karakter)</Label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Masukkan password baru"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Konfirmasi Password Baru</Label>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password baru"
                  required
                />
              </div>
              <div className="flex justify-end pt-1">
                <Button type="submit">
                  <KeyRound className="h-4 w-4" />
                  <span>Perbarui Password</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Konfigurasi Stasiun, Kop Laporan & Penandatangan (ADMIN) */}
      {isAdmin && (
        <>
          <form onSubmit={handleSave} className="space-y-6">
            <Card>
              <CardHeader>
                <SectionTitle title="IDENTITAS KOP STASIUN & PARAMETER ANALISIS (ADMIN)" />
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Nama Instansi (Kop)</Label>
                    <Input
                      value={form.nama_instansi}
                      onChange={(e) =>
                        setForm({ ...form, nama_instansi: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Nama Stasiun</Label>
                    <Input
                      value={form.nama_stasiun}
                      onChange={(e) =>
                        setForm({ ...form, nama_stasiun: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <Label>Alamat Stasiun</Label>
                    <Input
                      value={form.alamat_stasiun}
                      onChange={(e) =>
                        setForm({ ...form, alamat_stasiun: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Telepon / Fax</Label>
                    <Input
                      value={form.telepon_fax}
                      onChange={(e) =>
                        setForm({ ...form, telepon_fax: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Email Stasiun</Label>
                    <Input
                      value={form.email_stasiun}
                      onChange={(e) =>
                        setForm({ ...form, email_stasiun: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Kode Stasiun WMO</Label>
                    <Input
                      value={form.kode_wmo}
                      onChange={(e) =>
                        setForm({ ...form, kode_wmo: e.target.value })
                      }
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Elevasi (meter dpl)</Label>
                    <Input
                      type="number"
                      value={form.elevasi_m}
                      onChange={(e) =>
                        setForm({ ...form, elevasi_m: Number(e.target.value) })
                      }
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Pengali Ambang Outlier IQR</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={form.ambang_iqr}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          ambang_iqr: Number(e.target.value),
                        })
                      }
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Jumlah Cluster Bawaan (K)</Label>
                    <Input
                      type="number"
                      min={2}
                      max={6}
                      value={form.default_k}
                      onChange={(e) =>
                        setForm({ ...form, default_k: Number(e.target.value) })
                      }
                      className="font-mono"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Pengaturan 3 Pasang Penandatangan Laporan */}
            <Card>
              <CardHeader>
                <SectionTitle
                  title="PENANDATANGAN LAPORAN (3 PASANG)"
                  infoText="Ditampilkan pada pratinjau cetak, PDF, dan Excel Laporan RASON, Laporan PIBAL, serta Laporan Gabungan."
                />
              </CardHeader>
              <CardContent className="space-y-6">
                {(
                  [
                    { key: 'ttd_rason', title: '1. Penandatangan Laporan RASON' },
                    { key: 'ttd_pibal', title: '2. Penandatangan Laporan PIBAL' },
                    {
                      key: 'ttd_gabungan',
                      title: '3. Penandatangan Laporan Gabungan PIBAL & RASON',
                    },
                  ] as const
                ).map((item) => {
                  const pair = form[item.key];
                  return (
                    <div
                      key={item.key}
                      className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF]/60 p-4 space-y-3"
                    >
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#0057B8] flex items-center gap-1.5">
                        <FileSignature className="h-4 w-4" />
                        <span>{item.title}</span>
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-3">
                          <p className="text-[11px] font-bold text-[#64748B]">
                            Penandatangan Kiri (Menyetujui)
                          </p>
                          <div className="space-y-1">
                            <Label>Jabatan</Label>
                            <Input
                              value={pair.kiri_jabatan}
                              onChange={(e) =>
                                updateSignatory(item.key, 'kiri_jabatan', e.target.value)
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Nama (Demo)</Label>
                            <Input
                              value={pair.kiri_nama}
                              onChange={(e) =>
                                updateSignatory(item.key, 'kiri_nama', e.target.value)
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>NIP (Demo)</Label>
                            <Input
                              value={pair.kiri_nip}
                              onChange={(e) =>
                                updateSignatory(item.key, 'kiri_nip', e.target.value)
                              }
                              className="font-mono"
                            />
                          </div>
                        </div>

                        <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-3">
                          <p className="text-[11px] font-bold text-[#64748B]">
                            Penandatangan Kanan
                          </p>
                          <div className="space-y-1">
                            <Label>Jabatan</Label>
                            <Input
                              value={pair.kanan_jabatan}
                              onChange={(e) =>
                                updateSignatory(item.key, 'kanan_jabatan', e.target.value)
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Nama (Demo)</Label>
                            <Input
                              value={pair.kanan_nama}
                              onChange={(e) =>
                                updateSignatory(item.key, 'kanan_nama', e.target.value)
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>NIP (Demo)</Label>
                            <Input
                              value={pair.kanan_nip}
                              onChange={(e) =>
                                updateSignatory(item.key, 'kanan_nip', e.target.value)
                              }
                              className="font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div className="flex justify-end pt-2">
                  <Button type="submit">
                    <Save className="h-4 w-4" />
                    <span>Simpan Pengaturan &amp; Penandatangan</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>

          <Card>
            <CardHeader>
              <SectionTitle
                title="PEMULIHAN DATA DEMO (LOCALSTORAGE)"
                infoText="Mengembalikan data RASON, PIBAL (Sep–Nov 2026), Pengguna, Riwayat, dan Mining ke kondisi awal."
              />
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-xs text-[#64748B]">
                Gunakan tombol ini apabila Anda ingin mengatur ulang seluruh perubahan uji coba di browser kembali ke dataset demo Sep–Nov 2026.
              </p>
              <Button
                variant="destructive"
                onClick={() => setResetConfirmOpen(true)}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset data demo</span>
              </Button>
            </CardContent>
          </Card>
        </>
      )}

      <Dialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Seluruh Data Demo?</DialogTitle>
            <DialogDescription>
              Semua penambahan, pengeditan, atau penghapusan data di localStorage akan dikembalikan ke data awal periode 1 September – 30 November 2026.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setResetConfirmOpen(false)}
            >
              Batal
            </Button>
            <Button variant="destructive" onClick={handleResetDemo}>
              Ya, Reset Sekarang
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
