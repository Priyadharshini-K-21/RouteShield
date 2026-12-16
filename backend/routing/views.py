from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from trips.serializers import TripSerializer
from trips.services import calculate_and_save_trip
from weather.exceptions import WeatherProviderError
from .exceptions import InvalidLocationError, RoutingProviderError
from .providers import get_geocoding_provider
from .serializers import RouteCalculateRequestSerializer


class RouteCalculateView(APIView):
    """POST /api/routes/calculate/"""

    def post(self, request):
        serializer = RouteCalculateRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            trip = calculate_and_save_trip(
                origin_input=data['origin'],
                destination_input=data['destination'],
                departure_datetime=data['departure_datetime'],
                load_weight=data['load_weight'],
                checkpoint_interval=data['checkpoint_interval'],
            )
        except InvalidLocationError as exc:
            return Response(
                {'detail': str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except (RoutingProviderError, WeatherProviderError) as exc:
            return Response(
                {'detail': str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        out = TripSerializer(trip)
        return Response(out.data, status=status.HTTP_201_CREATED)


class GeocodeSearchView(APIView):
    """GET /api/geocode/search/?q=..."""

    def get(self, request):
        query = (request.query_params.get('q') or '').strip()
        if len(query) < 2:
            return Response([], status=status.HTTP_200_OK)

        try:
            results = get_geocoding_provider().search(query, limit=6)
        except RoutingProviderError as exc:
            return Response(
                {'detail': str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        payload = [
            {
                'display_name': pt.display_name,
                'short_name': ', '.join(pt.display_name.split(',')[:2]).strip(),
                'lat': pt.latitude,
                'lon': pt.longitude,
            }
            for pt in results
        ]
        return Response(payload, status=status.HTTP_200_OK)
