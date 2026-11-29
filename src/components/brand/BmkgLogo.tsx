import React from 'react';
import { cn } from '@/src/lib/utils';

export function BmkgLogo({ className }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/logo_bmkg_89aecb2b.jfif"
      alt="Logo Resmi BMKG"
      className={cn(
        'h-10 w-10 shrink-0 rounded-xl bg-white object-contain p-0.5 border border-[#E2E8F0]/80',
        className
      )}
    />
  );
}
