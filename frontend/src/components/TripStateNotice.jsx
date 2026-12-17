import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Compass, Loader2, RefreshCw } from 'lucide-react';

export default function TripStateNotice({
  appState,
  backendError,
  onRetry,
  emptyTitle = 'No Trips Evaluated Yet',
  emptyDescription = 'Enter an origin, destination, departure time, and truck load weight in the Route Planner to calculate 3 weather-aware routes.',
}) {
  if (appState === 'loading') {
    return (
      <div className="glass-panel flex min-h-[300px] flex-col items-center justify-center rounded-2xl p-8 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#9caf88]" />
        <h3 className="mt-3 text-sm font-bold text-[#f3f4f1]">
          Connecting to Django Routing Backend...
        </h3>
        <p className="mt-1 text-xs text-[#a7a7a7]">
          Loading saved trip evaluations from the database.
        </p>
      </div>
    );
  }

  if (appState === 'error') {
    return (
      <div className="glass-panel flex min-h-[300px] flex-col items-center justify-center rounded-2xl border-[#cc5500]/45 bg-[#cc5500]/10 p-8 text-center">
        <AlertCircle className="h-8 w-8 text-[#ff8f47]" />
        <h3 className="mt-3 text-sm font-bold text-[#f3f4f1]">
          Backend Connection Error
        </h3>
        <p className="mt-1 max-w-md text-xs text-[#e2c6b3]">
          {backendError || 'Unable to reach the Django REST API.'}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#cc5500] px-4 py-2 text-xs font-semibold text-white shadow-aurora-amber transition hover:brightness-110"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Connection
            </button>
          )}
          <Link
            to="/planner"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#a7a7a7]/25 bg-white/5 px-4 py-2 text-xs font-semibold text-[#f3f4f1] transition hover:bg-white/10"
          >
            <Compass className="h-3.5 w-3.5 text-[#9caf88]" />
            Open Route Planner
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-panel flex min-h-[300px] flex-col items-center justify-center rounded-2xl p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#9caf88]/30 bg-[#9caf88]/15 text-[#9caf88]">
        <Compass className="h-6 w-6" />
      </div>
      <h3 className="mt-3 text-sm font-bold text-[#f3f4f1]">{emptyTitle}</h3>
      <p className="mt-1 max-w-md text-xs text-[#a7a7a7]">{emptyDescription}</p>
      <Link
        to="/planner"
        className="btn-aurora mt-5 inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
      >
        <Compass className="h-3.5 w-3.5" />
        Plan First Route
      </Link>
    </div>
  );
}
