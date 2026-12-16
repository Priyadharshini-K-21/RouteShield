from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from weather.exceptions import WeatherProviderError
from weather.providers import (
    OpenMeteoWeatherProvider,
    _parse_open_meteo_location,
    _precip_to_inches,
    _snow_to_inches,
    _to_mph,
    _visibility_to_miles,
)
from weather.services import match_weather_for_timestamp


class WeatherUnitAndAvailabilityTests(TestCase):
    def test_unit_conversions_accuracy(self):
        self.assertAlmostEqual(_to_mph(100.0, 'km/h'), 62.1, places=1)
        self.assertAlmostEqual(_to_mph(10.0, 'm/s'), 22.4, places=1)
        self.assertAlmostEqual(_precip_to_inches(25.4, 'mm'), 1.0, places=3)
        self.assertAlmostEqual(_snow_to_inches(2.54, 'cm'), 1.0, places=3)
        self.assertAlmostEqual(_visibility_to_miles(5280.0, 'ft'), 1.0, places=2)
        self.assertAlmostEqual(_visibility_to_miles(1609.34, 'm'), 1.0, places=2)

    def test_missing_values_stay_none_without_fabrication(self):
        payload = {
            'hourly_units': {
                'temperature_2m': '°F',
                'precipitation': 'inch',
                'rain': 'inch',
                'snowfall': 'inch',
                'wind_speed_10m': 'mp/h',
                'wind_gusts_10m': 'mp/h',
                'visibility': 'ft',
            },
            'hourly': {
                'time': ['2026-12-16T12:00'],
                'temperature_2m': [None],
                'precipitation': [0.0],
                'rain': [0.0],
                'snowfall': [0.0],
                'weather_code': [0],
                'wind_speed_10m': [None],
                'wind_gusts_10m': [15.0],
                'visibility': [5280.0],
            },
        }
        records = _parse_open_meteo_location(payload)
        self.assertEqual(len(records), 1)
        self.assertIsNone(records[0]['temp_f'])
        self.assertIsNone(records[0]['wind_mph'])
        self.assertEqual(records[0]['visibility_mi'], 1.0)
        self.assertEqual(records[0]['rain_in_per_hr'], 0.0)
        self.assertEqual(records[0]['snow_in_per_hr'], 0.0)

    def test_out_of_horizon_timestamp_marks_forecast_unavailable(self):
        base = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)
        records = [
            {
                'time_utc': base.strftime('%Y-%m-%dT%H:00:00Z'),
                'temp_f': 40.0,
                'wind_mph': 10.0,
                'gusts_mph': 15.0,
                'precip_in': 0.0,
                'rain_in_per_hr': 0.0,
                'snow_in': 0.0,
                'snow_in_per_hr': 0.0,
                'visibility_mi': 10.0,
                'wmo_code': 0,
            }
        ]
        far_future = base + timedelta(days=5)
        matched = match_weather_for_timestamp(records, far_future)
        self.assertFalse(matched['forecast_available'])
        self.assertIsNone(matched['temp_f'])

    @patch('weather.providers.time.sleep')
    @patch('weather.providers.requests.get')
    def test_rate_limit_429_retries_then_raises_weather_error(self, mock_get, _mock_sleep):
        resp_429 = MagicMock()
        resp_429.status_code = 429
        resp_429.headers = {'Retry-After': '0.1'}
        mock_get.return_value = resp_429

        provider = OpenMeteoWeatherProvider()
        with self.assertRaises(WeatherProviderError):
            provider.get_hourly_forecasts_batch(
                [(41.88, -87.63)],
                datetime.now(timezone.utc),
            )


class WeatherApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_invalid_coordinates_return_400(self):
        resp = self.client.get(
            reverse('weather-forecast'),
            {'lat': '120.0', 'lon': '-87.63'},
        )
        self.assertEqual(resp.status_code, 400)

    def test_missing_or_non_numeric_coordinates_return_400(self):
        resp = self.client.get(reverse('weather-forecast'), {'lat': 'abc'})
        self.assertEqual(resp.status_code, 400)

    @patch('weather.services.get_weather_provider')
    def test_empty_forecast_list_returns_502(self, mock_provider):
        mock_provider.return_value.get_hourly_forecasts_batch.return_value = {
            (41.88, -87.63): []
        }
        resp = self.client.get(
            reverse('weather-forecast'),
            {'lat': '41.88', 'lon': '-87.63'},
        )
        self.assertEqual(resp.status_code, 502)

    @patch('weather.services.get_weather_provider')
    def test_external_weather_failure_returns_502(self, mock_provider):
        mock_provider.return_value.get_hourly_forecasts_batch.side_effect = WeatherProviderError(
            'Upstream timeout'
        )
        resp = self.client.get(
            reverse('weather-forecast'),
            {'lat': '41.88', 'lon': '-87.63'},
        )
        self.assertEqual(resp.status_code, 502)
        self.assertIn('detail', resp.data)

    @patch('weather.services.get_weather_provider')
    def test_valid_weather_forecast_returns_200(self, mock_provider):
        now = datetime.now(timezone.utc) + timedelta(hours=2)
        iso = now.strftime('%Y-%m-%dT%H:00:00Z')
        mock_provider.return_value.get_hourly_forecasts_batch.return_value = {
            (41.88, -87.63): [
                {
                    'forecast_available': True,
                    'forecast_timestamp': iso,
                    'time_utc': iso,
                    'temp_f': 39.0,
                    'precip_in': 0.05,
                    'rain_in_per_hr': 0.05,
                    'snow_in': 0.0,
                    'snow_in_per_hr': 0.0,
                    'wmo_code': 61,
                    'condition': 'Slight Rain',
                    'wind_mph': 16.0,
                    'gusts_mph': 24.0,
                    'visibility_mi': 6.0,
                }
            ]
        }
        resp = self.client.get(
            reverse('weather-forecast'),
            {'lat': '41.88', 'lon': '-87.63', 'forecast_time': iso},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data['forecast_available'])
        self.assertEqual(resp.data['base_risk_tier'], 'LOW')
        self.assertEqual(resp.data['forecast']['rain_in_per_hr'], 0.05)
