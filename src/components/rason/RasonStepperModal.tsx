import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input, Label, SelectNative } from '@/src/components/ui/input';
import { StatusBadge } from '@/src/components/ui/status-badge';
import { useAuth } from '@/src/context/AuthContext';
import { validateRasonRow } from '@/src/lib/aerologiValidation';
import {
  cn,
  formatJamUtcBadge,
  formatUtcDateIndo,
  getTodayUtcDateString,
} from '@/src/lib/utils';
import { activityService } from '@/src/services/activityService';
import { rasonService } from '@/src/services/rasonService';
import { settingsService } from '@/src/services/settingsService';
import {
  RasonJam,
  RasonObservation,
  UploadedMedia,
} from '@/src/types/aerologi';

const STEPS = [
  { num: 1, label: 'Monitoring Harian' },
  { num: 2, label: 'Monitoring Balon RASON' },
  { num: 3, label: 'Konfirmasi' },
  { num: 4, label: 'Selesai' },
];

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];

const createInitialForm = (): Omit<RasonObservation, 'id'> => ({
  tanggal: getTodayUtcDateString(),
  jam_utc: '00',
  tab_pab: '23.45.00',
  tcd_pcd: '00.12.00',
  b_putih: 1,
  trf: 1,
  parasut: 1,
  ket_harian: '',
  pressure: 1009.7,
  bk: 25.4,
  bb: 24.1,
  rh: 90,
  arah_angin: 60,
  kecepatan_angin: 3,
  awan_l: '2CuSc',
  awan_m: '2As',
  awan_h: '1Ci',
  present_weather: '2',
  frek: 403.10024,
  delta_t: 0.05,
  delta_rh: 2.5,
  delta_h: -3.9,
  ops: '98603',
  press_akhir: 11.7,
  keterangan: 'I.P',
  no_tr: String(9100000 + Math.floor(1000 + Math.random() * 8999)),
  foto_no_tr: null,
  petugas: 'Petugas A/Petugas B',
  status: 'Completed',
  status_data: 'Lengkap',
});

export function RasonStepperModal({
  open,
  onOpenChange,
  editingRecord,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingRecord: RasonObservation | null;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<Omit<RasonObservation, 'id'>>(
    createInitialForm
  );
  const [allRows, setAllRows] = useState<RasonObservation[]>([]);
  const [ketOptions, setKetOptions] = useState<string[]>(['I.P', 'M.T', 'N.S']);
  const [newKetInput, setNewKetInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setNewKetInput('');
      Promise.all([rasonService.list(), settingsService.get()]).then(
        ([rows, st]) => {
          setAllRows(rows);
          setKetOptions(st.ket_rason_opsi);
        }
      );
      if (editingRecord) {
        const { id: _id, ...rest } = editingRecord;
        setForm({ ...rest });
      } else {
        setForm(createInitialForm());
      }
    }
  }, [open, editingRecord]);

  const validation = useMemo(
    () => validateRasonRow(form, allRows, editingRecord?.id),
    [form, allRows, editingRecord?.id]
  );

  const handleAddKetOption = async () => {
    const clean = newKetInput.trim().toUpperCase();
    if (!clean) return;
    const updated = await settingsService.addKetOption('rason', clean);
    setKetOptions(updated.ket_rason_opsi);
    setForm((prev) => ({ ...prev, keterangan: clean }));
    setNewKetInput('');
    toast.success(`Kode KET "${clean}" ditambahkan.`);
  };

  const validateStep1 = () => {
    const step1Fields = [
      'tanggal',
      'jam_utc',
      'tab_pab',
      'tcd_pcd',
      'b_putih',
      'trf',
      'parasut',
      'pressure',
      'rh',
      'arah_angin',
    ];
    for (const f of step1Fields) {
      if (validation.cellErrors[f]) {
        toast.error(validation.cellErrors[f]);
        return false;
      }
    }
    return true;
  };

  const validateStep2 = () => {
    const step2Fields = ['ops', 'no_tr'];
    for (const f of step2Fields) {
      if (validation.cellErrors[f]) {
        toast.error(validation.cellErrors[f]);
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    setStep((s) => Math.min(4, s + 1));
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
      toast.error('Data gagal diproses. Format foto harus JPG, JPEG, atau PNG.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error('Data gagal diproses. Ukuran foto maksimal 2 MB.');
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
      setForm((prev) => ({ ...prev, foto_no_tr: media }));
    };
    reader.onerror = () => {
      toast.error('Data gagal diproses.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!validateStep1() || !validateStep2()) return;
    setSubmitting(true);
    toast.info('Data sedang diproses.');

    try {
      const payload: Omit<RasonObservation, 'id'> = {
        ...form,
        ops: form.ops.trim().toUpperCase(),
        status: validation.status,
        status_data: validation.status_data,
      };

      if (editingRecord) {
        await rasonService.update(editingRecord.id, payload);
        if (user) {
          await activityService.log({
            pengguna: user.nama,
            role: user.role,
            modul: 'Monitoring RASON',
            aksi: 'Edit Pengamatan RASON',
            detail: `Memperbarui RASON ${payload.tanggal} ${payload.jam_utc} UTC (${payload.no_tr || 'Pending'}) dengan status ${payload.status}.`,
          });
        }
      } else {
        await rasonService.create(payload);
        if (user) {
          await activityService.log({
            pengguna: user.nama,
            role: user.role,
            modul: 'Monitoring RASON',
            aksi: 'Tambah Pengamatan RASON',
            detail: `Menambah RASON ${payload.tanggal} ${payload.jam_utc} UTC (${payload.no_tr || 'Pending'}) oleh ${payload.petugas}.`,
          });
        }
      }

      toast.success('Data berhasil disimpan.');
      onSaved();
      setStep(4);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Data gagal diproses.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const parseNumInput = (val: string): number | null => {
    if (val.trim() === '') return null;
    const n = Number(val);
    return Number.isNaN(n) ? null : n;
  };

  const isNilOps = form.ops.trim().toUpperCase() === 'NIL';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>
            {editingRecord
              ? 'Edit Pengamatan RASON (Stepper 4 Langkah)'
              : 'Tambah Pengamatan RASON (Stepper 4 Langkah)'}
          </DialogTitle>
          <DialogDescription>
            Format data Aerologi Stasiun Meteorologi Kelas II Minangkabau Padang (waktu UTC).
          </DialogDescription>
        </DialogHeader>

        {/* Stepper Header */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 pb-3 border-b border-[#E2E8F0]">
          {STEPS.map((s) => {
            const active = step === s.num;
            const done = step > s.num;
            return (
              <div
                key={s.num}
                className={cn(
                  'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors',
                  active
                    ? 'border-[#0057B8] bg-[#EAF4FF] text-[#0057B8]'
                    : done
                      ? 'border-[#16A34A]/30 bg-[#16A34A]/10 text-[#15803D]'
                      : 'border-[#E2E8F0] bg-[#F5FAFF]/50 text-[#64748B]'
                )}
              >
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                    active
                      ? 'bg-[#0057B8] text-white'
                      : done
                        ? 'bg-[#16A34A] text-white'
                        : 'bg-[#E2E8F0] text-[#64748B]'
                  )}
                >
                  {done ? <Check className="h-3 w-3" /> : s.num}
                </span>
                <span className="truncate">{s.label}</span>
              </div>
            );
          })}
        </div>

        {/* STEP 1: MONITORING HARIAN */}
        {step === 1 && (
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label>TGL (UTC)</Label>
                <Input
                  type="date"
                  value={form.tanggal}
                  onChange={(e) =>
                    setForm({ ...form, tanggal: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>JAM (UTC)</Label>
                <SelectNative
                  value={form.jam_utc}
                  onChange={(e) =>
                    setForm({ ...form, jam_utc: e.target.value as RasonJam })
                  }
                >
                  <option value="00">00</option>
                  <option value="12">12</option>
                </SelectNative>
              </div>
              <div className="space-y-1">
                <Label>TAB/PAB (jj.mm.dd)</Label>
                <Input
                  value={form.tab_pab}
                  placeholder="01.23.00"
                  onChange={(e) =>
                    setForm({ ...form, tab_pab: e.target.value })
                  }
                  className={cn(
                    'font-mono',
                    validation.cellErrors.tab_pab && 'border-[#DC2626]'
                  )}
                />
                {validation.cellErrors.tab_pab && (
                  <p className="text-[11px] text-[#DC2626]">
                    {validation.cellErrors.tab_pab}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label>TCD/PCD (jj.mm.dd)</Label>
                <Input
                  value={form.tcd_pcd}
                  placeholder="01.48.00"
                  onChange={(e) =>
                    setForm({ ...form, tcd_pcd: e.target.value })
                  }
                  className={cn(
                    'font-mono',
                    validation.cellErrors.tcd_pcd && 'border-[#DC2626]'
                  )}
                />
                {validation.cellErrors.tcd_pcd && (
                  <p className="text-[11px] text-[#DC2626]">
                    {validation.cellErrors.tcd_pcd}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label>B. PUTIH (Jml)</Label>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={form.b_putih}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      b_putih: Math.max(0, parseInt(e.target.value || '0', 10)),
                    })
                  }
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>TRF (Jml)</Label>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={form.trf}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      trf: Math.max(0, parseInt(e.target.value || '0', 10)),
                    })
                  }
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>PARASUT (Jml)</Label>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={form.parasut}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      parasut: Math.max(0, parseInt(e.target.value || '0', 10)),
                    })
                  }
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>TEKANAN (hPa, 900–1100)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={form.pressure ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, pressure: parseNumInput(e.target.value) })
                  }
                  className={cn(
                    'font-mono',
                    validation.cellErrors.pressure && 'border-[#DC2626]'
                  )}
                />
                {validation.cellErrors.pressure && (
                  <p className="text-[11px] text-[#DC2626]">
                    {validation.cellErrors.pressure}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label>BK (°C)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={form.bk ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, bk: parseNumInput(e.target.value) })
                  }
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>BB (°C)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={form.bb ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, bb: parseNumInput(e.target.value) })
                  }
                  className={cn(
                    'font-mono',
                    validation.cellWarnings.bb && 'border-[#F59E0B]'
                  )}
                />
                {validation.cellWarnings.bb && (
                  <p className="text-[11px] text-[#B45309] font-semibold">
                    {validation.cellWarnings.bb}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label>RH (%, 0–100)</Label>
                <Input
                  type="number"
                  step="1"
                  value={form.rh ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, rh: parseNumInput(e.target.value) })
                  }
                  className={cn(
                    'font-mono',
                    validation.cellErrors.rh && 'border-[#DC2626]'
                  )}
                />
                {validation.cellErrors.rh && (
                  <p className="text-[11px] text-[#DC2626]">
                    {validation.cellErrors.rh}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label>ARAH (0–360°)</Label>
                <Input
                  type="number"
                  step="1"
                  value={form.arah_angin ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, arah_angin: parseNumInput(e.target.value) })
                  }
                  className={cn(
                    'font-mono',
                    validation.cellErrors.arah_angin && 'border-[#DC2626]'
                  )}
                />
                {validation.cellErrors.arah_angin && (
                  <p className="text-[11px] text-[#DC2626]">
                    {validation.cellErrors.arah_angin}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label>KEC (knot)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={form.kecepatan_angin ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kecepatan_angin: parseNumInput(e.target.value),
                    })
                  }
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>AWAN L</Label>
                <Input
                  value={form.awan_l}
                  placeholder="3CuSc atau /"
                  onChange={(e) =>
                    setForm({ ...form, awan_l: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>AWAN M</Label>
                <Input
                  value={form.awan_m}
                  placeholder="2As atau /"
                  onChange={(e) =>
                    setForm({ ...form, awan_m: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>AWAN H</Label>
                <Input
                  value={form.awan_h}
                  placeholder="1Ci atau -"
                  onChange={(e) =>
                    setForm({ ...form, awan_h: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>PRESENT WEATHER (Kode Angka)</Label>
                <Input
                  value={form.present_weather}
                  placeholder="1, 2, 3, 21, 60, 61, 63, 96"
                  onChange={(e) =>
                    setForm({ ...form, present_weather: e.target.value })
                  }
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>KET (Monitoring Harian · Opsional)</Label>
                <Input
                  value={form.ket_harian}
                  placeholder="Boleh kosong"
                  onChange={(e) =>
                    setForm({ ...form, ket_harian: e.target.value })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: MONITORING BALON RASON */}
        {step === 2 && (
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label>TGL (UTC)</Label>
                <Input value={form.tanggal} disabled className="font-mono bg-[#F5F7FA]" />
              </div>
              <div className="space-y-1">
                <Label>JAM (UTC)</Label>
                <Input value={form.jam_utc} disabled className="font-mono bg-[#F5F7FA]" />
              </div>
              <div className="space-y-1">
                <Label>FREK (5 Desimal)</Label>
                <Input
                  type="number"
                  step="0.00001"
                  value={form.frek ?? ''}
                  placeholder="403.10024"
                  onChange={(e) =>
                    setForm({ ...form, frek: parseNumInput(e.target.value) })
                  }
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>ΔT (2 Desimal)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.delta_t ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, delta_t: parseNumInput(e.target.value) })
                  }
                  className="font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label>ΔRH (1 Desimal)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={form.delta_rh ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, delta_rh: parseNumInput(e.target.value) })
                  }
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>ΔH (1 Desimal)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={form.delta_h ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, delta_h: parseNumInput(e.target.value) })
                  }
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>OPS s/d (ft atau NIL)</Label>
                <Input
                  value={form.ops}
                  placeholder="98603 atau NIL"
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
                <Label>Press (hPa){isNilOps ? ' · Opsional (NIL)' : ''}</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={form.press_akhir ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      press_akhir: parseNumInput(e.target.value),
                    })
                  }
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>NO TR (7 Digit Unik)</Label>
                <Input
                  value={form.no_tr}
                  maxLength={7}
                  placeholder="9102401"
                  onChange={(e) => setForm({ ...form, no_tr: e.target.value })}
                  className={cn(
                    'font-mono',
                    validation.cellErrors.no_tr && 'border-[#DC2626]'
                  )}
                />
                {validation.cellErrors.no_tr && (
                  <p className="text-[11px] font-semibold text-[#DC2626]">
                    {validation.cellErrors.no_tr}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label>PETUGAS (Nama1/Nama2)</Label>
                <Input
                  value={form.petugas}
                  placeholder="Petugas A/Petugas B"
                  onChange={(e) =>
                    setForm({ ...form, petugas: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1">
                <Label>KET (Kode Balon RASON)</Label>
                <SelectNative
                  value={form.keterangan}
                  onChange={(e) =>
                    setForm({ ...form, keterangan: e.target.value })
                  }
                >
                  <option value="">-- Pilih Kode --</option>
                  {ketOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  {form.keterangan && !ketOptions.includes(form.keterangan) && (
                    <option value={form.keterangan}>{form.keterangan}</option>
                  )}
                </SelectNative>
                <div className="flex items-center gap-1.5 pt-1">
                  <Input
                    value={newKetInput}
                    onChange={(e) => setNewKetInput(e.target.value)}
                    placeholder="Tambah kode baru..."
                    className="h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2"
                    onClick={handleAddKetOption}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>FOTO NO TR (JPG / JPEG / PNG, Maks. 2 MB)</Label>
              {form.foto_no_tr ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={form.foto_no_tr.dataUrl}
                      alt={form.foto_no_tr.name}
                      className="h-16 w-16 rounded-xl object-cover border border-[#E2E8F0] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#12304A] truncate">
                        {form.foto_no_tr.name}
                      </p>
                      <p className="text-[11px] font-mono text-[#64748B]">
                        {(form.foto_no_tr.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setForm({ ...form, foto_no_tr: null })}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus Foto</span>
                  </Button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#0057B8]/30 bg-[#F5FAFF] p-4 text-xs font-semibold text-[#0057B8] hover:border-[#0057B8] cursor-pointer">
                  <Upload className="h-4 w-4" />
                  <span>Unggah Foto NO TR (JPG, JPEG, atau PNG)</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>
        )}

        {/* STEP 3: KONFIRMASI */}
        {step === 3 && (
          <div className="space-y-4 py-2">
            {validation.warningMessages.length > 0 && (
              <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-xs text-[#B45309] flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Peringatan Validasi (Boleh Disimpan):</p>
                  {validation.warningMessages.map((w, i) => (
                    <p key={i}>• {w}</p>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-4 space-y-2 text-xs">
                <p className="font-extrabold uppercase tracking-wider text-[#0057B8]">
                  Ringkasan Monitoring Harian
                </p>
                <div className="grid grid-cols-2 gap-y-1.5">
                  <span className="text-[#64748B]">TGL / JAM:</span>
                  <span className="font-mono font-bold text-[#12304A]">
                    {formatUtcDateIndo(form.tanggal, true)} · {formatJamUtcBadge(form.jam_utc)}
                  </span>
                  <span className="text-[#64748B]">TAB/PAB & TCD/PCD:</span>
                  <span className="font-mono">
                    {form.tab_pab || '-'} / {form.tcd_pcd || '-'}
                  </span>
                  <span className="text-[#64748B]">B. PUTIH / TRF / PARASUT:</span>
                  <span className="font-mono">
                    {form.b_putih} / {form.trf} / {form.parasut}
                  </span>
                  <span className="text-[#64748B]">TEKANAN / BK / BB / RH:</span>
                  <span className="font-mono font-semibold">
                    {form.pressure ?? '-'} hPa · {form.bk ?? '-'}°C / {form.bb ?? '-'}°C · {form.rh ?? '-'}%
                  </span>
                  <span className="text-[#64748B]">ANGIN (ARAH / KEC):</span>
                  <span className="font-mono">
                    {form.arah_angin ?? '-'}° / {form.kecepatan_angin ?? '-'} kt
                  </span>
                  <span className="text-[#64748B]">AWAN (L / M / H):</span>
                  <span>
                    {form.awan_l || '-'} · {form.awan_m || '-'} · {form.awan_h || '-'}
                  </span>
                  <span className="text-[#64748B]">PRESENT WEATHER:</span>
                  <span className="font-mono">{form.present_weather || '-'}</span>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-4 space-y-2 text-xs">
                <p className="font-extrabold uppercase tracking-wider text-[#0057B8]">
                  Ringkasan Monitoring Balon RASON
                </p>
                <div className="grid grid-cols-2 gap-y-1.5 items-center">
                  <span className="text-[#64748B]">NO TR:</span>
                  <span className="font-mono font-bold text-[#12304A]">
                    {form.no_tr || '-'}
                  </span>
                  <span className="text-[#64748B]">FREK / OPS / Press:</span>
                  <span className="font-mono">
                    {form.frek ?? '-'} · {form.ops || '-'} · {form.press_akhir ?? '-'}
                  </span>
                  <span className="text-[#64748B]">ΔT / ΔRH / ΔH:</span>
                  <span className="font-mono">
                    {form.delta_t ?? '-'} / {form.delta_rh ?? '-'} / {form.delta_h ?? '-'}
                  </span>
                  <span className="text-[#64748B]">KET:</span>
                  <span className="font-mono font-bold">{form.keterangan || '-'}</span>
                  <span className="text-[#64748B]">PETUGAS:</span>
                  <span className="font-semibold">{form.petugas || '-'}</span>
                  <span className="text-[#64748B]">Status Otomatis:</span>
                  <span>
                    <StatusBadge status={validation.status} />
                  </span>
                  <span className="text-[#64748B]">Foto NO TR:</span>
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon className="h-3.5 w-3.5 text-[#0057B8]" />
                    {form.foto_no_tr ? form.foto_no_tr.name : 'Tidak ada'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: SELESAI */}
        {step === 4 && (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16A34A]/15 text-[#16A34A]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-[#12304A]">
                Pengamatan RASON Tersimpan
              </h3>
              <p className="text-xs text-[#64748B]">
                Data {formatUtcDateIndo(form.tanggal)} ({formatJamUtcBadge(form.jam_utc)}) dengan NO TR{' '}
                <strong className="font-mono text-[#12304A]">{form.no_tr || '-'}</strong>{' '}
                telah dicatat dan direkam ke riwayat aktivitas.
              </p>
            </div>
            <div className="flex justify-center gap-2 pt-2">
              {!editingRecord && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setForm(createInitialForm());
                    setStep(1);
                  }}
                >
                  Tambah Pengamatan Lagi
                </Button>
              )}
              <Button onClick={() => onOpenChange(false)}>Tutup</Button>
            </div>
          </div>
        )}

        {step < 4 && (
          <div className="flex items-center justify-between pt-3 border-t border-[#E2E8F0]">
            <div>
              {step > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep((s) => s - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Sebelumnya</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onOpenChange(false)}
                >
                  Batal
                </Button>
              )}
            </div>

            <div>
              {step < 3 ? (
                <Button type="button" onClick={handleNext}>
                  <span>Berikutnya</span>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting}
                >
                  <Check className="h-4 w-4" />
                  <span>{submitting ? 'Memproses...' : 'Simpan Pengamatan'}</span>
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
