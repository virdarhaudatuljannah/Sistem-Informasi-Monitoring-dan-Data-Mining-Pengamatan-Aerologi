import React, { useEffect, useState } from 'react';
import {
  Pencil,
  Plus,
  Power,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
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
import { Input, Label, SelectNative } from '@/src/components/ui/input';
import { SectionTitle, Skeleton } from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { activityService } from '@/src/services/activityService';
import { userService } from '@/src/services/userService';
import { UserAccount, UserRole } from '@/src/types/aerologi';

export function ManajemenPenggunaPage() {
  const { user: currentUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nama, setNama] = useState('');
  const [nip, setNip] = useState('');
  const [role, setRole] = useState<UserRole>('TEKNISI');
  const [aktif, setAktif] = useState(true);
  const [formError, setFormError] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    try {
      const list = await userService.list();
      setUsers(list);
      setLoadError(null);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : 'Gagal memuat pengguna.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setUsername('');
    setPassword('');
    setNama('');
    setNip('');
    setRole('TEKNISI');
    setAktif(true);
    setFormError('');
    setDialogOpen(true);
  };

  const openEdit = (u: UserAccount) => {
    setEditingId(u.id);
    setUsername(u.username);
    setPassword('');
    setNama(u.nama);
    setNip(u.nip);
    setRole(u.role);
    setAktif(u.aktif);
    setFormError('');
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanUsername = username.trim();
    const cleanNama = nama.trim();
    if (cleanUsername.length < 3 || /\s/.test(cleanUsername)) {
      setFormError('Username minimal 3 karakter dan tidak boleh mengandung spasi.');
      return;
    }
    if (cleanNama.length < 3) {
      setFormError('Nama lengkap minimal 3 karakter.');
      return;
    }
    if (!editingId && password.length < 8) {
      setFormError('Password pengguna baru minimal 8 karakter.');
      return;
    }
    if (editingId && password.length > 0 && password.length < 8) {
      setFormError('Password baru minimal 8 karakter.');
      return;
    }

    try {
      if (editingId) {
        await userService.update(editingId, {
          username: cleanUsername,
          ...(password ? { password } : {}),
          nama: cleanNama,
          nip: nip.trim() || '-',
          role,
          aktif,
        });
        if (currentUser) {
          await activityService.log({
            pengguna: currentUser.nama,
            role: currentUser.role,
            modul: 'Manajemen Pengguna',
            aksi: 'Edit Pengguna',
            detail: `Memperbarui akun ${cleanUsername} (${role}, status ${aktif ? 'Aktif' : 'Nonaktif'}).`,
            status: 'Success',
          });
        }
        toast.success('Data pengguna diperbarui.');
      } else {
        await userService.create({
          username: cleanUsername,
          password,
          nama: cleanNama,
          nip: nip.trim() || '-',
          role,
          aktif,
        });
        if (currentUser) {
          await activityService.log({
            pengguna: currentUser.nama,
            role: currentUser.role,
            modul: 'Manajemen Pengguna',
            aksi: 'Tambah Pengguna',
            detail: `Menambah akun baru ${cleanUsername} (${role}).`,
            status: 'Success',
          });
        }
        toast.success('Pengguna baru berhasil ditambahkan.');
      }
      setDialogOpen(false);
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan.');
    }
  };

  const handleToggleAktif = async (u: UserAccount) => {
    if (u.username === currentUser?.username) {
      toast.error('Tidak dapat menonaktifkan akun yang sedang digunakan.');
      return;
    }
    const nextAktif = !u.aktif;
    await userService.update(u.id, { aktif: nextAktif });
    if (currentUser) {
      await activityService.log({
        pengguna: currentUser.nama,
        role: currentUser.role,
        modul: 'Manajemen Pengguna',
        aksi: nextAktif ? 'Aktifkan Pengguna' : 'Nonaktifkan Pengguna',
        detail: `Akun ${u.username} diubah menjadi ${nextAktif ? 'Aktif' : 'Nonaktif'}.`,
        status: nextAktif ? 'Success' : 'Warning',
      });
    }
    toast.success(
      `Akun ${u.username} berhasil ${nextAktif ? 'diaktifkan' : 'dinonaktifkan'}.`
    );
    await loadUsers();
  };

  const handleChangeRole = async (u: UserAccount, nextRole: UserRole) => {
    if (u.username === currentUser?.username) {
      toast.error('Tidak dapat mengubah peran akun yang sedang digunakan.');
      return;
    }
    if (u.role === nextRole) return;
    await userService.update(u.id, { role: nextRole });
    if (currentUser) {
      await activityService.log({
        pengguna: currentUser.nama,
        role: currentUser.role,
        modul: 'Manajemen Pengguna',
        aksi: 'Ubah Peran Pengguna',
        detail: `Peran ${u.username} diubah dari ${u.role} menjadi ${nextRole}.`,
        status: 'Success',
      });
    }
    toast.success(`Peran ${u.username} diubah menjadi ${nextRole}.`);
    await loadUsers();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.username === currentUser?.username) {
      toast.error('Anda tidak dapat menghapus akun yang sedang aktif digunakan.');
      setDeleteTarget(null);
      return;
    }
    try {
      await userService.remove(deleteTarget.id);
      if (currentUser) {
        await activityService.log({
          pengguna: currentUser.nama,
          role: currentUser.role,
          modul: 'Manajemen Pengguna',
          aksi: 'Hapus Pengguna',
          detail: `Menghapus akun ${deleteTarget.username}.`,
          status: 'Warning',
        });
      }
      toast.success(`Pengguna ${deleteTarget.username} dihapus.`);
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#12304A]">
            Manajemen Pengguna
          </h1>
          <p className="text-sm text-[#64748B]">
            Pendaftaran akun hanya dilakukan oleh Administrator. Kelola akun teknisi dan admin, ubah peran, serta aktifkan atau nonaktifkan akses.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          <span>Tambah Pengguna</span>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <SectionTitle title="DAFTAR AKUN PENGGUNA SISTEM" />
        </CardHeader>
        <CardContent>
          {loadError ? (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626]/25 bg-[#DC2626]/8 px-4 py-3 text-sm text-[#B91C1C]"
            >
              {loadError}
            </div>
          ) : loading ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-[#EAF4FF]/65 text-[#12304A]">
                  <tr className="border-b border-[#E2E8F0]">
                    <th className="py-3 px-3 font-bold">Username</th>
                    <th className="py-3 px-3 font-bold">Nama Lengkap</th>
                    <th className="py-3 px-3 font-bold">NIP</th>
                    <th className="py-3 px-3 font-bold">Peran (Role)</th>
                    <th className="py-3 px-3 font-bold">Status Akun</th>
                    <th className="py-3 px-3 font-bold text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                  {users.map((u) => {
                    const isSelf = u.username === currentUser?.username;
                    return (
                      <tr key={u.id} className="hover:bg-[#F5FAFF]">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#12304A]">
                          {u.username}
                          {isSelf && (
                            <span className="ml-1.5 text-[10px] font-sans font-semibold text-[#0057B8]">
                              (Anda)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#12304A]">
                          {u.nama}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#64748B]">
                          {u.nip}
                        </td>
                        <td className="py-2.5 px-3">
                          <SelectNative
                            value={u.role}
                            disabled={isSelf}
                            onChange={(e) =>
                              handleChangeRole(u, e.target.value as UserRole)
                            }
                            className="h-8 w-28 text-xs font-mono font-bold text-[#0057B8]"
                          >
                            <option value="TEKNISI">TEKNISI</option>
                            <option value="ADMIN">ADMIN</option>
                          </SelectNative>
                        </td>
                        <td className="py-2.5 px-3">
                          {u.aktif ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-[#16A34A]/25 bg-[#16A34A]/10 px-2.5 py-1 text-xs font-semibold text-[#15803D]">
                              <UserCheck className="h-3.5 w-3.5" />
                              Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-[#DC2626]/25 bg-[#DC2626]/10 px-2.5 py-1 text-xs font-semibold text-[#B91C1C]">
                              <UserX className="h-3.5 w-3.5" />
                              Nonaktif
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(u)}
                              className="p-1.5 rounded-lg text-[#0057B8] hover:bg-[#EAF4FF] cursor-pointer"
                              title="Edit pengguna"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => handleToggleAktif(u)}
                              className={`p-1.5 rounded-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                u.aktif
                                  ? 'text-[#F59E0B] hover:bg-[#F59E0B]/10'
                                  : 'text-[#16A34A] hover:bg-[#16A34A]/10'
                              }`}
                              title={
                                u.aktif ? 'Nonaktifkan akun' : 'Aktifkan akun'
                              }
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setDeleteTarget(u)}
                              className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              title="Hapus pengguna"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog Tambah / Edit Pengguna */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Edit Akun Pengguna' : 'Tambah Akun Pengguna'}
            </DialogTitle>
            <DialogDescription>
              Atur identitas, kata sandi, dan hak akses ADMIN atau TEKNISI.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3.5">
            {formError && (
              <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-3 py-2 text-xs font-semibold text-[#B91C1C]">
                {formError}
              </div>
            )}
            <div className="space-y-1">
              <Label>Username</Label>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Minimal 3 karakter tanpa spasi"
                required
              />
            </div>
            <div className="space-y-1">
              <Label>
                Password{' '}
                {editingId ? '(Kosongkan jika tidak ingin mengubah)' : '(Min. 8 karakter)'}
              </Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="******"
                required={!editingId}
              />
            </div>
            <div className="space-y-1">
              <Label>Nama Lengkap</Label>
              <Input
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Nama lengkap petugas/admin"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>NIP</Label>
                <Input
                  value={nip}
                  onChange={(e) => setNip(e.target.value)}
                  placeholder="Contoh: 19950101..."
                />
              </div>
              <div className="space-y-1">
                <Label>Peran (Role)</Label>
                <SelectNative
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                >
                  <option value="TEKNISI">TEKNISI</option>
                  <option value="ADMIN">ADMIN</option>
                </SelectNative>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Status Akun</Label>
              <SelectNative
                value={aktif ? 'aktif' : 'nonaktif'}
                onChange={(e) => setAktif(e.target.value === 'aktif')}
              >
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
              </SelectNative>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit">Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Hapus */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#DC2626]">
              <ShieldAlert className="h-5 w-5" />
              <span>Hapus Akun Pengguna?</span>
            </DialogTitle>
            <DialogDescription>
              Akun <strong>{deleteTarget?.username}</strong> ({deleteTarget?.nama}) akan dihapus dari daftar pengguna sistem.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              Ya, Hapus Pengguna
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
