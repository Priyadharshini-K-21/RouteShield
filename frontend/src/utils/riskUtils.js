export const RISK_TIERS = {
  LOW: {
    label: 'LOW',
    color: '#9caf88',
    glowColor: 'rgba(156, 175, 136, 0.55)',
    bgClass: 'bg-[#9caf88]/15 text-[#c5d6b4] border-[#9caf88]/35',
    dotClass: 'bg-[#9caf88]',
  },
  MODERATE: {
    label: 'MODERATE',
    color: '#d4a359',
    glowColor: 'rgba(212, 163, 89, 0.55)',
    bgClass: 'bg-[#d4a359]/15 text-[#ebd0a0] border-[#d4a359]/35',
    dotClass: 'bg-[#d4a359]',
  },
  HIGH: {
    label: 'HIGH',
    color: '#cc5500',
    glowColor: 'rgba(204, 85, 0, 0.6)',
    bgClass: 'bg-[#cc5500]/20 text-[#ff944d] border-[#cc5500]/45',
    dotClass: 'bg-[#cc5500]',
  },
  SEVERE: {
    label: 'SEVERE',
    color: '#e04f33',
    glowColor: 'rgba(224, 79, 51, 0.65)',
    bgClass: 'bg-[#e04f33]/20 text-[#ff8b73] border-[#e04f33]/45',
    dotClass: 'bg-[#e04f33]',
  },
  'NO TRAVEL': {
    label: 'NO TRAVEL',
    color: '#ff3b30',
    glowColor: 'rgba(255, 59, 48, 0.72)',
    bgClass: 'bg-[#ff3b30]/20 text-[#ffb4ae] border-[#ff3b30]/55',
    dotClass: 'bg-[#ff3b30]',
  },
  UNAVAILABLE: {
    label: 'UNAVAILABLE',
    color: '#737876',
    glowColor: 'rgba(115, 120, 118, 0.35)',
    bgClass: 'bg-[#a7a7a7]/10 text-[#a7a7a7] border-[#a7a7a7]/25',
    dotClass: 'bg-[#a7a7a7]',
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
      badgeClass: 'bg-[#a7a7a7]/15 text-[#d8dad9] border-[#a7a7a7]/30',
    };
  }
  if (weight <= 30000) {
    return {
      category: 'Light-Medium (<=30k lb)',
      estimatedGvw,
      isOverweight,
      ruleSummary: 'Wind >= 55 mph triggers NO TRAVEL for any load.',
      badgeClass: 'bg-[#9caf88]/15 text-[#c5d6b4] border-[#9caf88]/35',
    };
  }
  if (weight <= 40000) {
    return {
      category: 'Standard Heavy (30k-40k lb)',
      estimatedGvw,
      isOverweight,
      ruleSummary: 'Load > 30,000 lb escalates 45–54 mph wind to NO TRAVEL.',
      badgeClass: 'bg-[#d4a359]/15 text-[#ebd0a0] border-[#d4a359]/35',
    };
  }
  return {
    category: 'Max Heavy (>40k lb)',
    estimatedGvw,
    isOverweight,
    ruleSummary:
      'Load > 30,000 lb: 45–54 mph wind -> NO TRAVEL; Load > 40,000 lb: 35–44 mph wind -> SEVERE.',
    badgeClass: isOverweight
      ? 'bg-[#ff3b30]/20 text-[#ffb4ae] border-[#ff3b30]/45'
      : 'bg-[#cc5500]/20 text-[#ff944d] border-[#cc5500]/45',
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
