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
    (routes.length > 0 && routes.every((r) => r.is_unsafe_no_travel || (r.no_travel_miles ?? r.risk_breakdown_miles?.no_travel ?? 0) > 0));

  const avgScores = routes
    .map((r) => r.average_risk_score)
    .filter((v) => typeof v === 'number' && !Number.isNaN(v));
  const minAvgRiskScore = avgScores.length > 0 ? Math.min(...avgScores) : null;

  const comparisonChartData = routes.map((r) => ({
    name: `Route ${r.route_index + 1}`,
    'Severe Miles': r.severe_risk_miles ?? r.risk_breakdown_miles?.severe ?? 0,
    'High Miles': r.high_risk_miles ?? r.risk_breakdown_miles?.high ?? 0,
    'No-Travel Miles': r.no_travel_miles ?? r.risk_breakdown_miles?.no_travel ?? 0,
    'Avg Risk': r.average_risk_score ?? 0,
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
        className={`rounded-xl border p-4 shadow-sm ${
          isNoSafeRoute
            ? 'border-red-300 bg-red-50'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {isNoSafeRoute ? (
              <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {activeTrip?.origin_input} → {activeTrip?.destination_input}
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    isNoSafeRoute
                      ? 'bg-red-600 text-white'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {isNoSafeRoute ? 'NO SAFE ROUTE' : 'RECOMMENDED SAFE'}
                </span>
              </div>
              <p
                className={`mt-1 text-xs ${
                  isNoSafeRoute ? 'font-medium text-red-900' : 'text-slate-600'
                }`}
              >
                {recDetails.explanation || activeTrip?.recommendation_summary}
              </p>
              {activeTrip?.route_availability_message && routes.length < 3 && (
                <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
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
              className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                selectedRouteIndex === null
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Compare All ({routes.length})
            </button>
            {routes.map((r) => (
              <button
                key={r.route_index}
                type="button"
                onClick={() => setSelectedRouteIndex(r.route_index)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                  selectedRouteIndex === r.route_index
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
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
          <div className="mt-4 border-t border-slate-200/80 pt-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Priority Order: 1. Fewest Severe Miles → 2. Fewest High Miles → 3. Lowest Avg Risk → 4. Shortest Time
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
              {recDetails.comparisons.map((comp) => (
                <div
                  key={comp.route_index}
                  className="rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">{comp.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        comp.is_unsafe_no_travel
                          ? 'bg-red-100 text-red-800'
                          : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {comp.is_unsafe_no_travel
                        ? comp.deciding_criterion
                        : `Decided by: ${comp.deciding_criterion}`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{comp.comparison_summary}</p>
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
              className={`cursor-pointer rounded-xl border bg-white p-5 shadow-sm transition ${
                isUnsafe
                  ? 'border-red-300 bg-red-50/20 ring-1 ring-red-200'
                  : route.is_recommended
                  ? 'border-emerald-400 ring-2 ring-emerald-400/50'
                  : isFocused
                  ? 'border-sky-400 ring-1 ring-sky-400/50'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Option {route.route_index + 1}
                  </span>
                  <h3 className="mt-0.5 text-sm font-bold text-slate-900">
                    {route.name}
                  </h3>
                </div>
                {isUnsafe ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                    <AlertOctagon className="h-3.5 w-3.5" />
                    UNSAFE — NO TRAVEL
                  </span>
                ) : route.is_recommended ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Recommended
                  </span>
                ) : (
                  <RiskBadge tier={overallTier} />
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="flex items-center gap-1 text-slate-500">
                    <MapPin className="h-3.5 w-3.5" /> Distance
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-900">
                    {formatNumber(route.total_distance_miles, 1)} mi
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="flex items-center gap-1 text-slate-500">
                    <Clock className="h-3.5 w-3.5" /> Travel Duration
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-900">
                    {formatDuration(route.total_duration_minutes)}
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="text-slate-500">Est. Arrival (ETA)</div>
                  <div className="mt-1 text-xs font-bold text-slate-900">
                    {formatDateTimeShort(route.estimated_arrival_time)}
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="flex items-center gap-1 text-slate-500">
                    <TrendingDown className="h-3.5 w-3.5" /> Overall Avg Risk
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-sm font-bold text-slate-900">
                    <span>{route.average_risk_score ?? 0}</span>
                    <RiskBadge tier={overallTier} />
                    {hasLowestAvgRisk && (
                      <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 font-sans text-[10px] font-semibold text-sky-800">
                        Lowest Average Risk Score
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Priority Metrics: Severe, High, No-Travel Miles */}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg border border-red-100 bg-red-50/50 p-2">
                  <div className="text-[10px] font-semibold uppercase text-red-700">Severe mi</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-red-900">
                    {severeMiles}
                  </div>
                </div>
                <div className="rounded-lg border border-orange-100 bg-orange-50/50 p-2">
                  <div className="text-[10px] font-semibold uppercase text-orange-700">High mi</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-orange-900">
                    {highMiles}
                  </div>
                </div>
                <div
                  className={`rounded-lg border p-2 ${
                    noTravelMiles > 0
                      ? 'border-rose-300 bg-rose-100'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase text-rose-900">No-Travel</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-rose-950">
                    {noTravelMiles}
                  </div>
                </div>
              </div>

              {/* Stacked Risk Segment Bar */}
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Corridor Risk Distribution</span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="h-3 w-3" />
                    {route.exposed_risk_miles} mi exposed
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${((bd.low || 0) / total) * 100}%` }}
                    className="bg-emerald-500"
                    title={`LOW: ${bd.low} mi`}
                  />
                  <div
                    style={{ width: `${((bd.moderate || 0) / total) * 100}%` }}
                    className="bg-amber-500"
                    title={`MODERATE: ${bd.moderate} mi`}
                  />
                  <div
                    style={{ width: `${(highMiles / total) * 100}%` }}
                    className="bg-orange-500"
                    title={`HIGH: ${highMiles} mi`}
                  />
                  <div
                    style={{ width: `${(severeMiles / total) * 100}%` }}
                    className="bg-red-500"
                    title={`SEVERE: ${severeMiles} mi`}
                  />
                  <div
                    style={{ width: `${(noTravelMiles / total) * 100}%` }}
                    className="bg-rose-900"
                    title={`NO TRAVEL: ${noTravelMiles} mi`}
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-slate-600">
                  <span>Low: {bd.low || 0}m</span>
                  <span>Mod: {bd.moderate || 0}m</span>
                  <span>High: {highMiles}m</span>
                  <span>Sev: {severeMiles}m</span>
                  {noTravelMiles > 0 && (
                    <span className="font-bold text-rose-800">NoTravel: {noTravelMiles}m</span>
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
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Lexicographic Safety Comparison
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Severe miles, High-risk miles, No-Travel miles, and average risk score
          </p>
          <div className="mt-4 h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="No-Travel Miles" fill="#881337" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Severe Miles" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="High Miles" fill="#f97316" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Avg Risk" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
