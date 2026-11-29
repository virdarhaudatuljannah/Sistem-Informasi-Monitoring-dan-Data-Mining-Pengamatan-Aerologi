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
import { formatJamUtcBadge, formatUtcDateIndo } from '@/src/lib/utils';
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
            Pengamatan Balon Pilot Stasiun Meteorologi Kelas II Minangkabau Padang (waktu UTC)
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3.5 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF4FF] text-[#0057B8]">
                <Calendar className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">TGL (UTC)</p>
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
                <p className="text-[11px] text-[#64748B]">JAM UTC</p>
                <p className="font-mono text-xs font-bold text-[#12304A]">
                  {formatJamUtcBadge(record.jam_utc)}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5FAFF] p-3.5 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF4FF] text-[#0057B8]">
                <User className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">PETUGAS</p>
                <p className="text-xs font-bold text-[#12304A]">
                  {record.petugas || '-'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] overflow-hidden">
            <div className="bg-[#EAF4FF]/65 px-4 py-2.5 border-b border-[#E2E8F0]">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#12304A]">
                Rincian Operasional PIBAL
              </p>
            </div>
            <table className="w-full text-left text-xs">
              <tbody className="divide-y divide-[#E2E8F0]/70 bg-white">
                {[
                  ['FASILITAS · B.MERAH', String(record.b_merah)],
                  ['FASILITAS · LAMPION', String(record.lampion)],
                  ['OPS s/d', record.ops ? (record.ops === 'NIL' ? 'NIL' : `${record.ops} ft`) : '-'],
                  ['KET (Kode)', record.ket_kode || '-'],
                  ['BMKG Soft', record.bmkg_soft || '-'],
                  ['Status Data', record.status_data],
                  ['KET (Catatan)', record.keterangan || '-'],
                ].map(([k, v]) => (
                  <tr key={k}>
                    <td className="py-2.5 px-4 font-semibold text-[#64748B] w-48 bg-[#F5FAFF]">
                      {k}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#12304A] font-semibold">
                      {v}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {record.dokumen_lampiran && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2 text-xs">
              <p className="font-bold text-[#12304A]">Lampiran</p>
              <p className="font-mono text-[#0057B8] flex items-center gap-1.5">
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate">{record.dokumen_lampiran.name}</span>
              </p>
              {record.dokumen_lampiran.type.startsWith('image/') && (
                <img
                  src={record.dokumen_lampiran.dataUrl}
                  alt={record.dokumen_lampiran.name}
                  className="max-h-48 rounded-xl border border-[#E2E8F0] object-contain"
                />
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
