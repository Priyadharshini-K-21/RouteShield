from datetime import datetime
from typing import Dict, List, Tuple
from django.conf import settings
from django.db import transaction
from risk_analysis.services import (
    aggregate_route_risk_miles,
    build_48h_slider_series,
    classify_load_weight,
    evaluate_checkpoint_risk,
    recommend_safest_route,
)
from routing.services import (
    calculate_eta,
    generate_alternative_routes,
    geocode_address,
    sample_route_checkpoints,
)
from weather.providers import get_weather_provider
from weather.services import match_weather_for_timestamp
from .models import RouteOption, Trip, TripCheckpoint


@transaction.atomic
def calculate_and_save_trip(
    origin_input: str,
    destination_input: str,
    departure_datetime: datetime,
    load_weight: int,
    checkpoint_interval: int,
) -> Trip:
    weather_provider = get_weather_provider()

    orig_geo = geocode_address(origin_input)
    dest_geo = geocode_address(destination_input)

    raw_routes, availability_message = generate_alternative_routes(
        (orig_geo.latitude, orig_geo.longitude),
        (dest_geo.latitude, dest_geo.longitude),
        target_count=3,
    )

    sampled_by_route = []
    all_coords: List[Tuple[float, float]] = []
    for rr in raw_routes:
        sampled = sample_route_checkpoints(
            coordinates_lon_lat=rr.coordinates_lon_lat,
            total_distance_miles=rr.distance_miles,
            total_duration_minutes=rr.duration_minutes,
            departure_datetime=departure_datetime,
            interval_miles=checkpoint_interval,
        )
        sampled_by_route.append((rr, sampled))
        for cp in sampled:
            all_coords.append((cp.latitude, cp.longitude))

    weather_by_coord: Dict[Tuple[float, float], List[dict]] = (
        weather_provider.get_hourly_forecasts_batch(all_coords, departure_datetime)
        if all_coords
        else {}
    )

    routes_payload = []
    for rr, sampled in sampled_by_route:
        cp_payloads = []
        for cp in sampled:
            hourly = weather_by_coord.get((cp.latitude, cp.longitude), [])
            eta_weather = match_weather_for_timestamp(hourly, cp.estimated_arrival_time)
            risk_eval = evaluate_checkpoint_risk(eta_weather, load_weight)
            slider_series = build_48h_slider_series(
                hourly,
                departure_datetime,
                load_weight,
                match_weather_for_timestamp,
            )

            cp_payloads.append({
                'sequence_index': cp.sequence_index,
                'mile_marker': cp.mile_marker,
                'segment_miles': cp.segment_miles,
                'latitude': cp.latitude,
                'longitude': cp.longitude,
                'estimated_arrival_time': cp.estimated_arrival_time,
                'eta_hour_offset': cp.eta_hour_offset,
                'eta_weather': eta_weather,
                'individual_risks': {
                    'wind_risk': risk_eval['wind_risk'],
                    'rainfall_risk': risk_eval['rainfall_risk'],
                    'snowfall_risk': risk_eval['snowfall_risk'],
                    'load_weight_rule_risk': risk_eval['load_weight_rule_risk'],
                    'overall_risk': risk_eval['final_risk_tier'],
                },
                'base_risk_tier': risk_eval['base_risk_tier'],
                'final_risk_tier': risk_eval['final_risk_tier'],
                'risk_score': risk_eval['risk_score'],
                'applied_weight_rules': risk_eval['applied_weight_rules'],
                'hourly_forecast_48h': slider_series,
            })

        metrics = aggregate_route_risk_miles(
            cp_payloads, total_distance_miles=rr.distance_miles
        )
        eta_dt = calculate_eta(departure_datetime, rr.duration_minutes)

        routes_payload.append({
            'route_index': rr.route_index,
            'name': rr.name,
            'total_distance_miles': rr.distance_miles,
            'total_duration_minutes': rr.duration_minutes,
            'estimated_arrival_time': eta_dt,
            'weighted_risk_miles': metrics['weighted_risk_miles'],
            'exposed_risk_miles': metrics['exposed_risk_miles'],
            'average_risk_score': metrics['average_risk_score'],
            'risk_breakdown_miles': metrics['risk_breakdown_miles'],
            'risk_percentages': metrics['risk_percentages'],
            'geometry_geojson': {
                'type': 'LineString',
                'coordinates': rr.coordinates_lon_lat,
            },
            'checkpoints': cp_payloads,
        })

    rec_idx, rec_summary, rec_details = recommend_safest_route(routes_payload)
    weight_cat, est_gvw, _ = classify_load_weight(load_weight)

    trip = Trip.objects.create(
        origin_input=origin_input,
        origin_lat=orig_geo.latitude,
        origin_lon=orig_geo.longitude,
        destination_input=destination_input,
        destination_lat=dest_geo.latitude,
        destination_lon=dest_geo.longitude,
        departure_datetime=departure_datetime,
        load_weight=load_weight,
        estimated_gvw_lbs=est_gvw,
        load_weight_category=weight_cat,
        checkpoint_interval=checkpoint_interval,
        recommended_route_index=rec_idx,
        recommendation_status=rec_details.get('recommendation_status', 'RECOMMENDED_SAFE'),
        recommendation_summary=rec_summary,
        recommendation_details=rec_details,
        route_availability_message=availability_message,
        routing_provider=getattr(settings, 'ROUTING_PROVIDER', 'osrm'),
        weather_provider=getattr(settings, 'WEATHER_PROVIDER', 'open_meteo'),
    )

    saved_routes_by_index = {}
    for r_data in routes_payload:
        route_obj = RouteOption.objects.create(
            trip=trip,
            route_index=r_data['route_index'],
            name=r_data['name'],
            is_recommended=r_data['is_recommended'],
            is_unsafe_no_travel=r_data.get('is_unsafe_no_travel', False),
            total_distance_miles=r_data['total_distance_miles'],
            total_duration_minutes=r_data['total_duration_minutes'],
            estimated_arrival_time=r_data['estimated_arrival_time'],
            weighted_risk_miles=r_data['weighted_risk_miles'],
            exposed_risk_miles=r_data['exposed_risk_miles'],
            average_risk_score=r_data['average_risk_score'],
            risk_breakdown_miles=r_data['risk_breakdown_miles'],
            risk_percentages=r_data['risk_percentages'],
            composite_score=r_data['composite_score'],
            geometry_geojson=r_data['geometry_geojson'],
        )
        saved_routes_by_index[r_data['route_index']] = route_obj
        TripCheckpoint.objects.bulk_create([
            TripCheckpoint(
                route=route_obj,
                sequence_index=cp['sequence_index'],
                mile_marker=cp['mile_marker'],
                segment_miles=cp['segment_miles'],
                latitude=cp['latitude'],
                longitude=cp['longitude'],
                estimated_arrival_time=cp['estimated_arrival_time'],
                eta_hour_offset=cp['eta_hour_offset'],
                eta_weather=cp['eta_weather'],
                individual_risks=cp['individual_risks'],
                base_risk_tier=cp['base_risk_tier'],
                final_risk_tier=cp['final_risk_tier'],
                risk_score=cp['risk_score'],
                applied_weight_rules=cp['applied_weight_rules'],
                hourly_forecast_48h=cp['hourly_forecast_48h'],
            )
            for cp in r_data['checkpoints']
        ])

    # Attach exact persisted route IDs to recommendation_details
    if rec_idx is not None and rec_idx in saved_routes_by_index:
        rec_obj = saved_routes_by_index[rec_idx]
        rec_details['recommended_route_id'] = f'{trip.id}-r{rec_obj.route_index + 1}'
        rec_details['recommended_route_db_id'] = rec_obj.id
    for comp in rec_details.get('comparisons', []):
        comp_obj = saved_routes_by_index.get(comp['route_index'])
        if comp_obj:
            comp['route_id'] = f'{trip.id}-r{comp_obj.route_index + 1}'
            comp['id'] = comp_obj.id
    trip.recommendation_details = rec_details
    trip.save(update_fields=['recommendation_details'])

    return Trip.objects.prefetch_related('routes__checkpoints').get(pk=trip.pk)
