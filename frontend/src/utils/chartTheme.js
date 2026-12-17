/**
 * Shared Recharts visual configuration matching the RouteShield dark command-centre theme.
 * Prevents React 18 StrictMode bar-animation stalls and removes Recharts' light grey hover cursor border.
 */

export const CHART_GRID_PROPS = {
  strokeDasharray: '3 3',
  stroke: 'rgba(167, 167, 167, 0.14)',
  vertical: false,
};

export const CHART_AXIS_TICK = {
  fontSize: 11,
  fill: '#a7a7a7',
};

export const CHART_AXIS_LINE = {
  stroke: 'rgba(167, 167, 167, 0.35)',
};

export const CHART_LEGEND_STYLE = {
  fontSize: 11,
  color: '#d6d9d7',
  paddingTop: '6px',
};

const TOOLTIP_SHARED_STYLES = {
  contentStyle: {
    backgroundColor: 'rgba(16, 20, 18, 0.96)',
    border: '1px solid rgba(156, 175, 136, 0.28)',
    borderRadius: '0.75rem',
    color: '#f3f4f1',
    fontSize: '12px',
    boxShadow: '0 12px 30px -8px rgba(0, 0, 0, 0.78)',
  },
  itemStyle: {
    color: '#f3f4f1',
  },
  labelStyle: {
    color: '#9caf88',
    fontWeight: 600,
    marginBottom: '4px',
  },
};

export const BAR_TOOLTIP_PROPS = {
  ...TOOLTIP_SHARED_STYLES,
  cursor: {
    fill: 'rgba(156, 175, 136, 0.08)',
    stroke: 'none',
  },
};

export const LINE_TOOLTIP_PROPS = {
  ...TOOLTIP_SHARED_STYLES,
  cursor: {
    stroke: 'rgba(156, 175, 136, 0.35)',
    strokeWidth: 1,
  },
};

export const ACTIVE_BAR_STYLE = {
  fillOpacity: 0.88,
  stroke: 'none',
};

export const ZERO_SAFE_Y_DOMAIN = [
  0,
  (dataMax) => (Number.isFinite(dataMax) && dataMax > 0 ? Math.ceil(dataMax * 1.15) : 10),
];

export const NON_ZERO_MIN_POINT_SIZE = (value) => (Number(value) > 0 ? 4 : 0);

export const ROUTE_COMPARISON_SERIES = [
  { dataKey: 'No-Travel Miles', color: '#ff3b30' },
  { dataKey: 'Severe Miles', color: '#e04f33' },
  { dataKey: 'High Miles', color: '#cc5500' },
  { dataKey: 'Avg Risk', color: '#9caf88' },
];

export const RISK_BREAKDOWN_SERIES = [
  { dataKey: 'Low', color: '#9caf88' },
  { dataKey: 'Moderate', color: '#d4a359' },
  { dataKey: 'High', color: '#cc5500' },
  { dataKey: 'Severe', color: '#e04f33' },
  { dataKey: 'No Travel', color: '#ff3b30' },
];
