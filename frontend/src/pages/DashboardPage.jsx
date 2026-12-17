import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Clock,
  CloudRain,
  MapPin,
  Route,
  Scale,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTrip } from '../context/TripContext';
import RouteMap from '../components/RouteMap';
import ForecastSlider from '../components/ForecastSlider';
import RiskBadge from '../components/RiskBadge';
import TripStateNotice from '../components/TripStateNotice';
import {
  describeLoadWeightAdvisory,
  formatDateTimeShort,
  formatDuration,
  formatNumber,
} from '../utils/riskUtils';
import {
  ACTIVE_BAR_STYLE,
  BAR_TOOLTIP_PROPS,
  CHART_AXIS_LINE,
  CHART_AXIS_TICK,
  CHART_GRID_PROPS,
  CHART_LEGEND_STYLE,
  RISK_BREAKDOWN_SERIES,
  ZERO_SAFE_Y_DOMAIN,
} from '../utils/chartTheme';

export default function DashboardPage() {
  const {
    activeTrip,
    appState,
    backendError,
    refreshTrips,
    isEvaluating,
    evaluationError,
    forecastMode,
    setForecastMode,
    forecastHour,
    setForecastHour,
    showHeatmap,
    setShowHeatmap,
    selectedRouteIndex,
    setSelectedRouteIndex,
  } = useTrip();

  if (!activeTrip) {
    return (
      <TripStateNotice
        appState={appState}
        backendError={backendError}
        onRetry={refreshTrips}
      />
    );
  }

  const routes = activeTrip.routes || [];
  const isNoSafeRoute = activeTrip.recommendation_status === 'NO_SAFE_ROUTE';
  const recommendedRoute = isNoSafeRoute
    ? null
    : routes.find((r) => r.is_recommended) || activeTrip.recommended_route || null;
  const primaryDisplayRoute = recommendedRoute || routes[0] || null;

  const loadWeightLbs = activeTrip.load_weight ?? activeTrip.load_weight_lbs ?? 0;
  const estimatedGvwLbs = activeTrip.estimated_gvw_lbs ?? 35000 + loadWeightLbs;
  const loadCategory = activeTrip.load_weight_category || 'Loaded';
  const weightAdvisory = describeLoadWeightAdvisory(loadWeightLbs);

  const severeMiles =
    primaryDisplayRoute?.severe_risk_miles ??
    primaryDisplayRoute?.risk_breakdown_miles?.severe ??
    0;
  const highMiles =
    primaryDisplayRoute?.high_risk_miles ??
    primaryDisplayRoute?.risk_breakdown_miles?.high ??
    0;
  const noTravelMiles =
    primaryDisplayRoute?.no_travel_miles ??
    primaryDisplayRoute?.risk_breakdown_miles?.no_travel ??
    0;

  const highestTier = (() => {
    const bd = primaryDisplayRoute?.risk_breakdown_miles || {};
    if (bd.no_travel > 0) return 'NO TRAVEL';
    if (bd.severe > 0) return 'SEVERE';
    if (bd.high > 0) return 'HIGH';
    if (bd.moderate > 0) return 'MODERATE';
    return 'LOW';
  })();

  const chartData = routes.map((r) => ({
    name: `Route ${r.route_index + 1}`,
    Low: r.risk_breakdown_miles?.low || 0,
    Moderate: r.risk_breakdown_miles?.moderate || 0,
    High: r.risk_breakdown_miles?.high || 0,
    Severe: r.risk_breakdown_miles?.severe || 0,
    'No Travel': r.risk_breakdown_miles?.no_travel || 0,
  }));

  const mapTopLeftOverlay = (
    <div className="glass-panel-elevated flex flex-wrap items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs">
      <button
        type="button"
        onClick={() => setSelectedRouteIndex(null)}
        className={`rounded-lg px-2.5 py-1 font-semibold transition ${selectedRouteIndex === null
          ? 'bg-[#9caf88] text-[#090b0a] shadow-sm'
          : 'text-[#a7a7a7] hover:bg-white/10 hover:text-[#f3f4f1]'
          }`}
      >
        All ({routes.length})
      </button>
      {routes.map((r) => (
        <button
          key={r.route_index}
          type="button"
          onClick={() => setSelectedRouteIndex(r.route_index)}
          className={`rounded-lg px-2.5 py-1 font-semibold transition ${selectedRouteIndex === r.route_index
            ? 'bg-[#9caf88] text-[#090b0a] shadow-sm'
            : 'text-[#a7a7a7] hover:bg-white/10 hover:text-[#f3f4f1]'
            }`}
        >
          R{r.route_index + 1}
          {r.is_recommended ? ' ★' : r.is_unsafe_no_travel ? ' ⚠' : ''}
        </button>
      ))}
    </div>
  );

  const mapTopRightOverlay = activeTrip.recommendation_summary ? (
    <div
      className={`glass-panel-elevated hidden max-w-xs rounded-xl p-3 text-xs md:block ${isNoSafeRoute
        ? 'border-[#cc5500]/55 bg-[#1c110b]/90'
        : 'border-[#9caf88]/35'
        }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${isNoSafeRoute ? 'text-[#ff944d]' : 'text-[#9caf88]'
            }`}
        >
          {isNoSafeRoute ? (
            <AlertOctagon className="h-3.5 w-3.5" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" />
          )}
          {isNoSafeRoute ? 'Weather Alert — No Safe Route' : 'Recommended Corridor'}
        </span>
        <Link
          to="/comparison"
          className="text-[10px] font-semibold text-[#a7a7a7] underline-offset-2 hover:text-[#f3f4f1] hover:underline"
        >
          Details
        </Link>
      </div>
      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#e5e7e4]">
        {activeTrip.recommendation_summary}
      </p>
    </div>
  ) : null;

  return (
    <div className="space-y-5">
      {/* Primary Command-Centre Workspace: Prominent Interactive Map */}
      <RouteMap
        trip={activeTrip}
        selectedRouteIndex={selectedRouteIndex}
        forecastMode={forecastMode}
        forecastHour={forecastHour}
        showHeatmap={showHeatmap}
        isLoading={isEvaluating}
        errorMessage={evaluationError}
        heightClass="h-[460px] lg:h-[520px]"
        overlayTopLeft={mapTopLeftOverlay}
        overlayTopRight={mapTopRightOverlay}
      />

      {/* Compact Command Strip: 5 Key Operations Metrics */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
        {/* 1. Active Trip & Routes Generated */}
        <div className="glass-panel rounded-2xl p-4 transition hover:border-[#a7a7a7]/30">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#a7a7a7]">
            <span>Active Trip &amp; Routes</span>
            <Route className="h-4 w-4 text-[#9caf88]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#f3f4f1]">
              {routes.length}
            </span>
            <span className="text-xs text-[#a7a7a7]">corridors evaluated</span>
          </div>
          <div className="mt-2 truncate text-xs text-[#a7a7a7]">
            {activeTrip.origin_input} → {activeTrip.destination_input}
          </div>
        </div>

        {/* 2. Recommended Route */}
        <div
          className={`glass-panel rounded-2xl p-4 transition ${isNoSafeRoute
            ? 'border-[#cc5500]/55 bg-[#cc5500]/10'
            : 'border-[#9caf88]/35 bg-[#9caf88]/[0.07]'
            }`}
        >
          <div
            className={`flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider ${isNoSafeRoute ? 'text-[#ff944d]' : 'text-[#9caf88]'
              }`}
          >
            <span>Recommended Route</span>
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="mt-2 truncate text-base font-bold text-[#f3f4f1]">
            {isNoSafeRoute
              ? 'No Safe Route (NO TRAVEL)'
              : recommendedRoute
                ? recommendedRoute.name
                : '—'}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[#a7a7a7]">
            <span>Avg Risk Score</span>
            <span className="font-mono font-semibold text-[#f3f4f1]">
              {primaryDisplayRoute?.average_risk_score ?? 0}
            </span>
          </div>
        </div>

        {/* 3. Trip Distance & Travel Time */}
        <div className="glass-panel rounded-2xl p-4 transition hover:border-[#a7a7a7]/30">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#a7a7a7]">
            <span>Distance &amp; ETA</span>
            <Clock className="h-4 w-4 text-[#9caf88]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-[#f3f4f1]">
              {formatDuration(primaryDisplayRoute?.total_duration_minutes)}
            </span>
            <span className="font-mono text-xs text-[#a7a7a7]">
              • {formatNumber(primaryDisplayRoute?.total_distance_miles, 1)} mi
            </span>
          </div>
          <div className="mt-2 text-xs text-[#a7a7a7]">
            ETA: {formatDateTimeShort(primaryDisplayRoute?.estimated_arrival_time)}
          </div>
        </div>

        {/* 4. Severe & High-Risk Exposure */}
        <div className="glass-panel rounded-2xl p-4 transition hover:border-[#a7a7a7]/30">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#a7a7a7]">
            <span>Weather Risk Overview</span>
            <CloudRain className="h-4 w-4 text-[#cc5500]" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <RiskBadge tier={highestTier} size="md" />
            <span className="font-mono text-xs font-semibold text-[#f3f4f1]">
              {primaryDisplayRoute?.exposed_risk_miles ?? 0} mi exposed
            </span>
          </div>
          <div className="mt-2 flex items-center gap-3 font-mono text-[11px] text-[#a7a7a7]">
            <span>Sev: {severeMiles}m</span>
            <span>High: {highMiles}m</span>
            {noTravelMiles > 0 && (
              <span className="font-bold text-[#ff8b73]">NT: {noTravelMiles}m</span>
            )}
          </div>
        </div>

        {/* 5. Load Weight & Checkpoint Interval */}
        <div className="glass-panel rounded-2xl p-4 transition hover:border-[#a7a7a7]/30">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#a7a7a7]">
            <span>Truck Load Profile</span>
            <Scale className="h-4 w-4 text-[#a7a7a7]" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold text-[#f3f4f1]">
              {loadWeightLbs.toLocaleString()}
            </span>
            <span className="text-xs text-[#a7a7a7]">lbs cargo</span>
          </div>
          <div className="mt-2 truncate text-xs text-[#a7a7a7]">
            {loadCategory} • {activeTrip.checkpoint_interval ?? activeTrip.checkpoint_interval_miles} mi step
          </div>
        </div>
      </div>

      {/* Weather Alerts / Recommendation Bar */}
      {activeTrip.recommendation_summary && (
        <div
          className={`glass-panel flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center ${isNoSafeRoute
            ? 'border-[#cc5500]/55 bg-[#cc5500]/12'
            : 'border-[#9caf88]/30'
            }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${isNoSafeRoute
                ? 'border-[#cc5500]/50 bg-[#cc5500]/20 text-[#ff944d]'
                : 'border-[#9caf88]/35 bg-[#9caf88]/15 text-[#9caf88]'
                }`}
            >
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div
                className={`text-[11px] font-bold uppercase tracking-wider ${isNoSafeRoute ? 'text-[#ff944d]' : 'text-[#9caf88]'
                  }`}
              >
                {isNoSafeRoute
                  ? 'Safety Advisory — Do Not Dispatch'
                  : 'Lexicographic Route Recommendation'}
              </div>
              <p className="mt-0.5 text-sm font-medium text-[#f3f4f1]">
                {activeTrip.recommendation_summary}
              </p>
            </div>
          </div>
          <Link
            to="/comparison"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#a7a7a7]/25 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-[#f3f4f1] transition hover:border-[#9caf88]/50 hover:bg-[#9caf88]/15"
          >
            Compare All {routes.length} Routes <ArrowRight className="h-3.5 w-3.5 text-[#9caf88]" />
          </Link>
        </div>
      )}

      {/* 0-48 Hour Corridor Forecast Slider */}
      <ForecastSlider
        forecastMode={forecastMode}
        setForecastMode={setForecastMode}
        forecastHour={forecastHour}
        setForecastHour={setForecastHour}
        showHeatmap={showHeatmap}
        setShowHeatmap={setShowHeatmap}
        departureTime={activeTrip.departure_datetime || activeTrip.departure_time}
        routes={routes}
        selectedRouteIndex={selectedRouteIndex}
      />

      {/* Compact Bottom Command Panels: Risk Chart, Route Alternatives & Load Rules */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-4 lg:col-span-5">
          <h3 className="text-sm font-semibold text-[#f3f4f1]">
            Risk Miles Breakdown by Route
          </h3>
          <p className="mt-0.5 text-xs text-[#a7a7a7]">
            Mileage exposed per weather risk tier (computed by Django)
          </p>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid {...CHART_GRID_PROPS} />
                <XAxis
                  dataKey="name"
                  interval={0}
                  tick={CHART_AXIS_TICK}
                  axisLine={CHART_AXIS_LINE}
                  tickLine={CHART_AXIS_LINE}
                />
                <YAxis
                  domain={ZERO_SAFE_Y_DOMAIN}
                  tick={CHART_AXIS_TICK}
                  axisLine={CHART_AXIS_LINE}
                  tickLine={CHART_AXIS_LINE}
                />
                <Tooltip {...BAR_TOOLTIP_PROPS} />
                <Legend wrapperStyle={CHART_LEGEND_STYLE} />
                {RISK_BREAKDOWN_SERIES.map((series) => (
                  <Bar
                    key={series.dataKey}
                    dataKey={series.dataKey}
                    stackId="a"
                    fill={series.color}
                    isAnimationActive={false}
                    activeBar={ACTIVE_BAR_STYLE}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Route Alternatives Quick Matrix */}
        <div className="glass-panel rounded-2xl p-4 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#f3f4f1]">
              Route Alternatives
            </h3>
            <Link
              to="/comparison"
              className="text-xs font-semibold text-[#9caf88] hover:underline"
            >
              Side-by-side →
            </Link>
          </div>
          <div className="mt-3 space-y-2.5">
            {routes.map((r) => {
              const isUnsafe = r.is_unsafe_no_travel || (r.no_travel_miles ?? 0) > 0;
              return (
                <button
                  key={r.route_index}
                  type="button"
                  onClick={() =>
                    setSelectedRouteIndex(
                      selectedRouteIndex === r.route_index ? null : r.route_index
                    )
                  }
                  className={`w-full rounded-xl border p-3 text-left transition ${r.is_recommended
                    ? 'border-[#9caf88]/45 bg-[#9caf88]/10'
                    : isUnsafe
                      ? 'border-[#cc5500]/45 bg-[#cc5500]/10'
                      : 'border-[#a7a7a7]/15 bg-white/[0.03] hover:border-[#a7a7a7]/30'
                    }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[#f3f4f1]">
                      {r.name}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${isUnsafe
                        ? 'bg-[#cc5500]/25 text-[#ff944d]'
                        : r.is_recommended
                          ? 'bg-[#9caf88]/25 text-[#d7e5c9]'
                          : 'bg-white/10 text-[#a7a7a7]'
                        }`}
                    >
                      {isUnsafe ? 'UNSAFE' : r.is_recommended ? 'SAFEST' : `ALT ${r.route_index + 1}`}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[#a7a7a7]">
                    <span>
                      <MapPin className="mr-1 inline h-3 w-3" />
                      {formatNumber(r.total_distance_miles, 0)} mi •{' '}
                      {formatDuration(r.total_duration_minutes)}
                    </span>
                    <span>Avg: {r.average_risk_score ?? 0}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Load Weight Rules */}
        <div className="glass-panel rounded-2xl p-4 lg:col-span-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a7a7a7]">
              Active Load Profile
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${weightAdvisory.badgeClass}`}
            >
              {loadCategory}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-[#a7a7a7]/15 bg-white/[0.03] p-2.5">
              <div className="text-[11px] text-[#a7a7a7]">Cargo Weight</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-[#f3f4f1]">
                {loadWeightLbs.toLocaleString()} lbs
              </div>
            </div>
            <div className="rounded-xl border border-[#a7a7a7]/15 bg-white/[0.03] p-2.5">
              <div className="text-[11px] text-[#a7a7a7]">Est. Gross (GVW)</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-[#f3f4f1]">
                {estimatedGvwLbs.toLocaleString()} lbs
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#a7a7a7]">
            {weightAdvisory.ruleSummary}
          </p>
          {estimatedGvwLbs > 80000 && (
            <div className="mt-3 flex items-center gap-1.5 rounded-xl border border-[#cc5500]/45 bg-[#cc5500]/15 p-2.5 text-xs font-medium text-[#ffba8c]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#cc5500]" />
              Exceeds standard 80,000 lb federal interstate GVW limit.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
