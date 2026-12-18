from abc import ABC, abstractmethod
from dataclasses import dataclass
import logging
import math
import re
from typing import List, Tuple
import requests
from django.conf import settings
from .exceptions import InvalidLocationError, RoutingProviderError
from .models import GeocodeCache

logger = logging.getLogger(__name__)

COORD_PATTERN = re.compile(r'^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$')
METERS_TO_MILES = 0.000621371
TRUCK_MAX_AVG_MPH = 63.0


@dataclass
class GeoPoint:
    display_name: str
    latitude: float
    longitude: float


@dataclass
class RawRoute:
    route_index: int
    name: str
    distance_miles: float
    duration_minutes: float
    coordinates_lon_lat: List[List[float]]


class GeocodingProvider(ABC):
    @abstractmethod
    def geocode(self, query: str) -> GeoPoint:
        raise NotImplementedError

    @abstractmethod
    def search(self, query: str, limit: int = 5) -> List[GeoPoint]:
        raise NotImplementedError


class NominatimGeocodingProvider(GeocodingProvider):
    BASE_URL = 'https://nominatim.openstreetmap.org/search'

    def _headers(self) -> dict:
        return {
            'User-Agent': getattr(
                settings,
                'NOMINATIM_USER_AGENT',
                'RouteShield-WeatherAwareTruckRouting/1.0',
            ),
            'Accept': 'application/json',
        }

    def geocode(self, query: str) -> GeoPoint:
        trimmed = (query or '').strip()
        if not trimmed:
            raise InvalidLocationError('Location query cannot be empty.')

        coord_match = COORD_PATTERN.match(trimmed)
        if coord_match:
            lat = float(coord_match.group(1))
            lon = float(coord_match.group(2))
            if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
                raise InvalidLocationError(
                    f'Coordinates "{trimmed}" are out of valid bounds (lat -90..90, lon -180..180).'
                )
            return GeoPoint(
                display_name=f'{lat:.4f}, {lon:.4f}',
                latitude=lat,
                longitude=lon,
            )

        normalized = trimmed.lower()
        cached = GeocodeCache.objects.filter(query_normalized=normalized).first()
        if cached:
            return GeoPoint(
                display_name=cached.display_name,
                latitude=cached.latitude,
                longitude=cached.longitude,
            )

        results = self.search(trimmed, limit=1)
        if not results:
            raise InvalidLocationError(
                f'Could not find location "{trimmed}". Provide a valid city/address or lat,lon.'
            )

        best = results[0]
        GeocodeCache.objects.update_or_create(
            query_normalized=normalized,
            defaults={
                'display_name': best.display_name,
                'latitude': best.latitude,
                'longitude': best.longitude,
                'provider': 'nominatim',
            },
        )
        return best

    def search(self, query: str, limit: int = 5) -> List[GeoPoint]:
        trimmed = (query or '').strip()
        if not trimmed:
            return []

        try:
            resp = requests.get(
                self.BASE_URL,
                params={
                    'q': trimmed,
                    'format': 'jsonv2',
                    'limit': limit,
                    'addressdetails': 1,
                },
                headers=self._headers(),
                timeout=10,
            )
        except requests.Timeout as exc:
            logger.warning('Nominatim geocoding request timed out for query=%r', trimmed)
            raise RoutingProviderError(
                'Geocoding service timed out. Please try again in a moment.'
            ) from exc
        except requests.RequestException as exc:
            logger.warning('Nominatim geocoding network error for query=%r: %s', trimmed, exc)
            raise RoutingProviderError(
                'Unable to reach the geocoding service. Please try again shortly.'
            ) from exc

        content_type = (resp.headers.get('Content-Type') or '').lower()
        body_text = (resp.text or '').strip()
        snippet = body_text[:200].replace('\n', ' ')

        if resp.status_code == 429:
            logger.warning(
                'Nominatim rate limit hit (HTTP 429) content_type=%r body=%r',
                content_type,
                snippet,
            )
            raise RoutingProviderError(
                'Geocoding service rate limit reached. Please wait a moment and try again.'
            )

        if resp.status_code >= 400:
            logger.warning(
                'Nominatim HTTP error status=%s content_type=%r body=%r',
                resp.status_code,
                content_type,
                snippet,
            )
            raise RoutingProviderError(
                f'Geocoding service returned an error (HTTP {resp.status_code}). Please try again.'
            )

        if not body_text:
            logger.warning(
                'Nominatim returned empty response body status=%s content_type=%r',
                resp.status_code,
                content_type,
            )
            raise RoutingProviderError(
                'Geocoding service returned an empty response. Please try again.'
            )

        if content_type and 'json' not in content_type:
            logger.warning(
                'Nominatim returned non-JSON content_type=%r status=%s body=%r',
                content_type,
                resp.status_code,
                snippet,
            )
            raise RoutingProviderError(
                'Geocoding service returned an unexpected response format. Please try again.'
            )

        try:
            data = resp.json()
        except ValueError as exc:
            logger.warning(
                'Nominatim invalid JSON status=%s content_type=%r body=%r err=%s',
                resp.status_code,
                content_type,
                snippet,
                exc,
            )
            raise RoutingProviderError(
                'Geocoding service returned invalid data. Please try again.'
            ) from exc

        if not isinstance(data, list):
            logger.warning(
                'Nominatim JSON payload was not a list type=%s body=%r',
                type(data).__name__,
                snippet,
            )
            raise RoutingProviderError(
                'Geocoding service returned an unexpected data structure. Please try again.'
            )

        points: List[GeoPoint] = []
        for item in data:
            try:
                points.append(
                    GeoPoint(
                        display_name=item.get('display_name', trimmed),
                        latitude=float(item['lat']),
                        longitude=float(item['lon']),
                    )
                )
            except (KeyError, TypeError, ValueError):
                continue
        return points


def _adjust_truck_duration_minutes(distance_miles: float, raw_minutes: float) -> float:
    if distance_miles <= 0 or raw_minutes <= 0:
        return max(1.0, raw_minutes)
    min_truck_minutes = (distance_miles / TRUCK_MAX_AVG_MPH) * 60.0
    return round(max(raw_minutes, min_truck_minutes), 1)


def _route_label(osrm_route: dict, idx: int) -> str:
    legs = osrm_route.get('legs') or []
    summaries = [
        leg.get('summary', '').strip()
        for leg in legs
        if isinstance(leg, dict) and leg.get('summary', '').strip()
    ]
    if summaries:
        joined = ' / '.join(dict.fromkeys(summaries))[:70]
        return f'Route {idx + 1} — via {joined}'
    if idx == 0:
        return 'Route 1 — Primary Corridor'
    if idx == 1:
        return 'Route 2 — Alternate Corridor A'
    return f'Route {idx + 1} — Alternate Corridor B'


class RoutingProvider(ABC):
    @abstractmethod
    def get_alternative_routes(
        self,
        origin: Tuple[float, float],
        destination: Tuple[float, float],
        target_count: int = 3,
    ) -> List[RawRoute]:
        raise NotImplementedError


class OSRMRouteProvider(RoutingProvider):
    def __init__(self, base_url: str | None = None):
        self.base_url = (
            base_url or getattr(settings, 'OSRM_BASE_URL', 'https://router.project-osrm.org')
        ).rstrip('/')

    def _query_osrm(self, coords: List[Tuple[float, float]], alternatives: int = 3) -> dict:
        coord_str = ';'.join(f'{lon:.6f},{lat:.6f}' for lat, lon in coords)
        url = f'{self.base_url}/route/v1/driving/{coord_str}'
        params = {
            'alternatives': alternatives if len(coords) == 2 else 'false',
            'overview': 'full',
            'geometries': 'geojson',
            'steps': 'true',
        }
        try:
            resp = requests.get(url, params=params, timeout=15)
            payload = resp.json() if resp.headers.get('content-type', '').startswith('application/json') else {}
            if resp.status_code == 400 or payload.get('code') in ('NoRoute', 'NoSegment', 'InvalidQuery'):
                raise InvalidLocationError(
                    payload.get('message') or 'No drivable truck route found between the specified locations.'
                )
            resp.raise_for_status()
        except InvalidLocationError:
            raise
        except (requests.RequestException, ValueError) as exc:
            raise RoutingProviderError(f'OSRM routing API error: {exc}') from exc

        if payload.get('code') != 'Ok':
            raise RoutingProviderError(
                payload.get('message') or f"OSRM error code: {payload.get('code')}"
            )
        return payload

    def get_alternative_routes(
        self,
        origin: Tuple[float, float],
        destination: Tuple[float, float],
        target_count: int = 3,
    ) -> List[RawRoute]:
        payload = self._query_osrm([origin, destination], alternatives=target_count)
        raw_routes = list(payload.get('routes') or [])
        if not raw_routes:
            raise InvalidLocationError('No drivable route found between origin and destination.')

        if len(raw_routes) < target_count:
            lat1, lon1 = origin
            lat2, lon2 = destination
            d_lat = lat2 - lat1
            d_lon = lon2 - lon1
            span = math.hypot(d_lat, d_lon)
            if span > 0.2:
                offset = min(1.4, max(0.25, span * 0.16))
                perp_lat = (-d_lon / span) * offset
                perp_lon = (d_lat / span) * offset
                mid_lat = (lat1 + lat2) / 2.0
                mid_lon = (lon1 + lon2) / 2.0

                for sign in (1.0, -1.0, 1.8, -1.8):
                    if len(raw_routes) >= target_count:
                        break
                    via = (mid_lat + perp_lat * sign, mid_lon + perp_lon * sign)
                    try:
                        alt_payload = self._query_osrm([origin, via, destination], alternatives=1)
                        candidate = (alt_payload.get('routes') or [None])[0]
                        if candidate and self._is_distinct(candidate, raw_routes):
                            raw_routes.append(candidate)
                    except (RoutingProviderError, InvalidLocationError):
                        continue

        results: List[RawRoute] = []
        for idx, r in enumerate(raw_routes[:target_count]):
            dist_miles = round(float(r['distance']) * METERS_TO_MILES, 1)
            raw_minutes = float(r['duration']) / 60.0
            truck_minutes = _adjust_truck_duration_minutes(dist_miles, raw_minutes)
            coords = r.get('geometry', {}).get('coordinates') or []
            results.append(
                RawRoute(
                    route_index=idx,
                    name=_route_label(r, idx),
                    distance_miles=dist_miles,
                    duration_minutes=truck_minutes,
                    coordinates_lon_lat=coords,
                )
            )
        return results

    @staticmethod
    def _is_distinct(candidate: dict, existing: List[dict]) -> bool:
        cand_coords = candidate.get('geometry', {}).get('coordinates') or []
        if len(cand_coords) < 3:
            return False

        # Sample interior points along candidate and verify genuine corridor separation
        step = max(1, len(cand_coords) // 10)
        cand_samples = cand_coords[step:-step:step] or [cand_coords[len(cand_coords) // 2]]

        for r in existing:
            r_coords = r.get('geometry', {}).get('coordinates') or []
            if not r_coords:
                continue
            r_step = max(1, len(r_coords) // 15)
            r_samples = r_coords[::r_step]
            divergent = 0
            for lon_c, lat_c in cand_samples:
                min_deg = min(
                    math.hypot(lon_c - lon_r, lat_c - lat_r) for lon_r, lat_r in r_samples
                )
                if min_deg > 0.14:  # ~8-10 miles separation
                    divergent += 1
            if divergent < max(1, len(cand_samples) // 4):
                return False
        return True


class GraphHopperRouteProvider(RoutingProvider):
    BASE_URL = 'https://graphhopper.com/api/1/route'

    def __init__(self, api_key: str):
        if not api_key:
            raise RoutingProviderError(
                'GRAPHHOPPER_API_KEY is required when ROUTING_PROVIDER=graphhopper.'
            )
        self.api_key = api_key

    def get_alternative_routes(
        self,
        origin: Tuple[float, float],
        destination: Tuple[float, float],
        target_count: int = 3,
    ) -> List[RawRoute]:
        params = [
            ('point', f'{origin[0]},{origin[1]}'),
            ('point', f'{destination[0]},{destination[1]}'),
            ('profile', 'car'),
            ('algorithm', 'alternative_route'),
            ('alternative_route.max_paths', str(target_count)),
            ('points_encoded', 'false'),
            ('key', self.api_key),
        ]
        try:
            resp = requests.get(self.BASE_URL, params=params, timeout=15)
            resp.raise_for_status()
            payload = resp.json()
        except requests.RequestException as exc:
            raise RoutingProviderError(f'GraphHopper routing error: {exc}') from exc

        paths = payload.get('paths') or []
        results: List[RawRoute] = []
        for idx, p in enumerate(paths[:target_count]):
            dist_miles = round(float(p['distance']) * METERS_TO_MILES, 1)
            raw_minutes = float(p['time']) / 60000.0
            results.append(
                RawRoute(
                    route_index=idx,
                    name=f'Route {idx + 1} — GraphHopper Corridor',
                    distance_miles=dist_miles,
                    duration_minutes=_adjust_truck_duration_minutes(dist_miles, raw_minutes),
                    coordinates_lon_lat=p.get('points', {}).get('coordinates', []),
                )
            )
        return results


def get_geocoding_provider() -> GeocodingProvider:
    return NominatimGeocodingProvider()


def get_routing_provider() -> RoutingProvider:
    provider_name = getattr(settings, 'ROUTING_PROVIDER', 'osrm').lower()
    if provider_name == 'graphhopper':
        return GraphHopperRouteProvider(getattr(settings, 'GRAPHHOPPER_API_KEY', ''))
    return OSRMRouteProvider()
