export const RISK_TIERS = {
  LOW: {
    label: 'LOW',
    color: '#10b981',
    bgClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  MODERATE: {
    label: 'MODERATE',
    color: '#f59e0b',
    bgClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  HIGH: {
    label: 'HIGH',
    color: '#f97316',
    bgClass: 'bg-orange-50 text-orange-800 border-orange-200',
    dotClass: 'bg-orange-500',
  },
  SEVERE: {
    label: 'SEVERE',
    color: '#ef4444',
    bgClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-500',
  },
  'NO TRAVEL': {
    label: 'NO TRAVEL',
    color: '#881337',
    bgClass: 'bg-rose-950 text-rose-100 border-rose-800',
    dotClass: 'bg-rose-500',
  },
  UNAVAILABLE: {
    label: 'UNAVAILABLE',
    color: '#94a3b8',
    bgClass: 'bg-slate-100 text-slate-600 border-slate-300',
    dotClass: 'bg-slate-400',
  },
};

export function getRiskTierConfig(tier) {
  const key = String(tier || 'LOW').trim().toUpperCase();
  return RISK_TIERS[key] || RISK_TIERS.LOW;
}

export const TARE_WEIGHT_LBS = 35000;
export const FEDERAL_GVW_LIMIT_LBS = 80000;

/**
 * UI display helper mirroring the Django load-weight thresholds for form input hints.
 * Actual route risk classification and recommendations are always computed by Django.
 */
export function describeLoadWeightAdvisory(cargoLbs) {
  const weight = Number(cargoLbs) || 0;
  const estimatedGvw = TARE_WEIGHT_LBS + weight;
  const isOverweight = estimatedGvw > FEDERAL_GVW_LIMIT_LBS;

  if (weight <= 10000) {
    return {
      category: 'Empty / Very Light',
      estimatedGvw,
      isOverweight,
      ruleSummary: 'Wind >= 55 mph triggers NO TRAVEL for any load.',
      badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    };
  }
  if (weight <= 30000) {
    return {
      category: 'Light-Medium (<=30k lb)',
      estimatedGvw,
      isOverweight,
      ruleSummary: 'Wind >= 55 mph triggers NO TRAVEL for any load.',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (weight <= 40000) {
    return {
      category: 'Standard Heavy (30k-40k lb)',
      estimatedGvw,
      isOverweight,
      ruleSummary: 'Load > 30,000 lb escalates 45–54 mph wind to NO TRAVEL.',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    category: 'Max Heavy (>40k lb)',
    estimatedGvw,
    isOverweight,
    ruleSummary:
      'Load > 30,000 lb: 45–54 mph wind -> NO TRAVEL; Load > 40,000 lb: 35–44 mph wind -> SEVERE.',
    badgeClass: isOverweight
      ? 'bg-red-50 text-red-700 border-red-200'
      : 'bg-orange-50 text-orange-800 border-orange-200',
  };
}

export function formatDuration(totalMinutes) {
  const mins = Math.round(Number(totalMinutes) || 0);
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours === 0) return `${rem}m`;
  return `${hours}h ${rem}m`;
}

export function formatNumber(value, decimals = 1) {
  return Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDateTimeShort(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
