import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from routing.providers import GeoPoint, RawRoute
from trips.models import Trip
from trips.services import calculate_and_save_trip


class TripsApiAndPersistenceTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_health_endpoint_returns_providers(self):
        resp = self.client.get(reverse('health-check'))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['status'], 'ok')
        self.assertIn('routing_provider', resp.data)
        self.assertIn('weather_provider', resp.data)
        self.assertIn('geocoding_provider', resp.data)

    def test_trip_list_invalid_limit_returns_400(self):
        resp_alpha = self.client.get(reverse('trip-list'), {'limit': 'abc'})
        self.assertEqual(resp_alpha.status_code, 400)
        resp_neg = self.client.get(reverse('trip-list'), {'limit': '0'})
        self.assertEqual(resp_neg.status_code, 400)
        resp_over = self.client.get(reverse('trip-list'), {'limit': '100'})
        self.assertEqual(resp_over.status_code, 400)

    def test_trip_detail_unknown_uuid_returns_404(self):
        resp = self.client.get(reverse('trip-detail', kwargs={'trip_id': uuid.uuid4()}))
        self.assertEqual(resp.status_code, 404)

    @patch('trips.services.get_weather_provider')
    @patch('routing.services.get_routing_provider')
    @patch('routing.services.get_geocoding_provider')
    def test_all_no_travel_trip_persists_no_safe_route_status(
        self, mock_geo, mock_router, mock_weather
    ):
        mock_geo.return_value.geocode.side_effect = [
            GeoPoint('Chicago, IL', 41.88, -87.63),
            GeoPoint('Omaha, NE', 41.26, -95.93),
        ]
        mock_router.return_value.get_alternative_routes.return_value = [
            RawRoute(0, 'Route 1', 460.0, 450.0, [[-87.63, 41.88], [-91.5, 41.6], [-95.93, 41.26]]),
            RawRoute(1, 'Route 2', 480.0, 470.0, [[-87.63, 41.88], [-91.5, 40.3], [-95.93, 41.26]]),
        ]

        dep = datetime.now(timezone.utc) + timedelta(hours=1)

        def hurricane_batch(coords, start_time_utc):
            hourly = [
                {
                    'forecast_available': True,
                    'forecast_timestamp': (dep + timedelta(hours=h)).strftime('%Y-%m-%dT%H:00:00Z'),
                    'time_utc': (dep + timedelta(hours=h)).strftime('%Y-%m-%dT%H:00:00Z'),
                    'temp_f': 34.0,
                    'precip_in': 0.0,
                    'rain_in_per_hr': 0.0,
                    'snow_in': 0.0,
                    'snow_in_per_hr': 0.0,
                    'wmo_code': 3,
                    'condition': 'Overcast',
                    'wind_mph': 58.0,  # >= 55 mph -> NO TRAVEL for any load
                    'gusts_mph': 72.0,
                    'visibility_mi': 5.0,
                }
                for h in range(55)
            ]
            return {c: hourly for c in coords}

        mock_weather.return_value.get_hourly_forecasts_batch.side_effect = hurricane_batch

        trip = calculate_and_save_trip(
            origin_input='Chicago, IL',
            destination_input='Omaha, NE',
            departure_datetime=dep,
            load_weight=35000,
            checkpoint_interval=50,
        )
        self.assertEqual(Trip.objects.count(), 1)
        self.assertEqual(trip.recommendation_status, 'NO_SAFE_ROUTE')
        self.assertIsNone(trip.recommended_route_index)

        detail_resp = self.client.get(reverse('trip-detail', kwargs={'trip_id': trip.id}))
        self.assertEqual(detail_resp.status_code, 200)
        self.assertEqual(detail_resp.data['recommendation_status'], 'NO_SAFE_ROUTE')
        self.assertIsNone(detail_resp.data['recommended_route'])
        self.assertTrue(all(not r['is_recommended'] for r in detail_resp.data['routes']))
        self.assertTrue(all(r['is_unsafe_no_travel'] for r in detail_resp.data['routes']))
