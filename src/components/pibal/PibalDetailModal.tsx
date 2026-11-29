import React from 'react';
import { Calendar, Clock, FileText, User } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { StatusBadge } from '@/src/components/ui/status-badge';
import { formatUtcDateIndo } from '@/src/lib/utils';
import { PibalObservation } from '@/src/types/aerologi';

export function PibalDetailModal({
  record,
  open,
  onOpenChange,
}: {
  record: PibalObservation | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!record) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2.5">
            <span>Detail Pengamatan PIBAL</span>
            <StatusBadge status={record.status} />
          </DialogTitle>
          <DialogDescription>
            Catatan pengamatan balon pilot independen (waktu UTC)
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Card Ringkasan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3.5 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF4FF] text-[#0057B8]">
                <Calendar className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">Tanggal (UTC)</p>
                <p className="font-mono text-xs font-bold text-[#12304A]">
                  {formatUtcDateIndo(record.tanggal)}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3.5 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF4FF] text-[#0057B8]">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">Jam UTC</p>
                <p className="font-mono text-xs font-bold text-[#12304A]">
                  {record.jam_utc}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3.5 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF4FF] text-[#0057B8]">
                <User className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">Petugas</p>
                <p className="text-xs font-bold text-[#12304A]">
                  {record.petugas}
                </p>
              </div>
            </div>
          </div>

          {/* Tabel Parameter Pengamatan Dinamis */}
          <div className="rounded-2xl border border-[#E2E8F0] overflow-hidden">
            <div className="bg-[#EAF4FF]/65 px-4 py-2.5 border-b border-[#E2E8F0]">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#12304A]">
                Parameter Pengamatan PIBAL
              </p>
            </div>
            {record.parameter_dinamis.length === 0 ? (
              <p className="p-4 text-xs text-[#64748B]">
                Tidak ada parameter dinamis tercatat.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B] bg-[#F5FAFF]/50">
                    <th className="py-2 px-4 font-semibold">No</th>
                    <th className="py-2 px-4 font-semibold">Nama Parameter</th>
                    <th className="py-2 px-4 font-semibold text-right">Nilai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                  {record.parameter_dinamis.map((p, idx) => (
                    <tr key={p.id}>
                      <td className="py-2 px-4 font-mono text-[#64748B]">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-4 font-semibold text-[#12304A]">
                        {p.nama}
                      </td>
                      <td className="py-2 px-4 text-right font-mono font-bold text-[#0057B8]">
                        {p.nilai}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Keterangan & Dokumen */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-1 text-xs">
              <p className="font-bold text-[#12304A]">Keterangan</p>
              <p className="text-[#64748B]">{record.keterangan}</p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2 text-xs">
              <p className="font-bold text-[#12304A]">Dokumen</p>
              <p className="font-mono text-[#0057B8] flex items-center gap-1.5">
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate">{record.dokumen || '-'}</span>
              </p>
              {record.dokumen_lampiran &&
                record.dokumen_lampiran.type.startsWith('image/') && (
                  <img
                    src={record.dokumen_lampiran.dataUrl}
                    alt={record.dokumen_lampiran.name}
                    className="max-h-40 rounded-xl border border-[#E2E8F0] object-contain"
                  />
                )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
