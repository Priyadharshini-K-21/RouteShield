from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch
import requests
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from routing.exceptions import InvalidLocationError, RoutingProviderError
from routing.providers import GeoPoint, NominatimGeocodingProvider, RawRoute
from routing.services import (
    calculate_eta,
    generate_alternative_routes,
    sample_route_checkpoints,
)


class RoutingAndTripsApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_sampler_covers_exact_interval_and_endpoint(self):
        coords = [[-87.63, 41.88], [-90.0, 41.6], [-93.62, 41.58]]
        dep = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)
        cps = sample_route_checkpoints(coords, 310.0, 300.0, dep, 50)
        self.assertEqual(cps[0].mile_marker, 0.0)
        self.assertEqual(cps[1].mile_marker, 50.0)
        self.assertEqual(cps[-1].mile_marker, 310.0)
        self.assertGreater(cps[-1].segment_miles, 0.0)
        self.assertEqual(round(sum(c.segment_miles for c in cps), 1), 310.0)

    def test_calculate_eta_adds_duration(self):
        dep = datetime(2026, 12, 16, 10, 0, tzinfo=timezone.utc)
        eta = calculate_eta(dep, 150.0)
        self.assertEqual(eta, datetime(2026, 12, 16, 12, 30, tzinfo=timezone.utc))

    @patch('routing.services.get_routing_provider')
    def test_generate_alternative_routes_filters_duplicates_and_reports_availability(
        self, mock_router
    ):
        same_coords = [[-87.63, 41.88], [-91.0, 41.7], [-95.93, 41.26]]
        mock_router.return_value.get_alternative_routes.return_value = [
            RawRoute(0, 'Route 1', 460.0, 450.0, same_coords),
            RawRoute(1, 'Duplicate Route', 461.0, 452.0, same_coords),
        ]
        routes, msg = generate_alternative_routes((41.88, -87.63), (41.26, -95.93), target_count=3)
        self.assertEqual(len(routes), 1)
        self.assertIn('Only 1 genuinely distinct', msg)

    def test_invalid_payload_validation_returns_400(self):
        dep = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
        resp = self.client.post(
            reverse('routes-calculate'),
            {
                'origin': 'Chicago, IL',
                'destination': 'Chicago, IL',
                'departure_datetime': dep,
                'load_weight': 40000,
                'checkpoint_interval': 15,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 400)

    def test_out_of_bounds_coordinates_return_400(self):
        dep = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
        resp = self.client.post(
            reverse('routes-calculate'),
            {
                'origin': '145.0, -87.63',
                'destination': '41.58, -93.62',
                'departure_datetime': dep,
                'load_weight': 35000,
                'checkpoint_interval': 25,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('detail', resp.data)


class NominatimGeocodingProviderTests(TestCase):
    def setUp(self):
        self.provider = NominatimGeocodingProvider()

    @patch('routing.providers.requests.get')
    def test_search_success_returns_geopoints(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'application/json; charset=utf-8'}
        mock_resp.text = '[{"display_name": "Chicago, Cook County, Illinois, United States", "lat": "41.8755616", "lon": "-87.6244212"}]'
        mock_resp.json.return_value = [
            {
                'display_name': 'Chicago, Cook County, Illinois, United States',
                'lat': '41.8755616',
                'lon': '-87.6244212',
            }
        ]
        mock_get.return_value = mock_resp

        results = self.provider.search('Chicago, IL', limit=1)
        self.assertEqual(len(results), 1)
        self.assertAlmostEqual(results[0].latitude, 41.8755616)
        self.assertAlmostEqual(results[0].longitude, -87.6244212)

    @patch('routing.providers.requests.get')
    def test_search_empty_body_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'application/json'}
        mock_resp.text = '   \n  '
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('empty response', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_html_or_invalid_json_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'text/html; charset=utf-8'}
        mock_resp.text = '\n<html><body>Blocked</body></html>'
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('unexpected response format', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_json_decode_error_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'application/json'}
        mock_resp.text = '\nnot-json'
        mock_resp.json.side_effect = requests.exceptions.JSONDecodeError(
            'Expecting value', '\nnot-json', 1
        )
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('invalid data', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_rate_limit_429_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 429
        mock_resp.headers = {'Content-Type': 'text/plain'}
        mock_resp.text = 'Too Many Requests'
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('rate limit', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_http_error_and_timeout(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 503
        mock_resp.headers = {'Content-Type': 'text/html'}
        mock_resp.text = 'Service Unavailable'
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('HTTP 503', str(ctx.exception))

        mock_get.side_effect = requests.Timeout('timed out')
        with self.assertRaises(RoutingProviderError) as ctx2:
            self.provider.search('Chicago, IL')
        self.assertIn('timed out', str(ctx2.exception).lower())

    @patch('routing.services.get_routing_provider')
    @patch('routing.services.get_geocoding_provider')
    def test_external_routing_failure_returns_502(self, mock_geo, mock_router):
        mock_geo.return_value.geocode.side_effect = [
            GeoPoint('Chicago, IL', 41.88, -87.63),
            GeoPoint('Omaha, NE', 41.26, -95.93),
        ]
        mock_router.return_value.get_alternative_routes.side_effect = RoutingProviderError(
            'OSRM unreachable'
        )
        dep = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
        resp = self.client.post(
            reverse('routes-calculate'),
            {
                'origin': 'Chicago, IL',
                'destination': 'Omaha, NE',
                'departure_datetime': dep,
                'load_weight': 35000,
                'checkpoint_interval': 50,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 502)

    @patch('routing.services.get_routing_provider')
    @patch('routing.services.get_geocoding_provider')
    def test_no_drivable_route_returns_400(self, mock_geo, mock_router):
        mock_geo.return_value.geocode.side_effect = [
            GeoPoint('Origin', 41.88, -87.63),
            GeoPoint('Ocean', 35.0, -40.0),
        ]
        mock_router.return_value.get_alternative_routes.side_effect = InvalidLocationError(
            'No drivable truck route found between the specified locations.'
        )
        dep = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
        resp = self.client.post(
            reverse('routes-calculate'),
            {
                'origin': '41.88, -87.63',
                'destination': '35.0, -40.0',
                'departure_datetime': dep,
                'load_weight': 35000,
                'checkpoint_interval': 50,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('detail', resp.data)


class NominatimGeocodingProviderTests(TestCase):
    def setUp(self):
        self.provider = NominatimGeocodingProvider()

    @patch('routing.providers.requests.get')
    def test_search_success_returns_geopoints(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'application/json; charset=utf-8'}
        mock_resp.text = '[{"display_name": "Chicago, Cook County, Illinois, United States", "lat": "41.8755616", "lon": "-87.6244212"}]'
        mock_resp.json.return_value = [
            {
                'display_name': 'Chicago, Cook County, Illinois, United States',
                'lat': '41.8755616',
                'lon': '-87.6244212',
            }
        ]
        mock_get.return_value = mock_resp

        results = self.provider.search('Chicago, IL', limit=1)
        self.assertEqual(len(results), 1)
        self.assertAlmostEqual(results[0].latitude, 41.8755616)
        self.assertAlmostEqual(results[0].longitude, -87.6244212)

    @patch('routing.providers.requests.get')
    def test_search_empty_body_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'application/json'}
        mock_resp.text = '   \n  '
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('empty response', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_html_or_invalid_json_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'text/html; charset=utf-8'}
        mock_resp.text = '\n<html><body>Blocked</body></html>'
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('unexpected response format', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_json_decode_error_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'application/json'}
        mock_resp.text = '\nnot-json'
        mock_resp.json.side_effect = requests.exceptions.JSONDecodeError(
            'Expecting value', '\nnot-json', 1
        )
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('invalid data', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_rate_limit_429_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 429
        mock_resp.headers = {'Content-Type': 'text/plain'}
        mock_resp.text = 'Too Many Requests'
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('rate limit', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_http_error_and_timeout(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 503
        mock_resp.headers = {'Content-Type': 'text/html'}
        mock_resp.text = 'Service Unavailable'
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('HTTP 503', str(ctx.exception))

        mock_get.side_effect = requests.Timeout('timed out')
        with self.assertRaises(RoutingProviderError) as ctx2:
            self.provider.search('Chicago, IL')
        self.assertIn('timed out', str(ctx2.exception).lower())

    @patch('trips.services.get_weather_provider')
    @patch('routing.services.get_routing_provider')
    @patch('routing.services.get_geocoding_provider')
    def test_calculate_routes_and_list_trips(self, mock_geo, mock_router, mock_weather):
        mock_geo.return_value.geocode.side_effect = [
            GeoPoint('Chicago, IL', 41.88, -87.63),
            GeoPoint('Omaha, NE', 41.26, -95.93),
        ]
        mock_router.return_value.get_alternative_routes.return_value = [
            RawRoute(0, 'Route 1 — I-80', 460.0, 450.0, [[-87.63, 41.88], [-91.5, 41.6], [-95.93, 41.26]]),
            RawRoute(1, 'Route 2 — Southern', 485.0, 475.0, [[-87.63, 41.88], [-91.5, 40.3], [-95.93, 41.26]]),
            RawRoute(2, 'Route 3 — Northern', 500.0, 490.0, [[-87.63, 41.88], [-91.5, 42.8], [-95.93, 41.26]]),
        ]

        dep = datetime.now(timezone.utc) + timedelta(hours=1)

        def fake_batch(coords, start_time_utc):
            hourly = [
                {
                    'time_utc': (dep + timedelta(hours=h)).strftime('%Y-%m-%dT%H:00:00Z'),
                    'temp_f': 48.0,
                    'precip_in': 0.0,
                    'snow_in': 0.0,
                    'wmo_code': 1,
                    'condition': 'Mainly Clear',
                    'wind_mph': 10.0,
                    'gusts_mph': 15.0,
                    'visibility_mi': 10.0,
                }
                for h in range(55)
            ]
            return {c: hourly for c in coords}

        mock_weather.return_value.get_hourly_forecasts_batch.side_effect = fake_batch

        resp = self.client.post(
            reverse('routes-calculate'),
            {
                'origin': 'Chicago, IL',
                'destination': 'Omaha, NE',
                'departure_datetime': dep.isoformat(),
                'load_weight': 38000,
                'checkpoint_interval': 50,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(len(resp.data['routes']), 3)
        self.assertEqual(resp.data['alternative_routes_count'], 3)
        self.assertIn('3 distinct alternative routes', resp.data['route_availability_message'])
        self.assertEqual(resp.data['recommendation_status'], 'RECOMMENDED_SAFE')
        self.assertIn('recommendation_summary', resp.data)
        self.assertIn('recommendation_details', resp.data)
        self.assertEqual(len(resp.data['recommendation_details']['comparisons']), 2)
        self.assertIsNotNone(resp.data['recommended_route'])

        first_route = resp.data['routes'][0]
        for field in (
            'id',
            'route_id',
            'name',
            'geometry_geojson',
            'total_distance_miles',
            'total_duration_minutes',
            'departure_time',
            'estimated_arrival_time',
            'low_risk_miles',
            'moderate_risk_miles',
            'high_risk_miles',
            'severe_risk_miles',
            'no_travel_miles',
            'average_risk_score',
            'risk_percentages',
            'checkpoints',
        ):
            self.assertIn(field, first_route)

        first_cp = first_route['checkpoints'][0]
        self.assertIn('individual_risks', first_cp)
        for k in ('wind_risk', 'rainfall_risk', 'snowfall_risk', 'load_weight_rule_risk', 'overall_risk'):
            self.assertIn(k, first_cp['individual_risks'])

        trips_resp = self.client.get(reverse('trip-list'))
        self.assertEqual(trips_resp.status_code, 200)
        self.assertEqual(len(trips_resp.data), 1)

    @patch('trips.services.get_weather_provider')
    @patch('routing.services.get_routing_provider')
    @patch('routing.services.get_geocoding_provider')
    def test_no_alternative_routes_single_route_returns_availability_message(
        self, mock_geo, mock_router, mock_weather
    ):
        mock_geo.return_value.geocode.side_effect = [
            GeoPoint('Origin', 41.88, -87.63),
            GeoPoint('Dest', 41.26, -95.93),
        ]
        mock_router.return_value.get_alternative_routes.return_value = [
            RawRoute(0, 'Route 1 — Primary Corridor', 460.0, 450.0, [[-87.63, 41.88], [-95.93, 41.26]]),
        ]
        dep = datetime.now(timezone.utc) + timedelta(hours=1)
        mock_weather.return_value.get_hourly_forecasts_batch.side_effect = (
            lambda coords, _dt: {
                c: [{
                    'forecast_available': True,
                    'forecast_timestamp': (dep + timedelta(hours=h)).strftime('%Y-%m-%dT%H:00:00Z'),
                    'time_utc': (dep + timedelta(hours=h)).strftime('%Y-%m-%dT%H:00:00Z'),
                    'temp_f': 50.0, 'precip_in': 0.0, 'rain_in_per_hr': 0.0,
                    'snow_in': 0.0, 'snow_in_per_hr': 0.0, 'wmo_code': 0,
                    'condition': 'Clear Sky', 'wind_mph': 8.0, 'gusts_mph': 12.0,
                    'visibility_mi': 10.0,
                } for h in range(55)]
                for c in coords
            }
        )

        resp = self.client.post(
            reverse('routes-calculate'),
            {
                'origin': '41.88, -87.63',
                'destination': '41.26, -95.93',
                'departure_datetime': dep.isoformat(),
                'load_weight': 35000,
                'checkpoint_interval': 50,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(resp.data['alternative_routes_count'], 1)
        self.assertIn('Only 1 genuinely distinct', resp.data['route_availability_message'])

    @patch('routing.services.get_routing_provider')
    @patch('routing.services.get_geocoding_provider')
    def test_empty_routes_returned_by_provider_returns_400(self, mock_geo, mock_router):
        mock_geo.return_value.geocode.side_effect = [
            GeoPoint('Origin', 41.88, -87.63),
            GeoPoint('Dest', 41.26, -95.93),
        ]
        mock_router.return_value.get_alternative_routes.return_value = []
        dep = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
        resp = self.client.post(
            reverse('routes-calculate'),
            {
                'origin': '41.88, -87.63',
                'destination': '41.26, -95.93',
                'departure_datetime': dep,
                'load_weight': 35000,
                'checkpoint_interval': 25,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('detail', resp.data)


class NominatimGeocodingProviderTests(TestCase):
    def setUp(self):
        self.provider = NominatimGeocodingProvider()

    @patch('routing.providers.requests.get')
    def test_search_success_returns_geopoints(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'application/json; charset=utf-8'}
        mock_resp.text = '[{"display_name": "Chicago, Cook County, Illinois, United States", "lat": "41.8755616", "lon": "-87.6244212"}]'
        mock_resp.json.return_value = [
            {
                'display_name': 'Chicago, Cook County, Illinois, United States',
                'lat': '41.8755616',
                'lon': '-87.6244212',
            }
        ]
        mock_get.return_value = mock_resp

        results = self.provider.search('Chicago, IL', limit=1)
        self.assertEqual(len(results), 1)
        self.assertAlmostEqual(results[0].latitude, 41.8755616)
        self.assertAlmostEqual(results[0].longitude, -87.6244212)

    @patch('routing.providers.requests.get')
    def test_search_empty_body_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'application/json'}
        mock_resp.text = '   \n  '
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('empty response', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_html_or_invalid_json_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'text/html; charset=utf-8'}
        mock_resp.text = '\n<html><body>Blocked</body></html>'
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('unexpected response format', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_json_decode_error_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.headers = {'Content-Type': 'application/json'}
        mock_resp.text = '\nnot-json'
        mock_resp.json.side_effect = requests.exceptions.JSONDecodeError(
            'Expecting value', '\nnot-json', 1
        )
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('invalid data', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_rate_limit_429_raises_friendly_error(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 429
        mock_resp.headers = {'Content-Type': 'text/plain'}
        mock_resp.text = 'Too Many Requests'
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('rate limit', str(ctx.exception).lower())

    @patch('routing.providers.requests.get')
    def test_search_http_error_and_timeout(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 503
        mock_resp.headers = {'Content-Type': 'text/html'}
        mock_resp.text = 'Service Unavailable'
        mock_get.return_value = mock_resp

        with self.assertRaises(RoutingProviderError) as ctx:
            self.provider.search('Chicago, IL')
        self.assertIn('HTTP 503', str(ctx.exception))

        mock_get.side_effect = requests.Timeout('timed out')
        with self.assertRaises(RoutingProviderError) as ctx2:
            self.provider.search('Chicago, IL')
        self.assertIn('timed out', str(ctx2.exception).lower())
