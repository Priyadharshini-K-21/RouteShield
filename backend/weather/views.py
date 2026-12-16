from django.utils import timezone as dj_timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from .exceptions import WeatherProviderError
from .serializers import WeatherForecastQuerySerializer
from .services import get_checkpoint_forecast


class WeatherForecastView(APIView):
    """GET /api/weather/forecast/?lat=...&lon=...&forecast_time=..."""

    def get(self, request):
        raw_params = {
            'lat': request.query_params.get('lat', request.query_params.get('latitude')),
            'lon': request.query_params.get('lon', request.query_params.get('longitude')),
        }
        forecast_time_param = request.query_params.get(
            'forecast_time',
            request.query_params.get('datetime', request.query_params.get('time')),
        )
        if forecast_time_param:
            raw_params['forecast_time'] = forecast_time_param

        serializer = WeatherForecastQuerySerializer(data=raw_params)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        target_dt = validated.get('forecast_time') or dj_timezone.now()

        try:
            payload = get_checkpoint_forecast(
                latitude=validated['lat'],
                longitude=validated['lon'],
                requested_time=target_dt,
            )
        except WeatherProviderError as exc:
            return Response(
                {'detail': str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(payload, status=status.HTTP_200_OK)
