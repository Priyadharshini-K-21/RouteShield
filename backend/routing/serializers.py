from datetime import timedelta, timezone
from django.utils import timezone as dj_timezone
from rest_framework import serializers


class RouteCalculateRequestSerializer(serializers.Serializer):
    origin = serializers.CharField(max_length=255, trim_whitespace=True)
    destination = serializers.CharField(max_length=255, trim_whitespace=True)
    departure_datetime = serializers.DateTimeField()
    load_weight = serializers.IntegerField(min_value=0, max_value=120000)
    checkpoint_interval = serializers.ChoiceField(choices=[10, 25, 50])

    def to_internal_value(self, data):
        # Accept canonical Prompt 3 field names as well as legacy alias names cleanly
        if isinstance(data, dict):
            normalized = dict(data)
            if 'departure_datetime' not in normalized and 'departure_time' in normalized:
                normalized['departure_datetime'] = normalized['departure_time']
            if 'load_weight' not in normalized and 'load_weight_lbs' in normalized:
                normalized['load_weight'] = normalized['load_weight_lbs']
            if 'checkpoint_interval' not in normalized and 'checkpoint_interval_miles' in normalized:
                normalized['checkpoint_interval'] = normalized['checkpoint_interval_miles']
            data = normalized
        return super().to_internal_value(data)

    def validate(self, attrs):
        if attrs['origin'].lower() == attrs['destination'].lower():
            raise serializers.ValidationError({
                'destination': 'Destination must be different from Origin.'
            })

        now = dj_timezone.now()
        dep = attrs['departure_datetime']
        if dj_timezone.is_naive(dep):
            dep = dj_timezone.make_aware(dep, timezone.utc)
            attrs['departure_datetime'] = dep

        if dep < now - timedelta(minutes=15):
            raise serializers.ValidationError({
                'departure_datetime': 'Departure datetime cannot be more than 15 minutes in the past.'
            })
        if dep > now + timedelta(days=7):
            raise serializers.ValidationError({
                'departure_datetime': 'Departure datetime must be within the 7-day forecast window.'
            })
        return attrs
