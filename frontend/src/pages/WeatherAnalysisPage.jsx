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
import {
  CHART_AXIS_LINE,
  CHART_AXIS_TICK,
  CHART_GRID_PROPS,
  CHART_LEGEND_STYLE,
  LINE_TOOLTIP_PROPS,
  ZERO_SAFE_Y_DOMAIN,
} from '../utils/chartTheme';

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
      <div className="glass-panel flex flex-col justify-between gap-4 rounded-2xl p-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-sm font-bold text-[#f3f4f1]">
            Corridor Weather &amp; Load-Weight Impact Analysis
          </h2>
          <p className="mt-0.5 text-xs text-[#a7a7a7]">
            Active Load Profile:{' '}
            <span className="font-semibold text-[#9caf88]">
              {loadCategory} ({loadWeight.toLocaleString()} lbs)
            </span>{' '}
            — {weightAdvisory.ruleSummary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#a7a7a7]">Inspect Corridor:</span>
          {routes.map((r) => (
            <button
              key={r.route_index}
              type="button"
              onClick={() => setInspectRouteIdx(r.route_index)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${selectedRoute?.route_index === r.route_index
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
            heightClass="h-[370px]"
          />
        </div>

        <div className="glass-panel rounded-2xl p-4 lg:col-span-6">
          <h3 className="text-sm font-semibold text-[#f3f4f1]">
            48-Hour Corridor Weather Risk &amp; Wind Trend
          </h3>
          <p className="mt-0.5 text-xs text-[#a7a7a7]">
            Peak risk score and wind profile across {checkpoints.length} checkpoints ({selectedRoute?.name})
          </p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={timelineData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid {...CHART_GRID_PROPS} />
                <XAxis
                  dataKey="hour"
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
                <Tooltip {...LINE_TOOLTIP_PROPS} />
                <Legend wrapperStyle={CHART_LEGEND_STYLE} />
                <Area
                  type="monotone"
                  dataKey="Peak Risk Score"
                  stroke="#e04f33"
                  fill="#e04f33"
                  fillOpacity={0.22}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="Peak Gust (mph)"
                  stroke="#cc5500"
                  fill="#cc5500"
                  fillOpacity={0.2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="Avg Wind (mph)"
                  stroke="#9caf88"
                  fill="#9caf88"
                  fillOpacity={0.22}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Checkpoint Weather Table */}
      <div className="glass-panel overflow-hidden rounded-2xl">
        <div className="border-b border-[#a7a7a7]/15 px-4 py-3.5">
          <h3 className="text-sm font-semibold text-[#f3f4f1]">
            Checkpoint Telemetry ({checkpoints.length} checkpoints @{' '}
            {activeTrip?.checkpoint_interval_miles}-mile intervals)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#a7a7a7]/12 text-left text-xs">
            <thead className="bg-black/35 font-semibold text-[#a7a7a7]">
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
            <tbody className="divide-y divide-[#a7a7a7]/10">
              {checkpoints.map((cp) => {
                const snap =
                  forecastMode === 'snapshot'
                    ? cp.hourly_forecast_48h?.[forecastHour] || cp.hourly_forecast_48h?.[0]
                    : null;
                const weather = snap ? snap.weather : cp.eta_weather;
                const tier = snap ? snap.tier : cp.final_risk_tier;
                const timeStr = snap ? snap.timestamp : cp.estimated_arrival_time;

                return (
                  <tr key={cp.sequence_index} className="transition hover:bg-white/[0.03]">
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-[#f3f4f1]">
                      {cp.mile_marker} mi
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[#a7a7a7]">
                      {formatDateTimeShort(timeStr)}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#e5e7e4]">
                      {weather?.condition}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[#d6d9d7]">
                      <span className="inline-flex items-center gap-1">
                        <Thermometer className="h-3.5 w-3.5 text-[#a7a7a7]" />
                        {weather?.temp_f != null ? `${weather.temp_f}°F` : 'N/A'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[#d6d9d7]">
                      <span className="inline-flex items-center gap-1">
                        <Wind className="h-3.5 w-3.5 text-[#9caf88]" />
                        {weather?.wind_mph != null ? weather.wind_mph : 'N/A'} /{' '}
                        {weather?.gusts_mph != null ? `${weather.gusts_mph} mph` : 'N/A'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[#d6d9d7]">
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-flex items-center gap-0.5">
                          <CloudRain className="h-3.5 w-3.5 text-[#a7a7a7]" />
                          {weather?.rain_in_per_hr ?? weather?.precip_in ?? 'N/A'}&quot;/hr
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[#a7a7a7]">
                          <Eye className="h-3.5 w-3.5" />
                          {weather?.visibility_mi != null ? `${weather.visibility_mi} mi` : 'N/A'}
                        </span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {forecastMode === 'eta' && cp.base_risk_tier !== tier && (
                          <>
                            <RiskBadge tier={cp.base_risk_tier} />
                            <span className="text-[#a7a7a7]">→</span>
                          </>
                        )}
                        <RiskBadge tier={tier} />
                      </div>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-[#a7a7a7]">
                      {cp.applied_weight_rules?.length > 0 ? (
                        <span className="font-medium text-[#ff944d]">
                          {cp.applied_weight_rules.join('; ')}
                        </span>
                      ) : (
                        <span className="text-[#a7a7a7]/70">Standard baseline</span>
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
