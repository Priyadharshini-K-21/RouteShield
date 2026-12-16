import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, Flame, Pause, Play } from 'lucide-react';
import { formatDateTimeShort, getRiskTierConfig } from '../utils/riskUtils';

export default function ForecastSlider({
  forecastMode,
  setForecastMode,
  forecastHour,
  setForecastHour,
  showHeatmap,
  setShowHeatmap,
  departureTime,
  routes = [],
  selectedRouteIndex = null,
}) {
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!isPlaying || forecastMode !== 'snapshot') return undefined;
    const timer = setInterval(() => {
      setForecastHour((prev) => (prev >= 48 ? 0 : prev + 3));
    }, 900);
    return () => clearInterval(timer);
  }, [isPlaying, forecastMode, setForecastHour]);

  const baseDate = departureTime ? new Date(departureTime) : new Date();
  const previewIso = new Date(
    baseDate.getTime() + forecastHour * 3600 * 1000
  ).toISOString();

  const quickSteps = [0, 6, 12, 24, 36, 48];

  const sliderStats = useMemo(() => {
    const visible =
      selectedRouteIndex === null
        ? routes
        : routes.filter((r) => r.route_index === selectedRouteIndex);

    const counts = {
      LOW: 0,
      MODERATE: 0,
      HIGH: 0,
      SEVERE: 0,
      'NO TRAVEL': 0,
      UNAVAILABLE: 0,
    };
    let totalCheckpoints = 0;

    visible.forEach((r) => {
      (r.checkpoints || []).forEach((cp) => {
        totalCheckpoints += 1;
        const snap =
          forecastMode === 'snapshot' ? cp.hourly_forecast_48h?.[forecastHour] : null;
        const avail = snap
          ? snap.forecast_available !== false && snap.tier !== 'UNAVAILABLE'
          : cp.eta_weather?.forecast_available !== false &&
            cp.final_risk_tier !== 'UNAVAILABLE';
        if (!avail) {
          counts.UNAVAILABLE += 1;
          return;
        }
        const rawTier = String(
          snap ? snap.tier : cp.final_risk_tier || 'LOW'
        ).toUpperCase();
        if (counts[rawTier] !== undefined) {
          counts[rawTier] += 1;
        } else {
          counts.LOW += 1;
        }
      });
    });

    return { counts, totalCheckpoints };
  }, [routes, selectedRouteIndex, forecastMode, forecastHour]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sky-400">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                0–48 Hour Corridor Forecast Slider
              </h3>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                {forecastMode === 'eta' ? 'ETA-LOCKED' : `+${forecastHour}h OFFSET`}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {forecastMode === 'eta'
                ? 'Showing weather risk at each checkpoint’s estimated truck arrival time (ETA).'
                : `Corridor forecast at +${forecastHour}h (${formatDateTimeShort(previewIso)})`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setForecastMode('eta');
              }}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                forecastMode === 'eta'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ETA-Locked
            </button>
            <button
              type="button"
              onClick={() => setForecastMode('snapshot')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                forecastMode === 'snapshot'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              48h Scrubbing
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowHeatmap(!showHeatmap)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              showHeatmap
                ? 'border-orange-200 bg-orange-50 text-orange-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            {showHeatmap ? 'Heatmap On' : 'Heatmap Off'}
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => {
            if (forecastMode !== 'snapshot') setForecastMode('snapshot');
            setIsPlaying((prev) => !prev);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:w-24"
        >
          {isPlaying && forecastMode === 'snapshot' ? (
            <>
              <Pause className="h-3.5 w-3.5" /> Pause
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" /> Play 48h
            </>
          )}
        </button>

        <div className="flex-1">
          <input
            type="range"
            min={0}
            max={48}
            step={1}
            value={forecastHour}
            onChange={(e) => {
              setIsPlaying(false);
              setForecastMode('snapshot');
              setForecastHour(Number(e.target.value));
            }}
            aria-label="Forecast hour offset 0 to 48 hours"
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-sky-600"
          />
          <div className="mt-1 flex justify-between text-[11px] font-mono text-slate-500">
            {quickSteps.map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setForecastMode('snapshot');
                  setForecastHour(step);
                }}
                className={`rounded px-1 py-0.5 hover:bg-slate-100 ${
                  forecastMode === 'snapshot' && forecastHour === step
                    ? 'font-bold text-sky-700'
                    : ''
                }`}
              >
                +{step}h
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Checkpoint Risk Summary + Unavailable Guard */}
      {sliderStats.totalCheckpoints > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-500">Active Checkpoints:</span>
            {['LOW', 'MODERATE', 'HIGH', 'SEVERE', 'NO TRAVEL'].map((tier) => {
              const count = sliderStats.counts[tier];
              if (!count) return null;
              const cfg = getRiskTierConfig(tier);
              return (
                <span
                  key={tier}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${cfg.bgClass}`}
                >
                  {tier}: {count}
                </span>
              );
            })}
          </div>

          {sliderStats.counts.UNAVAILABLE > 0 && (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-medium text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              Forecast unavailable for {sliderStats.counts.UNAVAILABLE}/
              {sliderStats.totalCheckpoints} checkpoint(s) at this time offset.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
