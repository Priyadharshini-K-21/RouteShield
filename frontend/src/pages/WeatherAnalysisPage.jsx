import React, { useMemo, useState } from 'react';
import { CloudRain, Eye, Thermometer, Wind } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTrip } from '../context/TripContext';
import ForecastSlider from '../components/ForecastSlider';
import RouteMap from '../components/RouteMap';
import RiskBadge from '../components/RiskBadge';
import TripStateNotice from '../components/TripStateNotice';
import { describeLoadWeightAdvisory, formatDateTimeShort } from '../utils/riskUtils';

export default function WeatherAnalysisPage() {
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
  } = useTrip();

  const routes = activeTrip?.routes || [];
  const defaultIdx = activeTrip?.recommended_route_index ?? 0;
  const [inspectRouteIdx, setInspectRouteIdx] = useState(defaultIdx);

  const selectedRoute =
    routes.find((r) => r.route_index === inspectRouteIdx) || routes[0];
  const checkpoints = selectedRoute?.checkpoints || [];
  const loadWeight = activeTrip?.load_weight ?? activeTrip?.load_weight_lbs ?? 0;
  const weightAdvisory = describeLoadWeightAdvisory(loadWeight);
  const loadCategory = activeTrip?.load_weight_category || weightAdvisory.category;

  // Build 48h timeline chart aggregating peak risk and average wind across this route's checkpoints
  const timelineData = useMemo(() => {
    if (checkpoints.length === 0) return [];
    const series = [];
    for (let h = 0; h <= 48; h += 3) {
      let maxRisk = 0;
      let totalWind = 0;
      let maxGust = 0;

      checkpoints.forEach((cp) => {
        const pt = cp.hourly_forecast_48h?.[h];
        if (pt) {
          maxRisk = Math.max(maxRisk, pt.risk_score || 0);
          totalWind += pt.weather?.wind_mph ?? 0;
          maxGust = Math.max(maxGust, pt.weather?.gusts_mph ?? 0);
        }
      });

      series.push({
        hour: `+${h}h`,
        'Peak Risk Score': maxRisk,
        'Avg Wind (mph)': Math.round(totalWind / checkpoints.length),
        'Peak Gust (mph)': maxGust,
      });
    }
    return series;
  }, [checkpoints]);

  if (!activeTrip) {
    return (
      <TripStateNotice
        appState={appState}
        backendError={backendError}
        onRetry={refreshTrips}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Route Selector + Load Rules Summary */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Corridor Weather &amp; Load-Weight Impact Analysis
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Active Load Profile:{' '}
            <span className="font-semibold text-slate-800">
              {loadCategory} ({loadWeight.toLocaleString()} lbs)
            </span>{' '}
            — {weightAdvisory.ruleSummary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Inspect Corridor:</span>
          {routes.map((r) => (
            <button
              key={r.route_index}
              type="button"
              onClick={() => setInspectRouteIdx(r.route_index)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selectedRoute?.route_index === r.route_index
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Route {r.route_index + 1}
              {r.is_recommended ? ' ★' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* 0-48h Slider */}
      <ForecastSlider
        forecastMode={forecastMode}
        setForecastMode={setForecastMode}
        forecastHour={forecastHour}
        setForecastHour={setForecastHour}
        showHeatmap={showHeatmap}
        setShowHeatmap={setShowHeatmap}
        departureTime={activeTrip?.departure_time}
        routes={routes}
        selectedRouteIndex={selectedRoute?.route_index ?? null}
      />

      {/* Map + 48h Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <RouteMap
            trip={activeTrip}
            selectedRouteIndex={selectedRoute?.route_index ?? null}
            forecastMode={forecastMode}
            forecastHour={forecastHour}
            showHeatmap={showHeatmap}
            isLoading={isEvaluating}
            errorMessage={evaluationError}
            heightClass="h-[360px]"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-6">
          <h3 className="text-sm font-semibold text-slate-900">
            48-Hour Corridor Weather Risk &amp; Wind Trend
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Peak risk score and wind profile across {checkpoints.length} checkpoints ({selectedRoute?.name})
          </p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="Peak Risk Score"
                  stroke="#ef4444"
                  fill="#fecaca"
                  fillOpacity={0.5}
                />
                <Area
                  type="monotone"
                  dataKey="Peak Gust (mph)"
                  stroke="#f59e0b"
                  fill="#fde68a"
                  fillOpacity={0.35}
                />
                <Area
                  type="monotone"
                  dataKey="Avg Wind (mph)"
                  stroke="#0ea5e9"
                  fill="#bae6fd"
                  fillOpacity={0.35}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Checkpoint Weather Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Checkpoint Telemetry ({checkpoints.length} checkpoints @{' '}
            {activeTrip?.checkpoint_interval_miles}-mile intervals)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Mile</th>
                <th className="px-4 py-3">
                  {forecastMode === 'snapshot' ? 'Forecast Time' : 'Est. Arrival'}
                </th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Temp</th>
                <th className="px-4 py-3">Wind / Gusts</th>
                <th className="px-4 py-3">Precip / Vis</th>
                <th className="px-4 py-3">Base → Final Risk</th>
                <th className="px-4 py-3">Weight Rule Applied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {checkpoints.map((cp) => {
                const snap =
                  forecastMode === 'snapshot'
                    ? cp.hourly_forecast_48h?.[forecastHour] || cp.hourly_forecast_48h?.[0]
                    : null;
                const weather = snap ? snap.weather : cp.eta_weather;
                const tier = snap ? snap.tier : cp.final_risk_tier;
                const timeStr = snap ? snap.timestamp : cp.estimated_arrival_time;

                return (
                  <tr key={cp.sequence_index} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-slate-900">
                      {cp.mile_marker} mi
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDateTimeShort(timeStr)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {weather?.condition}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">
                      <span className="inline-flex items-center gap-1">
                        <Thermometer className="h-3.5 w-3.5 text-slate-400" />
                        {weather?.temp_f != null ? `${weather.temp_f}°F` : 'N/A'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">
                      <span className="inline-flex items-center gap-1">
                        <Wind className="h-3.5 w-3.5 text-slate-400" />
                        {weather?.wind_mph != null ? weather.wind_mph : 'N/A'} /{' '}
                        {weather?.gusts_mph != null ? `${weather.gusts_mph} mph` : 'N/A'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-flex items-center gap-0.5">
                          <CloudRain className="h-3.5 w-3.5 text-slate-400" />
                          {weather?.rain_in_per_hr ?? weather?.precip_in ?? 'N/A'}&quot;/hr
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-slate-500">
                          <Eye className="h-3.5 w-3.5 text-slate-400" />
                          {weather?.visibility_mi != null ? `${weather.visibility_mi} mi` : 'N/A'}
                        </span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {forecastMode === 'eta' && cp.base_risk_tier !== tier && (
                          <>
                            <RiskBadge tier={cp.base_risk_tier} />
                            <span className="text-slate-400">→</span>
                          </>
                        )}
                        <RiskBadge tier={tier} />
                      </div>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-slate-600">
                      {cp.applied_weight_rules?.length > 0 ? (
                        <span className="font-medium text-amber-800">
                          {cp.applied_weight_rules.join('; ')}
                        </span>
                      ) : (
                        <span className="text-slate-400">Standard baseline</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
