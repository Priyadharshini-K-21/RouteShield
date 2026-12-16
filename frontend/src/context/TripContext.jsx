import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { extractApiErrorMessage } from '../api/client';
import { calculateRoutesApi, listTripsApi } from '../api/tripsApi';

const TripContext = createContext(null);

export function TripProvider({ children }) {
  const [activeTrip, setActiveTrip] = useState(null);
  const [tripHistory, setTripHistory] = useState([]);
  const [appState, setAppState] = useState('loading'); // 'loading' | 'empty' | 'error' | 'ready'
  const [backendStatus, setBackendStatus] = useState('checking'); // 'checking' | 'connected' | 'offline'
  const [backendError, setBackendError] = useState(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluationError, setEvaluationError] = useState(null);

  // Shared Map & 0-48h Forecast Slider state
  const [forecastMode, setForecastMode] = useState('eta'); // 'eta' | 'snapshot'
  const [forecastHour, setForecastHour] = useState(0); // 0..48
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(null);

  const inFlightEvalRef = useRef(false);

  const refreshTrips = useCallback(async () => {
    setBackendError(null);
    try {
      const historyRes = await listTripsApi(15);
      const liveTrips = Array.isArray(historyRes.results)
        ? historyRes.results.map((item) => ({
            ...item,
            dataSource: 'live_api',
            isLiveApi: true,
          }))
        : [];

      setBackendStatus('connected');
      setTripHistory(liveTrips);

      if (liveTrips.length > 0) {
        setActiveTrip((prev) => prev || liveTrips[0]);
        setAppState('ready');
      } else {
        setActiveTrip(null);
        setAppState('empty');
      }
    } catch (err) {
      setBackendStatus(err?.response ? 'connected' : 'offline');
      setBackendError(extractApiErrorMessage(err, 'Failed to load trip history from backend.'));
      setAppState((prev) => (prev === 'ready' ? 'ready' : 'error'));
    }
  }, []);

  useEffect(() => {
    refreshTrips();
  }, [refreshTrips]);

  const evaluateTrip = useCallback(async (formValues) => {
    if (inFlightEvalRef.current) return null;
    inFlightEvalRef.current = true;
    setIsEvaluating(true);
    setEvaluationError(null);

    const payload = {
      origin: formValues.origin.trim(),
      destination: formValues.destination.trim(),
      departure_datetime: new Date(
        `${formValues.departureDate}T${formValues.departureTime}`
      ).toISOString(),
      load_weight: Number(formValues.loadWeightLbs),
      checkpoint_interval: Number(formValues.checkpointInterval),
    };

    try {
      const liveResult = await calculateRoutesApi(payload);
      setBackendStatus('connected');
      setBackendError(null);
      setActiveTrip(liveResult);
      setTripHistory((prev) => [
        liveResult,
        ...prev.filter((t) => t.id !== liveResult.id).slice(0, 14),
      ]);
      setAppState('ready');
      setSelectedRouteIndex(null);
      setForecastMode('eta');
      setForecastHour(0);
      return liveResult;
    } catch (err) {
      // Never show sample data after a real API request fails
      setBackendStatus(err?.response ? 'connected' : 'offline');
      setEvaluationError(
        extractApiErrorMessage(err, 'Unable to calculate routes. Please verify inputs and try again.')
      );
      return null;
    } finally {
      inFlightEvalRef.current = false;
      setIsEvaluating(false);
    }
  }, []);

  const selectTripFromHistory = useCallback((trip) => {
    setActiveTrip(trip);
    setAppState('ready');
    setEvaluationError(null);
    setSelectedRouteIndex(null);
    setForecastMode('eta');
    setForecastHour(0);
  }, []);

  const value = {
    activeTrip,
    tripHistory,
    appState,
    backendStatus,
    backendError,
    isEvaluating,
    evaluationError,
    forecastMode,
    setForecastMode,
    forecastHour,
    setForecastHour,
    showHeatmap,
    setShowHeatmap,
    selectedRouteIndex,
    setSelectedRouteIndex,
    evaluateTrip,
    refreshTrips,
    selectTripFromHistory,
  };

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTrip() {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error('useTrip must be used within a TripProvider');
  return ctx;
}
