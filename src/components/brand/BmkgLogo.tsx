import React from 'react';
import { cn } from '@/src/lib/utils';

export function BmkgLogo({ className }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/logo_bmkg_resmi_transparan.png"
      alt="Logo Resmi BMKG"
      className={cn(
        'h-10 w-10 shrink-0 object-contain',
        className
      )}
    />
  );
}
