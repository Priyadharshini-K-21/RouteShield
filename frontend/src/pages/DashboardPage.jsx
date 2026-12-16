import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CloudRain,
  MapPin,
  Route,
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

  return (
    <div className="space-y-6">
      {/* Top 5 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {/* 1. Total Routes Generated */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Routes Generated</span>
            <Route className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {routes.length}
            </span>
            <span className="text-xs text-slate-500">alternative corridors</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Checkpoints every{' '}
            <span className="font-mono font-semibold text-slate-700">
              {activeTrip.checkpoint_interval ?? activeTrip.checkpoint_interval_miles} mi
            </span>
          </div>
        </div>

        {/* 2. Recommended Route */}
        <div
          className={`rounded-xl border p-4 shadow-sm ${
            isNoSafeRoute
              ? 'border-red-300 bg-red-50/60'
              : 'border-emerald-200 bg-emerald-50/40'
          }`}
        >
          <div
            className={`flex items-center justify-between text-xs font-medium ${
              isNoSafeRoute ? 'text-red-800' : 'text-emerald-800'
            }`}
          >
            <span>Recommended Route</span>
            <ShieldCheck
              className={`h-4 w-4 ${isNoSafeRoute ? 'text-red-600' : 'text-emerald-600'}`}
            />
          </div>
          <div className="mt-2 truncate text-base font-bold text-slate-900">
            {isNoSafeRoute
              ? 'No Safe Route (NO TRAVEL)'
              : recommendedRoute
              ? recommendedRoute.name
              : '—'}
          </div>
          <div
            className={`mt-2 flex items-center gap-2 text-xs ${
              isNoSafeRoute ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            <span>Avg Risk Score:</span>
            <span className="font-mono font-semibold">
              {primaryDisplayRoute?.average_risk_score ?? 0}
            </span>
          </div>
        </div>

        {/* 3. Total Trip Distance */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Trip Distance</span>
            <MapPin className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900">
              {formatNumber(primaryDisplayRoute?.total_distance_miles, 1)}
            </span>
            <span className="text-xs font-medium text-slate-500">mi</span>
          </div>
          <div className="mt-2 truncate text-xs text-slate-500">
            {activeTrip.origin_input} → {activeTrip.destination_input}
          </div>
        </div>

        {/* 4. Estimated Travel Time */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Estimated Travel Time</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatDuration(primaryDisplayRoute?.total_duration_minutes)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            ETA: {formatDateTimeShort(primaryDisplayRoute?.estimated_arrival_time)}
          </div>
        </div>

        {/* 5. Weather Risk Summary */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Weather Risk Summary</span>
            <CloudRain className="h-4 w-4 text-orange-600" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <RiskBadge tier={highestTier} size="md" />
            <span className="font-mono text-sm font-semibold text-slate-800">
              {primaryDisplayRoute?.exposed_risk_miles ?? 0} mi exposed
            </span>
          </div>
          <div className="mt-2 truncate text-xs text-slate-500">
            Load: {loadCategory} ({loadWeightLbs.toLocaleString()} lbs)
          </div>
        </div>
      </div>

      {/* Recommendation Banner */}
      {activeTrip.recommendation_summary && (
        <div
          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 shadow-sm sm:flex-row sm:items-center ${
            isNoSafeRoute
              ? 'border-red-300 bg-red-50'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                isNoSafeRoute
                  ? 'bg-red-100 text-red-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div
                className={`text-xs font-semibold uppercase tracking-wide ${
                  isNoSafeRoute ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {isNoSafeRoute
                  ? 'Safety Advisory — Do Not Dispatch'
                  : 'Lexicographic Route Recommendation'}
              </div>
              <p className="mt-0.5 text-sm font-medium text-slate-800">
                {activeTrip.recommendation_summary}
              </p>
            </div>
          </div>
          <Link
            to="/comparison"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Compare All {routes.length} Routes <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Forecast Slider */}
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

      {/* Interactive Map + Risk Breakdown Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Corridor Map, Checkpoints &amp; Weather Heatmap
            </h2>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setSelectedRouteIndex(null)}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  selectedRouteIndex === null
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                All Routes
              </button>
              {routes.map((r) => (
                <button
                  key={r.route_index}
                  type="button"
                  onClick={() => setSelectedRouteIndex(r.route_index)}
                  className={`rounded-md px-2.5 py-1 font-medium ${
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

          <RouteMap
            trip={activeTrip}
            selectedRouteIndex={selectedRouteIndex}
            forecastMode={forecastMode}
            forecastHour={forecastHour}
            showHeatmap={showHeatmap}
            isLoading={isEvaluating}
            errorMessage={evaluationError}
            heightClass="h-[430px]"
          />
        </div>

        {/* Right Side Panel: Risk Breakdown Chart & Weight Profile */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          <div className="flex-1 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">
              Risk Miles Breakdown by Route
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Mileage exposed per weather risk tier (computed by Django)
            </p>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Low" stackId="a" fill="#10b981" />
                  <Bar dataKey="Moderate" stackId="a" fill="#f59e0b" />
                  <Bar dataKey="High" stackId="a" fill="#f97316" />
                  <Bar dataKey="Severe" stackId="a" fill="#ef4444" />
                  <Bar dataKey="No Travel" stackId="a" fill="#881337" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Load Profile
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${weightAdvisory.badgeClass}`}
              >
                {loadCategory}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <div className="text-slate-500">Cargo Weight</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                  {loadWeightLbs.toLocaleString()} lbs
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <div className="text-slate-500">Est. Gross (GVW)</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                  {estimatedGvwLbs.toLocaleString()} lbs
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
              {weightAdvisory.ruleSummary}
            </p>
            {estimatedGvwLbs > 80000 && (
              <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-red-50 p-2 text-xs font-medium text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Exceeds standard 80,000 lb federal interstate GVW limit.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
