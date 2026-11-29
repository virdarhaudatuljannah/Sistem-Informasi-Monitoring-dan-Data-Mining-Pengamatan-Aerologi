import * as React from 'react';
import { cn } from '@/src/lib/utils';
import { AlertTriangle, CheckCircle2, Clock, FolderOpen, Info } from 'lucide-react';
import {
  ActivityStatus,
  DataCompletenessStatus,
  ObservationStatus,
} from '@/src/types/aerologi';

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('animate-pulse rounded-xl bg-[#E2E8F0]/75', className)}
      {...props}
    />
  );
}

export function StatusBadge({ status }: { status: ObservationStatus }) {
  if (status === 'Completed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/25 bg-[#16A34A]/10 px-2.5 py-1 text-xs font-semibold text-[#15803D] whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
        Completed
      </span>
    );
  }
  if (status === 'Pending') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2.5 py-1 text-xs font-semibold text-[#B45309] whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
        Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DC2626]/25 bg-[#DC2626]/10 px-2.5 py-1 text-xs font-semibold text-[#B91C1C] whitespace-nowrap">
      <AlertTriangle className="h-3.5 w-3.5 text-[#DC2626]" />
      Trouble
    </span>
  );
}

export function ActivityStatusBadge({ status }: { status: ActivityStatus }) {
  if (status === 'Success') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/25 bg-[#16A34A]/10 px-2.5 py-1 text-xs font-semibold text-[#15803D] whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
        Success
      </span>
    );
  }
  if (status === 'Warning') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2.5 py-1 text-xs font-semibold text-[#B45309] whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
        Warning
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DC2626]/25 bg-[#DC2626]/10 px-2.5 py-1 text-xs font-semibold text-[#B91C1C] whitespace-nowrap">
      <AlertTriangle className="h-3.5 w-3.5 text-[#DC2626]" />
      Failed
    </span>
  );
}

export function SectionTitle({
  title,
  infoText,
  rightSlot,
}: {
  title: string;
  infoText?: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#12304A]">
          {title}
        </h2>
        {infoText && (
          <span
            title={infoText}
            className="inline-flex items-center justify-center text-[#0057B8]/70 hover:text-[#0057B8] cursor-help"
            aria-label={infoText}
          >
            <Info className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      {rightSlot}
    </div>
  );
}

export function InfoRowCard({
  icon,
  label,
  value,
  subValue,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  subValue?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[#E2E8F0] bg-[#F5FAFF]/80 px-4 py-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF4FF] text-[#0057B8]">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#64748B] truncate">{label}</p>
          {subValue && (
            <p className="text-[11px] text-[#64748B]/80 truncate">{subValue}</p>
          )}
        </div>
      </div>
      <div className="text-right font-mono text-sm font-bold text-[#12304A] tabular-nums shrink-0">
        {value}
      </div>
    </div>
  );
}

export function DataCompletenessBadge({
  status,
}: {
  status: DataCompletenessStatus;
}) {
  if (status === 'Lengkap') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#0057B8]/25 bg-[#EAF4FF] px-2.5 py-1 text-xs font-semibold text-[#0057B8] whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 text-[#0057B8]" />
        Lengkap
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2.5 py-1 text-xs font-semibold text-[#B45309] whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
      Belum Lengkap
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[16px] border border-dashed border-[#CBD5E1] bg-[#F8FBFF] px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#0057B8]">
        {icon ?? <FolderOpen className="h-6 w-6" />}
      </div>
      <h3 className="text-sm font-bold text-[#12304A]">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-xs text-[#64748B]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

