import uuid
from django.db import models


class Trip(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    origin_input = models.CharField(max_length=255)
    origin_lat = models.FloatField()
    origin_lon = models.FloatField()
    destination_input = models.CharField(max_length=255)
    destination_lat = models.FloatField()
    destination_lon = models.FloatField()
    departure_datetime = models.DateTimeField()
    load_weight = models.PositiveIntegerField()
    estimated_gvw_lbs = models.PositiveIntegerField()
    load_weight_category = models.CharField(max_length=60)
    checkpoint_interval = models.PositiveSmallIntegerField()
    recommended_route_index = models.PositiveSmallIntegerField(null=True, blank=True)
    recommendation_status = models.CharField(max_length=40, default='RECOMMENDED_SAFE')
    recommendation_summary = models.TextField(blank=True)
    recommendation_details = models.JSONField(default=dict)
    route_availability_message = models.CharField(max_length=255, blank=True)
    routing_provider = models.CharField(max_length=50, default='osrm')
    weather_provider = models.CharField(max_length=50, default='open_meteo')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.origin_input} -> {self.destination_input} ({self.load_weight} lbs)"


class RouteOption(models.Model):
    trip = models.ForeignKey(Trip, related_name='routes', on_delete=models.CASCADE)
    route_index = models.PositiveSmallIntegerField()
    name = models.CharField(max_length=120)
    is_recommended = models.BooleanField(default=False)
    is_unsafe_no_travel = models.BooleanField(default=False)
    total_distance_miles = models.FloatField()
    total_duration_minutes = models.FloatField()
    estimated_arrival_time = models.DateTimeField()
    weighted_risk_miles = models.FloatField()
    exposed_risk_miles = models.FloatField()
    average_risk_score = models.FloatField(default=0.0)
    risk_breakdown_miles = models.JSONField()
    risk_percentages = models.JSONField(default=dict)
    composite_score = models.FloatField()
    geometry_geojson = models.JSONField()

    class Meta:
        ordering = ['route_index']

    def __str__(self):
        return f"{self.trip_id} | {self.name}"


class TripCheckpoint(models.Model):
    route = models.ForeignKey(
        RouteOption, related_name='checkpoints', on_delete=models.CASCADE
    )
    sequence_index = models.PositiveIntegerField()
    mile_marker = models.FloatField()
    segment_miles = models.FloatField()
    latitude = models.FloatField()
    longitude = models.FloatField()
    estimated_arrival_time = models.DateTimeField()
    eta_hour_offset = models.PositiveSmallIntegerField(default=0)
    eta_weather = models.JSONField()
    base_risk_tier = models.CharField(max_length=20)
    final_risk_tier = models.CharField(max_length=20)
    risk_score = models.FloatField()
    individual_risks = models.JSONField(default=dict)
    applied_weight_rules = models.JSONField(default=list)
    hourly_forecast_48h = models.JSONField(default=list)

    class Meta:
        ordering = ['sequence_index']

    def __str__(self):
        return f"Route {self.route_id} @ {self.mile_marker} mi ({self.final_risk_tier})"
