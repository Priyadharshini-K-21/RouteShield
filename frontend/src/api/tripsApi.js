import apiClient from './client';

/**
 * Live Django REST API client functions.
 * Targets endpoints in trips, routing, and weather Django apps.
 */

export async function checkBackendHealth() {
  const response = await apiClient.get('/health/');
  return response.data;
}

export async function searchGeocodeLocations(query) {
  const response = await apiClient.get('/geocode/search/', {
    params: { q: query },
  });
  return response.data;
}

export async function calculateRoutesApi(payload) {
  const response = await apiClient.post('/routes/calculate/', payload);
  return {
    ...response.data,
    dataSource: 'live_api',
    isLiveApi: true,
  };
}

export async function getWeatherForecastApi({ lat, lon, forecastTime }) {
  const response = await apiClient.get('/weather/forecast/', {
    params: {
      lat,
      lon,
      ...(forecastTime ? { forecast_time: forecastTime } : {}),
    },
  });
  return response.data;
}

export async function getTripByIdApi(tripId) {
  const response = await apiClient.get(`/trips/${tripId}/`);
  return {
    ...response.data,
    dataSource: 'live_api',
    isLiveApi: true,
  };
}

export async function listTripsApi(limit = 15) {
  const response = await apiClient.get('/trips/', {
    params: { limit },
  });
  return {
    results: response.data,
    dataSource: 'live_api',
    isLiveApi: true,
  };
}
