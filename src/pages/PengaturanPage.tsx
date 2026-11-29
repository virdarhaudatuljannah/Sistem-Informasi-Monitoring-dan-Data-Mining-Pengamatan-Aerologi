import React, { useEffect, useState } from 'react';
import { KeyRound, RotateCcw, Save, UserCircle2 } from 'lucide-react';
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
import { StationSettings } from '@/src/types/aerologi';

export function PengaturanPage() {
  const { user, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<StationSettings | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Ganti password simulasi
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
        detail: `Konfigurasi stasiun & parameter default (IQR=${form.ambang_iqr}, K=${form.default_k}) diperbarui.`,
        status: 'Success',
      });
    }
    toast.success('Pengaturan stasiun berhasil disimpan.');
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
        detail: 'Seluruh data demo localStorage dikembalikan ke kondisi awal.',
        status: 'Warning',
      });
    }
    toast.success('Seluruh data demo telah dikembalikan ke kondisi awal.');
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
          Informasi akun aktif, simulasi ubah kata sandi, serta konfigurasi stasiun dan pemulihan data demo
        </p>
      </div>

      {/* Profil & Ganti Password (untuk ADMIN & TEKNISI) */}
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

      {/* Konfigurasi Stasiun & Reset Demo (Khusus ADMIN) */}
      {isAdmin && (
        <>
          <Card>
            <CardHeader>
              <SectionTitle title="IDENTITAS STASIUN & PARAMETER ANALISIS (ADMIN)" />
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Nama Stasiun</Label>
                    <Input
                      value={form.nama_stasiun}
                      onChange={(e) =>
                        setForm({ ...form, nama_stasiun: e.target.value })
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
                    <Label>Lokasi Stasiun</Label>
                    <Input
                      value={form.lokasi}
                      onChange={(e) =>
                        setForm({ ...form, lokasi: e.target.value })
                      }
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

                <div className="flex justify-end pt-2">
                  <Button type="submit">
                    <Save className="h-4 w-4" />
                    <span>Simpan Pengaturan Stasiun</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <SectionTitle
                title="PEMULIHAN DATA DEMO (LOCALSTORAGE)"
                infoText="Mengembalikan data RASON, PIBAL, Pengguna, Riwayat, dan Mining ke kondisi awal 60 hari."
              />
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-xs text-[#64748B]">
                Gunakan tombol ini apabila Anda ingin mengatur ulang seluruh perubahan uji coba di browser kembali ke data dummy awal.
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
              Semua penambahan, pengeditan, atau penghapusan data di localStorage akan dikembalikan ke data awal 60 hari.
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
