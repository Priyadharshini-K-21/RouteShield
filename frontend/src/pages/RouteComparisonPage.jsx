import React from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  ShieldAlert,
  TrendingDown,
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
import { formatDateTimeShort, formatDuration, formatNumber } from '../utils/riskUtils';
import {
  ACTIVE_BAR_STYLE,
  BAR_TOOLTIP_PROPS,
  CHART_AXIS_LINE,
  CHART_AXIS_TICK,
  CHART_GRID_PROPS,
  CHART_LEGEND_STYLE,
  NON_ZERO_MIN_POINT_SIZE,
  ROUTE_COMPARISON_SERIES,
  ZERO_SAFE_Y_DOMAIN,
} from '../utils/chartTheme';

export default function RouteComparisonPage() {
  const {
    activeTrip,
    appState,
    backendError,
    refreshTrips,
    isEvaluating,
    evaluationError,
    selectedRouteIndex,
    setSelectedRouteIndex,
    forecastMode,
    setForecastMode,
    forecastHour,
    setForecastHour,
    showHeatmap,
    setShowHeatmap,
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
  const recDetails = activeTrip?.recommendation_details || {};
  const isNoSafeRoute =
    activeTrip?.recommendation_status === 'NO_SAFE_ROUTE' ||
    (routes.length > 0 &&
      routes.every(
        (r) =>
          r.is_unsafe_no_travel ||
          (r.no_travel_miles ?? r.risk_breakdown_miles?.no_travel ?? 0) > 0
      ));

  const avgScores = routes
    .map((r) => r.average_risk_score)
    .filter((v) => typeof v === 'number' && !Number.isNaN(v));
  const minAvgRiskScore = avgScores.length > 0 ? Math.min(...avgScores) : null;

  const comparisonChartData = routes.map((r) => ({
    name: `Route ${r.route_index + 1}`,
    'Severe Miles': Number(r.severe_risk_miles ?? r.risk_breakdown_miles?.severe ?? 0),
    'High Miles': Number(r.high_risk_miles ?? r.risk_breakdown_miles?.high ?? 0),
    'No-Travel Miles': Number(r.no_travel_miles ?? r.risk_breakdown_miles?.no_travel ?? 0),
    'Avg Risk': Number(r.average_risk_score ?? 0),
  }));

  const getHighestTier = (bd) => {
    if ((bd.no_travel || 0) > 0) return 'NO TRAVEL';
    if ((bd.severe || 0) > 0) return 'SEVERE';
    if ((bd.high || 0) > 0) return 'HIGH';
    if ((bd.moderate || 0) > 0) return 'MODERATE';
    return 'LOW';
  };

  return (
    <div className="space-y-6">
      {/* Safety / Recommendation Banner */}
      <div
        className={`glass-panel rounded-2xl p-5 ${isNoSafeRoute
          ? 'border-[#cc5500]/55 bg-[#cc5500]/12'
          : 'border-[#9caf88]/30'
          }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {isNoSafeRoute ? (
              <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#ff944d]" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#9caf88]" />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[#f3f4f1]">
                  {activeTrip?.origin_input} → {activeTrip?.destination_input}
                </h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${isNoSafeRoute
                    ? 'border-[#ff3b30]/50 bg-[#ff3b30]/20 text-[#ffb4ae]'
                    : 'border-[#9caf88]/45 bg-[#9caf88]/20 text-[#d7e5c9]'
                    }`}
                >
                  {isNoSafeRoute ? 'NO SAFE ROUTE' : 'RECOMMENDED SAFE'}
                </span>
              </div>
              <p
                className={`mt-1.5 text-xs ${isNoSafeRoute ? 'font-medium text-[#ffba8c]' : 'text-[#d6d9d7]'
                  }`}
              >
                {recDetails.explanation || activeTrip?.recommendation_summary}
              </p>
              {activeTrip?.route_availability_message && routes.length < 3 && (
                <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#d4a359]">
                  <Info className="h-3.5 w-3.5" />
                  {activeTrip.route_availability_message}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setSelectedRouteIndex(null)}
              className={`rounded-xl px-3 py-1.5 font-semibold transition ${selectedRouteIndex === null
                ? 'bg-[#9caf88] text-[#090b0a]'
                : 'border border-[#a7a7a7]/20 bg-white/[0.04] text-[#a7a7a7] hover:text-[#f3f4f1]'
                }`}
            >
              Compare All ({routes.length})
            </button>
            {routes.map((r) => (
              <button
                key={r.route_index}
                type="button"
                onClick={() => setSelectedRouteIndex(r.route_index)}
                className={`rounded-xl px-3 py-1.5 font-semibold transition ${selectedRouteIndex === r.route_index
                  ? 'bg-[#9caf88] text-[#090b0a]'
                  : 'border border-[#a7a7a7]/20 bg-white/[0.04] text-[#a7a7a7] hover:text-[#f3f4f1]'
                  }`}
              >
                Route {r.route_index + 1}
                {r.is_recommended ? ' ★' : ''}
              </button>
            ))}
          </div>
        </div>

        {/* Transparent Head-to-Head Lexicographic Comparison */}
        {Array.isArray(recDetails.comparisons) && recDetails.comparisons.length > 0 && (
          <div className="mt-4 border-t border-[#a7a7a7]/15 pt-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#a7a7a7]">
              Priority Order: 1. Fewest Severe Miles → 2. Fewest High Miles → 3. Lowest Avg Risk → 4. Shortest Time
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {recDetails.comparisons.map((comp) => (
                <div
                  key={comp.route_index}
                  className="rounded-xl border border-[#a7a7a7]/15 bg-black/30 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#f3f4f1]">{comp.name}</span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${comp.is_unsafe_no_travel
                        ? 'bg-[#cc5500]/25 text-[#ff944d]'
                        : 'bg-[#9caf88]/20 text-[#d7e5c9]'
                        }`}
                    >
                      {comp.is_unsafe_no_travel
                        ? comp.deciding_criterion
                        : `Decided by: ${comp.deciding_criterion}`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#a7a7a7]">{comp.comparison_summary}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3 Route Side-by-Side Comparison Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {routes.map((route) => {
          const bd = route.risk_breakdown_miles || {
            low: 0,
            moderate: 0,
            high: 0,
            severe: 0,
            no_travel: 0,
          };
          const severeMiles = route.severe_risk_miles ?? bd.severe ?? 0;
          const highMiles = route.high_risk_miles ?? bd.high ?? 0;
          const noTravelMiles = route.no_travel_miles ?? bd.no_travel ?? 0;
          const isUnsafe = route.is_unsafe_no_travel || noTravelMiles > 0;
          const total = Math.max(route.total_distance_miles, 1);
          const isFocused = selectedRouteIndex === route.route_index;
          const overallTier = getHighestTier(bd);
          const hasLowestAvgRisk =
            minAvgRiskScore !== null &&
            typeof route.average_risk_score === 'number' &&
            route.average_risk_score === minAvgRiskScore;

          return (
            <div
              key={route.route_index}
              onClick={() =>
                setSelectedRouteIndex(isFocused ? null : route.route_index)
              }
              className={`glass-panel cursor-pointer rounded-2xl p-5 transition-all duration-200 ${isUnsafe
                ? 'border-[#cc5500]/55 bg-[#cc5500]/[0.08] shadow-[0_0_26px_-12px_rgba(204,85,0,0.65)]'
                : route.is_recommended
                  ? 'border-[#9caf88]/65 bg-[#9caf88]/[0.08] shadow-[0_0_32px_-10px_rgba(156,175,136,0.55)]'
                  : isFocused
                    ? 'border-[#a7a7a7]/60 bg-white/[0.06]'
                    : 'hover:border-[#a7a7a7]/35 hover:bg-white/[0.04]'
                }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-[#a7a7a7]">
                    Option {route.route_index + 1}
                  </span>
                  <h3 className="mt-0.5 text-sm font-bold text-[#f3f4f1]">
                    {route.name}
                  </h3>
                </div>
                {isUnsafe ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#ff3b30]/45 bg-[#ff3b30]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#ffb4ae]">
                    <AlertOctagon className="h-3.5 w-3.5" />
                    UNSAFE — NO TRAVEL
                  </span>
                ) : route.is_recommended ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#9caf88]/55 bg-[#9caf88] px-2.5 py-0.5 text-[11px] font-bold text-[#090b0a] shadow-[0_0_14px_rgba(156,175,136,0.55)]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Recommended
                  </span>
                ) : (
                  <RiskBadge tier={overallTier} />
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-[#a7a7a7]/15 bg-black/30 p-2.5">
                  <div className="flex items-center gap-1 text-[#a7a7a7]">
                    <MapPin className="h-3.5 w-3.5 text-[#9caf88]" /> Distance
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-[#f3f4f1]">
                    {formatNumber(route.total_distance_miles, 1)} mi
                  </div>
                </div>

                <div className="rounded-xl border border-[#a7a7a7]/15 bg-black/30 p-2.5">
                  <div className="flex items-center gap-1 text-[#a7a7a7]">
                    <Clock className="h-3.5 w-3.5 text-[#a7a7a7]" /> Travel Duration
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-[#f3f4f1]">
                    {formatDuration(route.total_duration_minutes)}
                  </div>
                </div>

                <div className="rounded-xl border border-[#a7a7a7]/15 bg-black/30 p-2.5">
                  <div className="text-[#a7a7a7]">Est. Arrival (ETA)</div>
                  <div className="mt-1 text-xs font-bold text-[#f3f4f1]">
                    {formatDateTimeShort(route.estimated_arrival_time)}
                  </div>
                </div>

                <div className="rounded-xl border border-[#a7a7a7]/15 bg-black/30 p-2.5">
                  <div className="flex items-center gap-1 text-[#a7a7a7]">
                    <TrendingDown className="h-3.5 w-3.5 text-[#9caf88]" /> Overall Avg Risk
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-sm font-bold text-[#f3f4f1]">
                    <span>{route.average_risk_score ?? 0}</span>
                    <RiskBadge tier={overallTier} />
                    {hasLowestAvgRisk && (
                      <span className="rounded-full border border-[#9caf88]/40 bg-[#9caf88]/15 px-2 py-0.5 font-sans text-[10px] font-semibold text-[#d7e5c9]">
                        Lowest Average Risk Score
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Priority Metrics: Severe, High, No-Travel Miles */}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl border border-[#e04f33]/30 bg-[#e04f33]/10 p-2">
                  <div className="text-[10px] font-semibold uppercase text-[#ff8b73]">
                    Severe mi
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#f3f4f1]">
                    {severeMiles}
                  </div>
                </div>
                <div className="rounded-xl border border-[#cc5500]/35 bg-[#cc5500]/10 p-2">
                  <div className="text-[10px] font-semibold uppercase text-[#ff944d]">
                    High mi
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#f3f4f1]">
                    {highMiles}
                  </div>
                </div>
                <div
                  className={`rounded-xl border p-2 ${noTravelMiles > 0
                    ? 'border-[#ff3b30]/55 bg-[#ff3b30]/20'
                    : 'border-[#a7a7a7]/15 bg-black/30'
                    }`}
                >
                  <div
                    className={`text-[10px] font-semibold uppercase ${noTravelMiles > 0 ? 'text-[#ffb4ae]' : 'text-[#a7a7a7]'
                      }`}
                  >
                    No-Travel
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#f3f4f1]">
                    {noTravelMiles}
                  </div>
                </div>
              </div>

              {/* Stacked Risk Segment Bar */}
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#a7a7a7]">
                  <span>Corridor Risk Distribution</span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="h-3 w-3 text-[#cc5500]" />
                    {route.exposed_risk_miles} mi exposed
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-black/50">
                  <div
                    style={{ width: `${((bd.low || 0) / total) * 100}%` }}
                    className="bg-[#9caf88]"
                    title={`LOW: ${bd.low} mi`}
                  />
                  <div
                    style={{ width: `${((bd.moderate || 0) / total) * 100}%` }}
                    className="bg-[#d4a359]"
                    title={`MODERATE: ${bd.moderate} mi`}
                  />
                  <div
                    style={{ width: `${(highMiles / total) * 100}%` }}
                    className="bg-[#cc5500]"
                    title={`HIGH: ${highMiles} mi`}
                  />
                  <div
                    style={{ width: `${(severeMiles / total) * 100}%` }}
                    className="bg-[#e04f33]"
                    title={`SEVERE: ${severeMiles} mi`}
                  />
                  <div
                    style={{ width: `${(noTravelMiles / total) * 100}%` }}
                    className="bg-[#ff3b30]"
                    title={`NO TRAVEL: ${noTravelMiles} mi`}
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-[#a7a7a7]">
                  <span>Low: {bd.low || 0}m</span>
                  <span>Mod: {bd.moderate || 0}m</span>
                  <span>High: {highMiles}m</span>
                  <span>Sev: {severeMiles}m</span>
                  {noTravelMiles > 0 && (
                    <span className="font-bold text-[#ffb4ae]">
                      NoTravel: {noTravelMiles}m
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Forecast Slider */}
      <ForecastSlider
        forecastMode={forecastMode}
        setForecastMode={setForecastMode}
        forecastHour={forecastHour}
        setForecastHour={setForecastHour}
        showHeatmap={showHeatmap}
        setShowHeatmap={setShowHeatmap}
        departureTime={activeTrip?.departure_time}
        routes={routes}
        selectedRouteIndex={selectedRouteIndex}
      />

      {/* Map & Metrics Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <RouteMap
            trip={activeTrip}
            selectedRouteIndex={selectedRouteIndex}
            forecastMode={forecastMode}
            forecastHour={forecastHour}
            showHeatmap={showHeatmap}
            isLoading={isEvaluating}
            errorMessage={evaluationError}
            heightClass="h-[440px]"
          />
        </div>
        <div className="glass-panel rounded-2xl p-4 lg:col-span-4">
          <h3 className="text-sm font-semibold text-[#f3f4f1]">
            Lexicographic Safety Comparison
          </h3>
          <p className="mt-0.5 text-xs text-[#a7a7a7]">
            Severe miles, High-risk miles, No-Travel miles, and average risk score
          </p>
          <div className="mt-4 h-80 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={comparisonChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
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
                {ROUTE_COMPARISON_SERIES.map((series) => (
                  <Bar
                    key={series.dataKey}
                    dataKey={series.dataKey}
                    fill={series.color}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                    minPointSize={NON_ZERO_MIN_POINT_SIZE}
                    activeBar={ACTIVE_BAR_STYLE}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
