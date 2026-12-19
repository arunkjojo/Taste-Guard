import React from 'react';
import { AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react';
import { SafetyStatus } from '../types/tasteguard';

interface SafetyBadgeProps {
  status: SafetyStatus;
  compact?: boolean;
}

export const SafetyBadge: React.FC<SafetyBadgeProps> = ({ status, compact = false }) => {
  if (status === 'SAFE') {
    return (
      <span
        className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-[#EAF9EE] text-[#006E2D] font-semibold ${
          compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1 text-xs'
        }`}
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Safe
      </span>
    );
  }

  if (status === 'CAUTION') {
    return (
      <span
        className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-[#FEF3C7] text-[#92400E] font-semibold ${
          compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1 text-xs'
        }`}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Caution
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-[#FFEDEA] text-[#BA1A1A] font-semibold ${
        compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1 text-xs'
      }`}
    >
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Blocked
    </span>
  );
};
