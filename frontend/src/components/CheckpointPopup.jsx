import React from 'react';
import { formatDateTimeShort, getRiskTierConfig } from '../utils/riskUtils';

function SmallRiskTag({ label, tier }) {
  const cfg = getRiskTierConfig(tier);
  return (
    <span className="inline-flex items-center justify-between gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px]">
      <span className="text-slate-500">{label}</span>
      <span className="font-bold" style={{ color: cfg.color }}>
        {cfg.label}
      </span>
    </span>
  );
}

export default function CheckpointPopup({
  checkpoint,
  routeName,
  forecastMode,
  snapshot,
}) {
  const isSnapshot = forecastMode === 'snapshot' && snapshot;
  const weather = isSnapshot ? snapshot.weather : checkpoint.eta_weather;
  const tier = isSnapshot ? snapshot.tier : checkpoint.final_risk_tier;
  const score = isSnapshot ? snapshot.risk_score : checkpoint.risk_score;
  const forecastAvailable =
    weather?.forecast_available !== false && tier !== 'UNAVAILABLE';
  const tierCfg = getRiskTierConfig(tier);

  const individual =
    (isSnapshot ? snapshot.individual_risks : checkpoint.individual_risks) || {
      wind_risk: tier,
      rainfall_risk: 'LOW',
      snowfall_risk: 'LOW',
      load_weight_rule_risk: null,
      overall_risk: tier,
    };

  const weightRules = isSnapshot
    ? snapshot.applied_weight_rules || []
    : checkpoint.applied_weight_rules || [];

  const displayTime = isSnapshot
    ? snapshot.timestamp
    : checkpoint.estimated_arrival_time;

  return (
    <div className="min-w-[260px] space-y-2 text-xs text-slate-700">
      {/* Header: Checkpoint Number, Distance, Overall Risk */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
        <div>
          <div className="font-bold text-slate-900">
            Checkpoint #{checkpoint.sequence_index + 1} • {checkpoint.mile_marker} mi
          </div>
          <div className="text-[10px] text-slate-500">
            {routeName}
          </div>
        </div>
        <span
          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
          style={{ backgroundColor: tierCfg.color }}
        >
          {tierCfg.label} ({score})
        </span>
      </div>

      {/* Timing */}
      <div className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-[11px]">
        <span className="text-slate-500">
          {isSnapshot ? 'Forecast Time:' : 'Est. Arrival (ETA):'}
        </span>
        <span className="font-semibold text-slate-800">
          {formatDateTimeShort(displayTime)}
        </span>
      </div>

      {!forecastAvailable ? (
        <div className="rounded border border-slate-200 bg-slate-100 p-2 text-[11px] font-medium text-slate-600">
          Forecast data is unavailable for this timestamp (outside provider horizon).
        </div>
      ) : (
        <>
          {/* Weather Metrics */}
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="rounded border border-slate-100 p-1.5">
              <div className="text-[10px] text-slate-400">Wind Speed</div>
              <div className="font-mono font-semibold text-slate-800">
                {weather?.wind_mph != null ? `${weather.wind_mph} mph` : 'N/A'}
              </div>
            </div>
            <div className="rounded border border-slate-100 p-1.5">
              <div className="text-[10px] text-slate-400">Condition</div>
              <div className="truncate font-medium text-slate-800">
                {weather?.condition || 'N/A'}
              </div>
            </div>
            <div className="rounded border border-slate-100 p-1.5">
              <div className="text-[10px] text-slate-400">Rainfall Intensity</div>
              <div className="font-mono font-semibold text-slate-800">
                {weather?.rain_in_per_hr ?? weather?.precip_in ?? 'N/A'} in/hr
              </div>
            </div>
            <div className="rounded border border-slate-100 p-1.5">
              <div className="text-[10px] text-slate-400">Snowfall Intensity</div>
              <div className="font-mono font-semibold text-slate-800">
                {weather?.snow_in_per_hr ?? weather?.snow_in ?? 0} in/hr
              </div>
            </div>
          </div>

          {/* Individual Weather Risk Levels */}
          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Individual Weather Risks
            </div>
            <div className="grid grid-cols-3 gap-1">
              <SmallRiskTag label="Wind" tier={individual.wind_risk} />
              <SmallRiskTag label="Rain" tier={individual.rainfall_risk} />
              <SmallRiskTag label="Snow" tier={individual.snowfall_risk} />
            </div>
          </div>
        </>
      )}

      {/* Load-Weight Impact */}
      {weightRules.length > 0 && (
        <div className="rounded border border-amber-200 bg-amber-50 p-1.5 text-[11px] text-amber-900">
          <span className="font-semibold">Load-Weight Impact: </span>
          {weightRules.join('; ')}
        </div>
      )}
    </div>
  );
}
