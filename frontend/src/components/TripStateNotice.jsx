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
      <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <Loader2 className="h-7 w-7 animate-spin text-sky-600" />
        <h3 className="mt-3 text-sm font-bold text-slate-900">
          Connecting to Django Routing Backend...
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Loading saved trip evaluations from the database.
        </p>
      </div>
    );
  }

  if (appState === 'error') {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/70 p-8 text-center shadow-sm">
        <AlertCircle className="h-8 w-8 text-red-600" />
        <h3 className="mt-3 text-sm font-bold text-red-900">
          Backend Connection Error
        </h3>
        <p className="mt-1 max-w-md text-xs text-red-800">
          {backendError || 'Unable to reach the Django REST API.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Connection
            </button>
          )}
          <Link
            to="/planner"
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-50"
          >
            <Compass className="h-3.5 w-3.5" />
            Open Route Planner
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
        <Compass className="h-6 w-6" />
      </div>
      <h3 className="mt-3 text-sm font-bold text-slate-900">{emptyTitle}</h3>
      <p className="mt-1 max-w-md text-xs text-slate-500">{emptyDescription}</p>
      <Link
        to="/planner"
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
      >
        <Compass className="h-3.5 w-3.5" />
        Plan First Route
      </Link>
    </div>
  );
}
