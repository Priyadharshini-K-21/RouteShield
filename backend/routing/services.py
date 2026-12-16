from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import math
from typing import List, Tuple
from .exceptions import InvalidLocationError
from .providers import (
    GeoPoint,
    RawRoute,
    get_geocoding_provider,
    get_routing_provider,
)

EARTH_RADIUS_MILES = 3958.8


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r_lat1, r_lon1, r_lat2, r_lon2 = map(math.radians, (lat1, lon1, lat2, lon2))
    d_lat = r_lat2 - r_lat1
    d_lon = r_lon2 - r_lon1
    a = (
        math.sin(d_lat / 2.0) ** 2
        + math.cos(r_lat1) * math.cos(r_lat2) * math.sin(d_lon / 2.0) ** 2
    )
    return 2.0 * EARTH_RADIUS_MILES * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def geocode_address(query: str) -> GeoPoint:
    """Reusable geocoding function delegating to configured GeocodingProvider."""
    return get_geocoding_provider().geocode(query)


def calculate_eta(departure_datetime: datetime, duration_minutes: float) -> datetime:
    """Reusable ETA calculation from departure timestamp and driving duration in minutes."""
    dep = (
        departure_datetime.replace(tzinfo=timezone.utc)
        if departure_datetime.tzinfo is None
        else departure_datetime
    )
    return dep + timedelta(minutes=float(duration_minutes))


def _sample_polyline_points(coords: List[List[float]], count: int = 16) -> List[List[float]]:
    if len(coords) <= count:
        return coords
    step = (len(coords) - 1) / float(count - 1)
    return [coords[round(i * step)] for i in range(count)]


def measure_route_divergence_miles(
    coords_a: List[List[float]], coords_b: List[List[float]]
) -> float:
    """
    Returns the fraction (0.0-1.0) of sampled interior points on route A
    that lie more than 8 miles away from the closest sampled point on route B.
    """
    pts_a = _sample_polyline_points(coords_a, 18)[1:-1]
    pts_b = _sample_polyline_points(coords_b, 24)
    if not pts_a or not pts_b:
        return 0.0

    divergent = 0
    for lon_a, lat_a in pts_a:
        min_dist = min(haversine_miles(lat_a, lon_a, lat_b, lon_b) for lon_b, lat_b in pts_b)
        if min_dist > 8.0:
            divergent += 1
    return divergent / len(pts_a)


def generate_alternative_routes(
    origin: Tuple[float, float],
    destination: Tuple[float, float],
    target_count: int = 3,
) -> Tuple[List[RawRoute], str]:
    """
    Reusable route generation function returning up to `target_count` genuinely
    distinct routes plus a human-readable availability message.
    """
    provider = get_routing_provider()
    candidates = provider.get_alternative_routes(origin, destination, target_count=target_count)
    if not candidates:
        raise InvalidLocationError('No drivable route found between origin and destination.')

    distinct_routes: List[RawRoute] = []
    for cand in candidates:
        if not distinct_routes:
            distinct_routes.append(cand)
            continue

        is_genuinely_different = all(
            measure_route_divergence_miles(cand.coordinates_lon_lat, existing.coordinates_lon_lat)
            >= 0.2
            for existing in distinct_routes
        )
        if is_genuinely_different:
            cand.route_index = len(distinct_routes)
            distinct_routes.append(cand)

    if len(distinct_routes) >= target_count:
        message = f'{len(distinct_routes)} distinct alternative routes generated.'
    else:
        message = (
            f'Only {len(distinct_routes)} genuinely distinct driving route(s) '
            f'could be generated on this road network (requested {target_count}).'
        )
    return distinct_routes, message


@dataclass
class SampledCheckpoint:
    sequence_index: int
    mile_marker: float
    segment_miles: float
    latitude: float
    longitude: float
    estimated_arrival_time: datetime
    eta_hour_offset: int


def sample_route_checkpoints(
    coordinates_lon_lat: List[List[float]],
    total_distance_miles: float,
    total_duration_minutes: float,
    departure_datetime: datetime,
    interval_miles: int,
) -> List[SampledCheckpoint]:
    if not coordinates_lon_lat:
        return []

    cum_distances = [0.0]
    for i in range(1, len(coordinates_lon_lat)):
        lon1, lat1 = coordinates_lon_lat[i - 1][:2]
        lon2, lat2 = coordinates_lon_lat[i][:2]
        cum_distances.append(cum_distances[-1] + haversine_miles(lat1, lon1, lat2, lon2))

    poly_total = cum_distances[-1]
    effective_total = total_distance_miles if total_distance_miles > 0 else poly_total
    # Align cumulative Haversine polyline length with routing engine's WGS84 road distance
    # so the final checkpoint lands cleanly on the destination vertex.
    scale = (poly_total / effective_total) if effective_total > 0 and poly_total > 0 else 1.0

    mile_targets: List[float] = []
    m = 0.0
    while m < effective_total:
        mile_targets.append(round(m, 1))
        m += float(interval_miles)
    if not mile_targets or abs(mile_targets[-1] - round(effective_total, 1)) > 0.2:
        mile_targets.append(round(effective_total, 1))
    elif len(mile_targets) == 1:
        mile_targets.append(round(effective_total, 1))

    checkpoints: List[SampledCheckpoint] = []
    seg_idx = 0
    for idx, mile in enumerate(mile_targets):
        poly_target = min(poly_total, mile * scale)
        while seg_idx < len(cum_distances) - 2 and cum_distances[seg_idx + 1] < poly_target:
            seg_idx += 1

        d_start = cum_distances[seg_idx]
        d_end = cum_distances[seg_idx + 1] if seg_idx + 1 < len(cum_distances) else d_start
        lon1, lat1 = coordinates_lon_lat[seg_idx][:2]
        lon2, lat2 = (
            coordinates_lon_lat[seg_idx + 1][:2]
            if seg_idx + 1 < len(coordinates_lon_lat)
            else (lon1, lat1)
        )

        if d_end > d_start:
            frac = max(0.0, min(1.0, (poly_target - d_start) / (d_end - d_start)))
        else:
            frac = 0.0

        lat = round(lat1 + (lat2 - lat1) * frac, 5)
        lon = round(lon1 + (lon2 - lon1) * frac, 5)

        ratio = (mile / effective_total) if effective_total > 0 else 0.0
        elapsed_minutes = total_duration_minutes * ratio
        eta_dt = calculate_eta(departure_datetime, elapsed_minutes)
        eta_hour_offset = min(48, max(0, round(elapsed_minutes / 60.0)))

        next_mile = mile_targets[idx + 1] if idx < len(mile_targets) - 1 else mile
        prev_mile = mile_targets[idx - 1] if idx > 0 else mile

        # Midpoint (Voronoi) segment allocation: each checkpoint represents the road span
        # halfway to its neighbors so origin, interior, and destination checkpoints all carry
        # non-zero segment miles and sum(segment_miles) == effective_total.
        if len(mile_targets) == 1:
            seg_start, seg_end = 0.0, effective_total
        elif idx == 0:
            seg_start, seg_end = 0.0, (mile + next_mile) / 2.0
        elif idx == len(mile_targets) - 1:
            seg_start, seg_end = (prev_mile + mile) / 2.0, effective_total
        else:
            seg_start, seg_end = (prev_mile + mile) / 2.0, (mile + next_mile) / 2.0

        segment_miles = round(max(0.0, seg_end - seg_start), 2)

        checkpoints.append(
            SampledCheckpoint(
                sequence_index=idx,
                mile_marker=mile,
                segment_miles=segment_miles,
                latitude=lat,
                longitude=lon,
                estimated_arrival_time=eta_dt,
                eta_hour_offset=eta_hour_offset,
            )
        )

    return checkpoints
