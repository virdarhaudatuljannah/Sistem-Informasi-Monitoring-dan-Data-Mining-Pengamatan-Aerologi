import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Trash2, Upload } from 'lucide-react';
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
import { StatusBadge } from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { validatePibalRow } from '@/src/lib/aerologiValidation';
import { cn, getTodayUtcDateString } from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { pibalService } from '@/src/services/pibalService';
import { settingsService } from '@/src/services/settingsService';
import {
  PibalJam,
  PibalObservation,
  UploadedMedia,
} from '@/src/types/aerologi';

const MAX_DOC_BYTES = 3 * 1024 * 1024;

const createEmptyPibal = (): Omit<PibalObservation, 'id'> => ({
  tanggal: getTodayUtcDateString(),
  jam_utc: '06',
  b_merah: 1,
  lampion: 0,
  ops: '16500',
  ket_kode: 'LIC',
  bmkg_soft: '06.10.00',
  petugas: 'Petugas B',
  keterangan: '',
  dokumen_lampiran: null,
  status: 'Completed',
  status_data: 'Lengkap',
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
  const [ketOptions, setKetOptions] = useState<string[]>([
    'LIC',
    'RA',
    'BB',
    'MLC',
    'LL',
  ]);
  const [newKet, setNewKet] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setNewKet('');
      settingsService.get().then((st) => setKetOptions(st.ket_pibal_opsi));
      if (editingRecord) {
        const { id: _id, ...rest } = editingRecord;
        setForm({ ...rest });
      } else {
        setForm(createEmptyPibal());
      }
    }
  }, [open, editingRecord]);

  const validation = useMemo(() => validatePibalRow(form), [form]);

  const handleAddKet = async () => {
    const clean = newKet.trim().toUpperCase();
    if (!clean) return;
    const updated = await settingsService.addKetOption('pibal', clean);
    setKetOptions(updated.ket_pibal_opsi);
    setForm((prev) => ({ ...prev, ket_kode: clean }));
    setNewKet('');
    toast.success(`Kode KET PIBAL "${clean}" ditambahkan.`);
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
      setForm((prev) => ({ ...prev, dokumen_lampiran: media }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.tanggal) {
      toast.error('Data belum lengkap.');
      return;
    }
    if (validation.errorMessages.length > 0) {
      toast.error(validation.errorMessages[0]);
      return;
    }

    setSaving(true);
    toast.info('Data sedang diproses.');
    try {
      const payload: Omit<PibalObservation, 'id'> = {
        ...form,
        ops: form.ops.trim().toUpperCase(),
        status: validation.status,
        status_data: validation.status_data,
      };

      if (editingRecord) {
        await pibalService.update(editingRecord.id, payload);
        if (user) {
          await activityService.log({
            pengguna: user.nama,
            role: user.role,
            modul: 'Monitoring PIBAL',
            aksi: 'Edit Pengamatan PIBAL',
            detail: `Memperbarui PIBAL ${payload.tanggal} ${payload.jam_utc} UTC (${payload.status}).`,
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
            detail: `Menambah PIBAL ${payload.tanggal} ${payload.jam_utc} UTC oleh ${payload.petugas}.`,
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
          <DialogTitle className="flex items-center gap-2.5">
            <span>
              {editingRecord
                ? 'Edit Pengamatan PIBAL'
                : 'Tambah Pengamatan PIBAL'}
            </span>
            <StatusBadge status={validation.status} />
          </DialogTitle>
          <DialogDescription>
            Format pengamatan PIBAL Stasiun Meteorologi Kelas II Minangkabau (06 &amp; 18 UTC).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>TGL (UTC)</Label>
              <Input
                type="date"
                value={form.tanggal}
                onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>JAM (UTC)</Label>
              <SelectNative
                value={form.jam_utc}
                onChange={(e) => {
                  const nextJam = e.target.value as PibalJam;
                  setForm({
                    ...form,
                    jam_utc: nextJam,
                    lampion: editingRecord ? form.lampion : nextJam === '18' ? 1 : 0,
                  });
                }}
              >
                <option value="06">06</option>
                <option value="18">18</option>
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label>PETUGAS (Satu Nama)</Label>
              <Input
                value={form.petugas}
                placeholder="Petugas B"
                onChange={(e) => setForm({ ...form, petugas: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label>FASILITAS · B.MERAH</Label>
              <Input
                type="number"
                min={0}
                step={1}
                value={form.b_merah}
                onChange={(e) =>
                  setForm({
                    ...form,
                    b_merah: Math.max(0, parseInt(e.target.value || '0', 10)),
                  })
                }
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label>FASILITAS · LAMPION</Label>
              <Input
                type="number"
                min={0}
                step={1}
                value={form.lampion}
                onChange={(e) =>
                  setForm({
                    ...form,
                    lampion: Math.max(0, parseInt(e.target.value || '0', 10)),
                  })
                }
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label>OPS s/d (ft / NIL)</Label>
              <Input
                value={form.ops}
                placeholder="16500 atau NIL"
                onChange={(e) => setForm({ ...form, ops: e.target.value })}
                className={cn(
                  'font-mono',
                  validation.cellErrors.ops && 'border-[#DC2626]'
                )}
              />
              {validation.cellErrors.ops && (
                <p className="text-[11px] text-[#DC2626]">
                  {validation.cellErrors.ops}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label>BMKG Soft (jj.mm.dd)</Label>
              <Input
                value={form.bmkg_soft}
                placeholder="06.05.00"
                onChange={(e) =>
                  setForm({ ...form, bmkg_soft: e.target.value })
                }
                className={cn(
                  'font-mono',
                  validation.cellErrors.bmkg_soft && 'border-[#DC2626]'
                )}
              />
              {validation.cellErrors.bmkg_soft && (
                <p className="text-[11px] text-[#DC2626]">
                  {validation.cellErrors.bmkg_soft}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>KET (Kode Pengamatan)</Label>
              <SelectNative
                value={form.ket_kode}
                onChange={(e) => setForm({ ...form, ket_kode: e.target.value })}
              >
                <option value="">-- Pilih Kode --</option>
                {ketOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                {form.ket_kode && !ketOptions.includes(form.ket_kode) && (
                  <option value={form.ket_kode}>{form.ket_kode}</option>
                )}
              </SelectNative>
              <div className="flex items-center gap-1.5 pt-1">
                <Input
                  value={newKet}
                  onChange={(e) => setNewKet(e.target.value)}
                  placeholder="Tambah kode baru..."
                  className="h-8 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2"
                  onClick={handleAddKet}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <Label>KET (Catatan Bebas · Opsional)</Label>
              <Textarea
                value={form.keterangan}
                placeholder="Misal: Banyak awan rendah (boleh kosong)"
                onChange={(e) =>
                  setForm({ ...form, keterangan: e.target.value })
                }
                className="min-h-[76px]"
              />
            </div>
          </div>

          {/* Upload Dokumen / Foto Opsional */}
          <div className="space-y-1.5">
            <Label>Lampiran Foto / Dokumen Opsional (JPG, JPEG, PNG, PDF · Maks. 3 MB)</Label>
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
              <label className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#0057B8]/30 bg-[#F5FAFF] p-3 text-xs font-semibold text-[#0057B8] hover:border-[#0057B8] cursor-pointer">
                <Upload className="h-4 w-4" />
                <span>Unggah Lampiran Opsional</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            )}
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
