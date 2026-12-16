from django.conf import settings
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Trip
from .serializers import TripSerializer


class HealthCheckView(APIView):
    """GET /api/health/"""

    def get(self, request):
        return Response({
            'status': 'ok',
            'geocoding_provider': getattr(settings, 'GEOCODING_PROVIDER', 'nominatim'),
            'routing_provider': getattr(settings, 'ROUTING_PROVIDER', 'osrm'),
            'weather_provider': getattr(settings, 'WEATHER_PROVIDER', 'open_meteo'),
        })


class TripListView(APIView):
    """GET /api/trips/"""

    def get(self, request):
        raw_limit = request.query_params.get('limit')
        if raw_limit is not None:
            try:
                limit = int(raw_limit)
            except (TypeError, ValueError):
                return Response(
                    {'limit': ['A valid integer between 1 and 50 is required.']},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if limit < 1 or limit > 50:
                return Response(
                    {'limit': ['Limit must be between 1 and 50.']},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            limit = 15

        trips = Trip.objects.prefetch_related('routes__checkpoints')[:limit]
        serializer = TripSerializer(trips, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class TripDetailView(APIView):
    """GET /api/trips/<uuid:trip_id>/"""

    def get(self, request, trip_id):
        trip = get_object_or_404(
            Trip.objects.prefetch_related('routes__checkpoints'),
            pk=trip_id,
        )
        serializer = TripSerializer(trip)
        return Response(serializer.data, status=status.HTTP_200_OK)
