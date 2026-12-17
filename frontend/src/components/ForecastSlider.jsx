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
    <div className="glass-panel rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#9caf88]/35 bg-[#9caf88]/15 text-[#9caf88]">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#f3f4f1]">
                0–48 Hour Corridor Forecast Slider
              </h3>
              <span className="rounded-md border border-[#9caf88]/30 bg-[#9caf88]/15 px-2 py-0.5 font-mono text-[11px] font-bold text-[#c8d8b8]">
                {forecastMode === 'eta' ? 'ETA-LOCKED' : `+${forecastHour}h OFFSET`}
              </span>
            </div>
            <p className="text-xs text-[#a7a7a7]">
              {forecastMode === 'eta'
                ? 'Showing weather risk at each checkpoint’s estimated truck arrival time (ETA).'
                : `Corridor forecast at +${forecastHour}h (${formatDateTimeShort(previewIso)})`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#a7a7a7]/20 bg-black/35 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setForecastMode('eta');
              }}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                forecastMode === 'eta'
                  ? 'bg-[#9caf88] text-[#090b0a] shadow-sm'
                  : 'text-[#a7a7a7] hover:text-[#f3f4f1]'
              }`}
            >
              ETA-Locked
            </button>
            <button
              type="button"
              onClick={() => setForecastMode('snapshot')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                forecastMode === 'snapshot'
                  ? 'bg-[#9caf88] text-[#090b0a] shadow-sm'
                  : 'text-[#a7a7a7] hover:text-[#f3f4f1]'
              }`}
            >
              48h Scrubbing
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowHeatmap(!showHeatmap)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              showHeatmap
                ? 'border-[#cc5500]/50 bg-[#cc5500]/20 text-[#ff9d5c] shadow-[0_0_16px_-6px_rgba(204,85,0,0.6)]'
                : 'border-[#a7a7a7]/20 bg-white/5 text-[#a7a7a7] hover:text-[#f3f4f1]'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            {showHeatmap ? 'Heatmap On' : 'Heatmap Off'}
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => {
            if (forecastMode !== 'snapshot') setForecastMode('snapshot');
            setIsPlaying((prev) => !prev);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#a7a7a7]/25 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-[#f3f4f1] transition hover:border-[#9caf88]/50 hover:bg-[#9caf88]/15 sm:w-28"
        >
          {isPlaying && forecastMode === 'snapshot' ? (
            <>
              <Pause className="h-3.5 w-3.5 text-[#cc5500]" /> Pause
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 text-[#9caf88]" /> Play 48h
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
            className="cmd-slider w-full cursor-pointer"
          />
          <div className="mt-1.5 flex justify-between font-mono text-[11px] text-[#a7a7a7]">
            {quickSteps.map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setForecastMode('snapshot');
                  setForecastHour(step);
                }}
                className={`rounded px-1.5 py-0.5 transition hover:bg-white/10 hover:text-[#f3f4f1] ${
                  forecastMode === 'snapshot' && forecastHour === step
                    ? 'bg-[#9caf88]/20 font-bold text-[#9caf88]'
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
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#a7a7a7]/15 pt-2.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[#a7a7a7]">Active Checkpoints:</span>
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
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#cc5500]/45 bg-[#cc5500]/15 px-2.5 py-1 font-medium text-[#ffba8c]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#ff944d]" />
              Forecast unavailable for {sliderStats.counts.UNAVAILABLE}/
              {sliderStats.totalCheckpoints} checkpoint(s) at this time offset.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
