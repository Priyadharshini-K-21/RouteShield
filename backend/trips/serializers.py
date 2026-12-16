from rest_framework import serializers
from .models import RouteOption, Trip, TripCheckpoint


class TripCheckpointSerializer(serializers.ModelSerializer):
    class Meta:
        model = TripCheckpoint
        fields = [
            'sequence_index',
            'mile_marker',
            'segment_miles',
            'latitude',
            'longitude',
            'estimated_arrival_time',
            'eta_hour_offset',
            'eta_weather',
            'individual_risks',
            'base_risk_tier',
            'final_risk_tier',
            'risk_score',
            'applied_weight_rules',
            'hourly_forecast_48h',
        ]


class RouteOptionSerializer(serializers.ModelSerializer):
    route_id = serializers.SerializerMethodField()
    departure_time = serializers.DateTimeField(
        source='trip.departure_datetime', read_only=True
    )
    low_risk_miles = serializers.SerializerMethodField()
    moderate_risk_miles = serializers.SerializerMethodField()
    high_risk_miles = serializers.SerializerMethodField()
    severe_risk_miles = serializers.SerializerMethodField()
    no_travel_miles = serializers.SerializerMethodField()
    checkpoints = TripCheckpointSerializer(many=True, read_only=True)

    class Meta:
        model = RouteOption
        fields = [
            'id',
            'route_id',
            'route_index',
            'name',
            'is_recommended',
            'is_unsafe_no_travel',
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
            'weighted_risk_miles',
            'exposed_risk_miles',
            'risk_breakdown_miles',
            'composite_score',
            'geometry_geojson',
            'checkpoints',
        ]

    def get_route_id(self, obj):
        return f'{obj.trip_id}-r{obj.route_index + 1}'

    def get_low_risk_miles(self, obj):
        return (obj.risk_breakdown_miles or {}).get('low', 0.0)

    def get_moderate_risk_miles(self, obj):
        return (obj.risk_breakdown_miles or {}).get('moderate', 0.0)

    def get_high_risk_miles(self, obj):
        return (obj.risk_breakdown_miles or {}).get('high', 0.0)

    def get_severe_risk_miles(self, obj):
        return (obj.risk_breakdown_miles or {}).get('severe', 0.0)

    def get_no_travel_miles(self, obj):
        return (obj.risk_breakdown_miles or {}).get('no_travel', 0.0)


class TripSerializer(serializers.ModelSerializer):
    routes = RouteOptionSerializer(many=True, read_only=True)
    recommended_route = serializers.SerializerMethodField()
    alternative_routes_count = serializers.SerializerMethodField()
    departure_time = serializers.DateTimeField(source='departure_datetime', read_only=True)
    load_weight_lbs = serializers.IntegerField(source='load_weight', read_only=True)
    checkpoint_interval_miles = serializers.IntegerField(
        source='checkpoint_interval', read_only=True
    )

    class Meta:
        model = Trip
        fields = [
            'id',
            'origin_input',
            'origin_lat',
            'origin_lon',
            'destination_input',
            'destination_lat',
            'destination_lon',
            'departure_datetime',
            'departure_time',
            'load_weight',
            'load_weight_lbs',
            'estimated_gvw_lbs',
            'load_weight_category',
            'checkpoint_interval',
            'checkpoint_interval_miles',
            'recommended_route_index',
            'recommended_route',
            'recommendation_status',
            'recommendation_summary',
            'recommendation_details',
            'alternative_routes_count',
            'route_availability_message',
            'routing_provider',
            'weather_provider',
            'created_at',
            'routes',
        ]

    def get_alternative_routes_count(self, obj):
        return obj.routes.count()

    def get_recommended_route(self, obj):
        rec = next((r for r in obj.routes.all() if r.is_recommended), None)
        if not rec:
            return None
        return {
            'id': rec.id,
            'route_id': f'{obj.id}-r{rec.route_index + 1}',
            'route_index': rec.route_index,
            'name': rec.name,
            'total_distance_miles': rec.total_distance_miles,
            'total_duration_minutes': rec.total_duration_minutes,
            'departure_time': obj.departure_datetime,
            'estimated_arrival_time': rec.estimated_arrival_time,
            'average_risk_score': rec.average_risk_score,
            'risk_percentages': rec.risk_percentages,
            'weighted_risk_miles': rec.weighted_risk_miles,
            'exposed_risk_miles': rec.exposed_risk_miles,
            'risk_breakdown_miles': rec.risk_breakdown_miles,
        }
