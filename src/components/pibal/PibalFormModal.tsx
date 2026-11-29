import React, { useEffect, useState } from 'react';
import { FileText, Plus, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input, Label, SelectNative, Textarea } from '@/src/components/ui/input';
import { useAuth } from '@/src/context/AuthContext';
import { getTodayUtcDateString } from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { pibalService } from '@/src/services/pibalService';
import {
  JamUtc,
  ObservationStatus,
  PibalObservation,
  UploadedMedia,
} from '@/src/types/aerologi';

const MAX_DOC_BYTES = 3 * 1024 * 1024; // 3 MB

const createEmptyPibal = (): Omit<PibalObservation, 'id'> => ({
  tanggal: getTodayUtcDateString(),
  jam_utc: '00 UTC',
  status: 'Completed',
  status_data: 'Lengkap',
  petugas: 'Petugas B',
  keterangan: 'Pengamatan balon pilot (data demo).',
  dokumen: `PIBAL_DEMO_${getTodayUtcDateString().replace(/-/g, '')}_00Z.pdf`,
  dokumen_lampiran: null,
  parameter_dinamis: [
    { id: `pd-${Date.now()}-1`, nama: 'Parameter Demo 1', nilai: '24.0' },
    { id: `pd-${Date.now()}-2`, nama: 'Parameter Demo 2', nilai: '150' },
  ],
});

export function PibalFormModal({
  open,
  onOpenChange,
  editingRecord,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingRecord: PibalObservation | null;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const [form, setForm] = useState<Omit<PibalObservation, 'id'>>(createEmptyPibal);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (editingRecord) {
        const { id: _id, ...rest } = editingRecord;
        setForm({
          ...rest,
          parameter_dinamis: rest.parameter_dinamis.map((p) => ({ ...p })),
        });
      } else {
        setForm(createEmptyPibal());
      }
    }
  }, [open, editingRecord]);

  const addDynamicParam = () => {
    setForm((prev) => ({
      ...prev,
      parameter_dinamis: [
        ...prev.parameter_dinamis,
        {
          id: `pd-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          nama: `Parameter Demo ${prev.parameter_dinamis.length + 1}`,
          nilai: '',
        },
      ],
    }));
  };

  const removeDynamicParam = (paramId: string) => {
    setForm((prev) => ({
      ...prev,
      parameter_dinamis: prev.parameter_dinamis.filter((p) => p.id !== paramId),
    }));
  };

  const updateDynamicParam = (
    paramId: string,
    field: 'nama' | 'nilai',
    val: string
  ) => {
    setForm((prev) => ({
      ...prev,
      parameter_dinamis: prev.parameter_dinamis.map((p) =>
        p.id === paramId ? { ...p, [field]: val } : p
      ),
    }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'application/pdf',
    ];
    if (!allowed.includes(file.type.toLowerCase())) {
      toast.error('Data gagal diproses. Gunakan JPG, JPEG, PNG, atau PDF.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      toast.error('Data gagal diproses. Ukuran dokumen/foto maksimal 3 MB.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const media: UploadedMedia = {
        name: file.name,
        type: file.type,
        size: file.size,
        dataUrl: String(reader.result ?? ''),
      };
      setForm((prev) => ({
        ...prev,
        dokumen: file.name,
        dokumen_lampiran: media,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.tanggal || !form.petugas.trim()) {
      toast.error('Data belum lengkap.');
      return;
    }

    setSaving(true);
    toast.info('Data sedang diproses.');
    try {
      const status_data =
        form.status === 'Pending' || form.parameter_dinamis.length === 0
          ? 'Belum Lengkap'
          : 'Lengkap';
      const payload = { ...form, status_data } as Omit<PibalObservation, 'id'>;

      if (editingRecord) {
        await pibalService.update(editingRecord.id, payload);
        if (user) {
          await activityService.log({
            pengguna: user.nama,
            role: user.role,
            modul: 'Monitoring PIBAL',
            aksi: 'Edit Pengamatan PIBAL',
            detail: `Memperbarui PIBAL ${payload.tanggal} ${payload.jam_utc} (${payload.status}).`,
          });
        }
      } else {
        await pibalService.create(payload);
        if (user) {
          await activityService.log({
            pengguna: user.nama,
            role: user.role,
            modul: 'Monitoring PIBAL',
            aksi: 'Tambah Pengamatan PIBAL',
            detail: `Menambah PIBAL ${payload.tanggal} ${payload.jam_utc} oleh ${payload.petugas}.`,
          });
        }
      }
      toast.success('Data berhasil disimpan.');
      onSaved();
      onOpenChange(false);
    } catch {
      toast.error('Data gagal diproses.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {editingRecord
              ? 'Edit Pengamatan PIBAL'
              : 'Tambah Pengamatan PIBAL'}
          </DialogTitle>
          <DialogDescription>
            Modul PIBAL berdiri sendiri dengan parameter pengamatan dinamis yang mudah disesuaikan.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Tanggal (UTC)</Label>
              <Input
                type="date"
                value={form.tanggal}
                onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Jam UTC</Label>
              <SelectNative
                value={form.jam_utc}
                onChange={(e) =>
                  setForm({ ...form, jam_utc: e.target.value as JamUtc })
                }
              >
                <option value="00 UTC">00 UTC</option>
                <option value="12 UTC">12 UTC</option>
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <SelectNative
                value={form.status}
                onChange={(e) =>
                  setForm({
                    ...form,
                    status: e.target.value as ObservationStatus,
                  })
                }
              >
                <option value="Completed">Completed</option>
                <option value="Pending">Pending</option>
                <option value="Trouble">Trouble</option>
              </SelectNative>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Petugas</Label>
              <SelectNative
                value={form.petugas}
                onChange={(e) => setForm({ ...form, petugas: e.target.value })}
              >
                <option value="Petugas A">Petugas A</option>
                <option value="Petugas B">Petugas B</option>
                <option value="Petugas C">Petugas C</option>
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label>Nama Dokumen</Label>
              <Input
                value={form.dokumen}
                onChange={(e) => setForm({ ...form, dokumen: e.target.value })}
                placeholder="Nama berkas referensi..."
              />
            </div>
          </div>

          {/* Parameter Dinamis */}
          <div className="space-y-2 rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF]/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <Label>Parameter Pengamatan Dinamis (Label Demo)</Label>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={addDynamicParam}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Baris</span>
              </Button>
            </div>

            {form.parameter_dinamis.length === 0 ? (
              <p className="text-xs text-[#64748B] py-2">
                Belum ada parameter ditambahkan.
              </p>
            ) : (
              <div className="space-y-2">
                {form.parameter_dinamis.map((param) => (
                  <div key={param.id} className="flex items-center gap-2">
                    <Input
                      value={param.nama}
                      onChange={(e) =>
                        updateDynamicParam(param.id, 'nama', e.target.value)
                      }
                      placeholder="Nama kolom / parameter"
                    />
                    <Input
                      value={param.nilai}
                      onChange={(e) =>
                        updateDynamicParam(param.id, 'nilai', e.target.value)
                      }
                      placeholder="Nilai"
                      className="w-40 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => removeDynamicParam(param.id)}
                      className="p-2 rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                      aria-label="Hapus baris parameter"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upload Dokumen / Foto Opsional */}
          <div className="space-y-1.5">
            <Label>Dokumen / Foto Opsional (JPG, JPEG, PNG, PDF · Maks. 3 MB)</Label>
            {form.dokumen_lampiran ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3">
                <div className="flex items-center gap-3 min-w-0">
                  {form.dokumen_lampiran.type.startsWith('image/') ? (
                    <img
                      src={form.dokumen_lampiran.dataUrl}
                      alt={form.dokumen_lampiran.name}
                      className="h-14 w-14 rounded-xl object-cover border border-[#E2E8F0]"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAF4FF] text-[#0057B8]">
                      <FileText className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#12304A] truncate">
                      {form.dokumen_lampiran.name}
                    </p>
                    <p className="text-[11px] font-mono text-[#64748B]">
                      {(form.dokumen_lampiran.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() =>
                    setForm({ ...form, dokumen_lampiran: null })
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus</span>
                </Button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#0057B8]/30 bg-[#F5FAFF] p-3.5 text-xs font-semibold text-[#0057B8] hover:border-[#0057B8] cursor-pointer">
                <Upload className="h-4 w-4" />
                <span>Unggah Dokumen atau Foto Opsional</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="space-y-1">
            <Label>Keterangan</Label>
            <Textarea
              value={form.keterangan}
              onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan Pengamatan PIBAL'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
