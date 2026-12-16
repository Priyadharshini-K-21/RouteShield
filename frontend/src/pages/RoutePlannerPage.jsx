import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  MapPin,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { useTrip } from '../context/TripContext';
import { searchGeocodeLocations } from '../api/tripsApi';
import { COMMON_FREIGHT_HUBS } from '../data/freightHubs';
import {
  describeLoadWeightAdvisory,
  formatDuration,
  formatNumber,
} from '../utils/riskUtils';
import RouteMap from '../components/RouteMap';
import ForecastSlider from '../components/ForecastSlider';

function LocationAutocomplete({
  id,
  label,
  value,
  onChange,
  placeholder,
  error,
  backendStatus,
}) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [userEdited, setUserEdited] = useState(false);
  const lastFetchedRef = useRef('');

  useEffect(() => {
    const query = value.trim();
    if (!query || query.length < 2) {
      setSuggestions(COMMON_FREIGHT_HUBS.slice(0, 6));
      return undefined;
    }

    // Only call backend geocoding when the user actually focuses/edits the input
    if (!open || !userEdited) {
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (backendStatus === 'connected' && lastFetchedRef.current !== query) {
        try {
          lastFetchedRef.current = query;
          const results = await searchGeocodeLocations(query);
          if (!cancelled && Array.isArray(results) && results.length > 0) {
            setSuggestions(results.slice(0, 6));
            return;
          }
        } catch {
          // Non-fatal autocomplete fallback to local freight hub hints
        }
      }

      const lower = query.toLowerCase();
      const filtered = COMMON_FREIGHT_HUBS.filter(
        (loc) =>
          loc.display_name.toLowerCase().includes(lower) ||
          loc.corridor.toLowerCase().includes(lower)
      );
      if (!cancelled) {
        setSuggestions(filtered.slice(0, 6));
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, backendStatus, open, userEdited]);

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
        {label}
      </label>
      <div className="relative mt-1.5">
        <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          id={id}
          type="text"
          value={value}
          onFocus={() => {
            setOpen(true);
            if (!value.trim()) {
              setSuggestions(COMMON_FREIGHT_HUBS.slice(0, 6));
            }
          }}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
          onChange={(e) => {
            setUserEdited(true);
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className={`w-full rounded-lg border py-2 pl-9 pr-3 text-sm text-slate-900 shadow-sm outline-none transition focus:ring-2 ${
            error
              ? 'border-red-300 bg-red-50/40 focus:border-red-500 focus:ring-red-200'
              : 'border-slate-300 bg-white focus:border-sky-500 focus:ring-sky-200'
          }`}
        />
      </div>
      {error && (
        <p className="mt-1 flex items-center gap-1 text-xs text-red-600">
          <AlertCircle className="h-3.5 w-3.5" />
          {error}
        </p>
      )}

      {open && suggestions.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          <li className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {backendStatus === 'connected' && userEdited
              ? 'Geocoding Suggestions'
              : 'Common Freight Hubs (or type any city / lat,lon)'}
          </li>
          {suggestions.map((loc, idx) => (
            <li key={loc.id || `${loc.display_name}-${idx}`}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setUserEdited(false);
                  onChange(loc.short_name || loc.display_name);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50"
              >
                <span className="font-medium text-slate-800">
                  {loc.display_name}
                </span>
                {loc.corridor && (
                  <span className="font-mono text-[10px] text-slate-400">
                    {loc.corridor}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function getDefaultDateTime() {
  const target = new Date(Date.now() + 2 * 3600 * 1000);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  const hours = String(target.getHours()).padStart(2, '0');
  const mins = '00';
  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${mins}`,
  };
}

export default function RoutePlannerPage() {
  const navigate = useNavigate();
  const {
    activeTrip,
    backendStatus,
    evaluateTrip,
    isEvaluating,
    evaluationError,
    forecastMode,
    setForecastMode,
    forecastHour,
    setForecastHour,
    showHeatmap,
    setShowHeatmap,
  } = useTrip();

  const defaults = getDefaultDateTime();
  const [origin, setOrigin] = useState(activeTrip?.origin_input || 'Chicago, IL');
  const [destination, setDestination] = useState(
    activeTrip?.destination_input || 'Denver, CO'
  );
  const [departureDate, setDepartureDate] = useState(defaults.date);
  const [departureTime, setDepartureTime] = useState(defaults.time);
  const [loadWeightLbs, setLoadWeightLbs] = useState(
    String(activeTrip?.load_weight ?? activeTrip?.load_weight_lbs ?? 41500)
  );
  const [checkpointInterval, setCheckpointInterval] = useState(
    activeTrip?.checkpoint_interval ?? activeTrip?.checkpoint_interval_miles ?? 25
  );
  const [errors, setErrors] = useState({});
  const [justCalculated, setJustCalculated] = useState(false);

  const weightAdvisory = describeLoadWeightAdvisory(loadWeightLbs);

  const validate = () => {
    const nextErrors = {};
    const origTrim = origin.trim();
    const destTrim = destination.trim();

    if (!origTrim || origTrim.length < 2) {
      nextErrors.origin = 'Enter a valid origin city, address, or lat,lon.';
    }
    if (!destTrim || destTrim.length < 2) {
      nextErrors.destination = 'Enter a valid destination city, address, or lat,lon.';
    }
    if (origTrim && destTrim && origTrim.toLowerCase() === destTrim.toLowerCase()) {
      nextErrors.destination = 'Destination must be different from Origin.';
    }

    if (!departureDate) {
      nextErrors.departureDate = 'Select a departure date.';
    }
    if (!departureTime) {
      nextErrors.departureTime = 'Select a departure time.';
    }

    if (departureDate && departureTime) {
      const parsed = new Date(`${departureDate}T${departureTime}`);
      if (Number.isNaN(parsed.getTime())) {
        nextErrors.departureDate = 'Invalid departure date or time.';
      } else {
        const diffMs = parsed.getTime() - Date.now();
        if (diffMs < -15 * 60 * 1000) {
          nextErrors.departureDate =
            'Departure cannot be more than 15 minutes in the past.';
        } else if (diffMs > 7 * 24 * 3600 * 1000) {
          nextErrors.departureDate =
            'Departure must be within the 7-day hourly weather forecast window.';
        }
      }
    }

    const weightNum = Number(loadWeightLbs);
    if (loadWeightLbs === '' || Number.isNaN(weightNum)) {
      nextErrors.loadWeightLbs = 'Enter truck load weight in pounds.';
    } else if (weightNum < 0 || weightNum > 120000) {
      nextErrors.loadWeightLbs = 'Load weight must be between 0 and 120,000 lbs.';
    }

    if (![10, 25, 50].includes(Number(checkpointInterval))) {
      nextErrors.checkpointInterval = 'Select 10, 25, or 50 miles.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setJustCalculated(false);
    const result = await evaluateTrip({
      origin,
      destination,
      departureDate,
      departureTime,
      loadWeightLbs,
      checkpointInterval,
    });
    if (result) {
      setJustCalculated(true);
    }
  };

  const recommended =
    activeTrip?.routes?.find((r) => r.is_recommended) ||
    activeTrip?.recommended_route ||
    activeTrip?.routes?.[0];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left: Route Planner Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-5"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Plan Weather-Aware Truck Route
            </h2>
            <p className="text-xs text-slate-500">
              Calculate 3 corridors, checkpoint ETAs, and load-weight risks via Django
            </p>
          </div>
        </div>

        <LocationAutocomplete
          id="origin-input"
          label="Origin"
          value={origin}
          onChange={setOrigin}
          placeholder="e.g. Chicago, IL or 41.8781,-87.6298"
          error={errors.origin}
          backendStatus={backendStatus}
        />

        <LocationAutocomplete
          id="destination-input"
          label="Destination"
          value={destination}
          onChange={setDestination}
          placeholder="e.g. Denver, CO or 39.7392,-104.9903"
          error={errors.destination}
          backendStatus={backendStatus}
        />

        {/* Departure Date & Time */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="departure-date"
              className="block text-xs font-semibold text-slate-700"
            >
              Departure Date
            </label>
            <div className="relative mt-1.5">
              <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="departure-date"
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className={`w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 ${
                  errors.departureDate
                    ? 'border-red-300 bg-red-50/40 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 bg-white focus:border-sky-500 focus:ring-sky-200'
                }`}
              />
            </div>
            {errors.departureDate && (
              <p className="mt-1 text-xs text-red-600">{errors.departureDate}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="departure-time"
              className="block text-xs font-semibold text-slate-700"
            >
              Departure Time
            </label>
            <div className="relative mt-1.5">
              <Clock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="departure-time"
                type="time"
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
                className={`w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 ${
                  errors.departureTime
                    ? 'border-red-300 bg-red-50/40 focus:border-red-500 focus:ring-red-200'
                    : 'border-slate-300 bg-white focus:border-sky-500 focus:ring-sky-200'
                }`}
              />
            </div>
            {errors.departureTime && (
              <p className="mt-1 text-xs text-red-600">{errors.departureTime}</p>
            )}
          </div>
        </div>

        {/* Truck Load Weight */}
        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="load-weight"
              className="block text-xs font-semibold text-slate-700"
            >
              Truck Load Weight (lbs)
            </label>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${weightAdvisory.badgeClass}`}
            >
              {weightAdvisory.category}
            </span>
          </div>
          <div className="relative mt-1.5">
            <Scale className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              id="load-weight"
              type="number"
              min={0}
              max={120000}
              step={500}
              value={loadWeightLbs}
              onChange={(e) => setLoadWeightLbs(e.target.value)}
              placeholder="e.g. 40000"
              className={`w-full rounded-lg border py-2 pl-9 pr-14 font-mono text-sm outline-none focus:ring-2 ${
                errors.loadWeightLbs
                  ? 'border-red-300 bg-red-50/40 focus:border-red-500 focus:ring-red-200'
                  : 'border-slate-300 bg-white focus:border-sky-500 focus:ring-sky-200'
              }`}
            />
            <span className="pointer-events-none absolute right-3 top-2.5 text-xs font-medium text-slate-400">
              lbs
            </span>
          </div>
          {errors.loadWeightLbs ? (
            <p className="mt-1 text-xs text-red-600">{errors.loadWeightLbs}</p>
          ) : (
            <p className="mt-1.5 text-[11px] text-slate-500">
              Est. GVW (35k tare + cargo):{' '}
              <span className="font-mono font-semibold text-slate-700">
                {weightAdvisory.estimatedGvw.toLocaleString()} lbs
              </span>{' '}
              • {weightAdvisory.ruleSummary}
            </p>
          )}
          {weightAdvisory.isOverweight && (
            <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-red-50 p-2 text-xs text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Estimated GVW exceeds 80,000 lbs standard interstate limit.
            </div>
          )}
        </div>

        {/* Weather Checkpoint Interval */}
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Weather Checkpoint Interval
          </label>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {[10, 25, 50].map((miles) => (
              <button
                key={miles}
                type="button"
                onClick={() => setCheckpointInterval(miles)}
                className={`rounded-lg border py-2 text-xs font-semibold transition ${
                  Number(checkpointInterval) === miles
                    ? 'border-sky-600 bg-sky-50 text-sky-700 ring-1 ring-sky-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Every {miles} mi
              </button>
            ))}
          </div>
          {errors.checkpointInterval && (
            <p className="mt-1 text-xs text-red-600">
              {errors.checkpointInterval}
            </p>
          )}
        </div>

        {evaluationError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{evaluationError}</span>
          </div>
        )}

        {justCalculated && !evaluationError && activeTrip && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <div className="font-semibold">
                {activeTrip.routes?.length || 0} routes calculated &amp; saved
              </div>
              <p className="mt-0.5">{activeTrip.recommendation_summary}</p>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={isEvaluating}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isEvaluating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Calculating Routes &amp; Weather...
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Calculate Routes
            </>
          )}
        </button>
      </form>

      {/* Right: Interactive Map + 48h Slider + Quick Links */}
      <div className="space-y-4 xl:col-span-7">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {activeTrip ? (
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {activeTrip.origin_input} → {activeTrip.destination_input}
                </h3>
                <p className="text-xs text-slate-500">
                  {activeTrip.recommendation_status === 'NO_SAFE_ROUTE' ? (
                    <span className="font-semibold text-red-700">
                      NO SAFE ROUTE AVAILABLE (NO TRAVEL conditions detected)
                    </span>
                  ) : (
                    <>
                      Recommended:{' '}
                      <span className="font-semibold text-emerald-700">
                        {recommended?.name}
                      </span>{' '}
                      ({formatNumber(recommended?.total_distance_miles, 1)} mi •{' '}
                      {formatDuration(recommended?.total_duration_minutes)} • avg risk{' '}
                      {recommended?.average_risk_score ?? 0})
                    </>
                  )}
                </p>
              </div>
            ) : (
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Interactive Corridor Map
                </h3>
                <p className="text-xs text-slate-500">
                  Submit the form to generate 3 routes, weather checkpoints, and heatmap.
                </p>
              </div>
            )}

            {activeTrip && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/comparison')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Compare Routes <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/weather')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Weather Table
                </button>
              </div>
            )}
          </div>

          <RouteMap
            trip={activeTrip}
            selectedRouteIndex={null}
            forecastMode={forecastMode}
            forecastHour={forecastHour}
            showHeatmap={showHeatmap}
            isLoading={isEvaluating}
            errorMessage={evaluationError}
            heightClass="h-[430px]"
          />
        </div>

        {activeTrip && (
          <ForecastSlider
            forecastMode={forecastMode}
            setForecastMode={setForecastMode}
            forecastHour={forecastHour}
            setForecastHour={setForecastHour}
            showHeatmap={showHeatmap}
            setShowHeatmap={setShowHeatmap}
            departureTime={activeTrip.departure_datetime || activeTrip.departure_time}
            routes={activeTrip.routes || []}
          />
        )}
      </div>
    </div>
  );
}
