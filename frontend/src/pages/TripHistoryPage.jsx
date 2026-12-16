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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Evaluated Trip History
            </h2>
            <p className="text-xs text-slate-500">
              Persisted evaluations from Django (`GET /api/trips/`). Click any trip to inspect its routes, checkpoints, and heatmap.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
            <Database className="h-3.5 w-3.5" />
            {tripHistory.length} persisted
          </span>
          <button
            type="button"
            onClick={refreshTrips}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-600">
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
            <tbody className="divide-y divide-slate-100 bg-white">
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
                    className={`transition hover:bg-slate-50 ${
                      isActive ? 'bg-sky-50/40' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {trip.origin_input} → {trip.destination_input}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDateTimeShort(trip.departure_datetime || trip.departure_time)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">
                      <span className="inline-flex items-center gap-1">
                        <Scale className="h-3.5 w-3.5 text-slate-400" />
                        {(trip.load_weight ?? trip.load_weight_lbs ?? 0).toLocaleString()} lbs
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                      {trip.checkpoint_interval ?? trip.checkpoint_interval_miles} mi
                    </td>
                    <td className="px-4 py-3">
                      {isNoSafe ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          NO SAFE ROUTE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          {rec?.name || '—'}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">
                      {formatNumber(rec?.total_distance_miles, 0)} mi •{' '}
                      {formatDuration(rec?.total_duration_minutes)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-slate-800">
                      {rec?.average_risk_score ?? 0}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleLoadTrip(trip)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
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
