import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Database,
  History,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useTrip } from '../context/TripContext';
import TripStateNotice from '../components/TripStateNotice';
import { formatDateTimeShort, formatDuration, formatNumber } from '../utils/riskUtils';

export default function TripHistoryPage() {
  const {
    activeTrip,
    tripHistory,
    appState,
    backendError,
    refreshTrips,
    selectTripFromHistory,
  } = useTrip();
  const navigate = useNavigate();

  const handleLoadTrip = (trip) => {
    selectTripFromHistory(trip);
    navigate('/comparison');
  };

  if (tripHistory.length === 0) {
    return (
      <TripStateNotice
        appState={appState}
        backendError={backendError}
        onRetry={refreshTrips}
        emptyTitle="No Saved Trips in Database"
        emptyDescription="Calculate a route in the Route Planner to persist your first weather-aware trip evaluation."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#9caf88]/30 bg-[#9caf88]/15 text-[#9caf88]">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#f3f4f1]">
              Evaluated Trip History
            </h2>
            <p className="text-xs text-[#a7a7a7]">
              Persisted evaluations from Django (`GET /api/trips/`). Click any trip to inspect its routes, checkpoints, and heatmap.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#a7a7a7]/20 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#d6d9d7]">
            <Database className="h-3.5 w-3.5 text-[#9caf88]" />
            {tripHistory.length} persisted
          </span>
          <button
            type="button"
            onClick={refreshTrips}
            className="inline-flex items-center gap-1 rounded-xl border border-[#a7a7a7]/25 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-[#f3f4f1] transition hover:border-[#9caf88]/50 hover:bg-[#9caf88]/15"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#9caf88]" />
            Refresh
          </button>
        </div>
      </div>

      <div className="glass-panel overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#a7a7a7]/12 text-left text-xs">
            <thead className="bg-black/35 font-semibold text-[#a7a7a7]">
              <tr>
                <th className="px-4 py-3">Corridor</th>
                <th className="px-4 py-3">Departure</th>
                <th className="px-4 py-3">Load Weight</th>
                <th className="px-4 py-3">Interval</th>
                <th className="px-4 py-3">Recommendation</th>
                <th className="px-4 py-3">Distance / Time</th>
                <th className="px-4 py-3">Avg Risk</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#a7a7a7]/10">
              {tripHistory.map((trip) => {
                const isNoSafe = trip.recommendation_status === 'NO_SAFE_ROUTE';
                const rec =
                  trip.recommended_route ||
                  trip.routes?.find((r) => r.is_recommended) ||
                  trip.routes?.[0];
                const isActive = activeTrip?.id === trip.id;

                return (
                  <tr
                    key={trip.id}
                    className={`transition hover:bg-white/[0.03] ${
                      isActive ? 'bg-[#9caf88]/[0.07]' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-semibold text-[#f3f4f1]">
                      {trip.origin_input} → {trip.destination_input}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[#a7a7a7]">
                      {formatDateTimeShort(trip.departure_datetime || trip.departure_time)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[#d6d9d7]">
                      <span className="inline-flex items-center gap-1">
                        <Scale className="h-3.5 w-3.5 text-[#a7a7a7]" />
                        {(trip.load_weight ?? trip.load_weight_lbs ?? 0).toLocaleString()} lbs
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[#a7a7a7]">
                      {trip.checkpoint_interval ?? trip.checkpoint_interval_miles} mi
                    </td>
                    <td className="px-4 py-3">
                      {isNoSafe ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#ff944d]">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          NO SAFE ROUTE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-[#9caf88]">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          {rec?.name || '—'}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[#d6d9d7]">
                      {formatNumber(rec?.total_distance_miles, 0)} mi •{' '}
                      {formatDuration(rec?.total_duration_minutes)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-[#f3f4f1]">
                      {rec?.average_risk_score ?? 0}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleLoadTrip(trip)}
                        className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1 text-xs font-semibold transition ${
                          isActive
                            ? 'border-[#9caf88]/50 bg-[#9caf88]/20 text-[#e2ecd8]'
                            : 'border-[#a7a7a7]/25 bg-white/[0.04] text-[#f3f4f1] hover:border-[#9caf88]/50 hover:bg-[#9caf88]/15'
                        }`}
                      >
                        {isActive ? 'Inspecting' : 'Load'}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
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
