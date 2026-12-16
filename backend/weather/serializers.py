from datetime import datetime, timedelta, timezone
from django.utils import timezone as dj_timezone
from rest_framework import serializers


class WeatherForecastQuerySerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90.0, max_value=90.0)
    lon = serializers.FloatField(min_value=-180.0, max_value=180.0)
    forecast_time = serializers.DateTimeField(required=False)

    def validate_forecast_time(self, value: datetime) -> datetime:
        if dj_timezone.is_naive(value):
            value = value.replace(tzinfo=timezone.utc)
        now = dj_timezone.now()
        if value < now - timedelta(hours=24):
            raise serializers.ValidationError(
                'forecast_time cannot be more than 24 hours in the past.'
            )
        if value > now + timedelta(days=7):
            raise serializers.ValidationError(
                'forecast_time must be within the 7-day forecast horizon.'
            )
        return value
