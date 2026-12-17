import React from 'react';
import { getRiskTierConfig } from '../utils/riskUtils';

export default function RiskBadge({ tier, size = 'sm' }) {
  const config = getRiskTierConfig(tier);
  const sizeClasses =
    size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-wide ${config.bgClass} ${sizeClasses}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${config.dotClass}`}
        style={{ boxShadow: `0 0 8px ${config.color}` }}
      />
      {config.label}
    </span>
  );
}
