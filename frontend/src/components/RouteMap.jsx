import React, { useEffect, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet.heat';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import { AlertCircle, Loader2 } from 'lucide-react';
import { RISK_TIERS, getRiskTierConfig } from '../utils/riskUtils';
import CheckpointPopup from './CheckpointPopup';

const ROUTE_COLORS = ['#2563eb', '#7c3aed', '#0284c7'];

function createPinIcon(label, bgColor, borderColor) {
  return L.divIcon({
    className: 'custom-map-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;padding:3px 8px;border-radius:9999px;background:${bgColor};color:#fff;font-size:10px;font-weight:700;letter-spacing:0.04em;border:2px solid ${borderColor};box-shadow:0 2px 8px rgba(15,23,42,0.35);white-space:nowrap;">${label}</div>`,
    iconSize: [68, 24],
    iconAnchor: [34, 12],
  });
}

const ORIGIN_ICON = createPinIcon('ORIGIN', '#0f172a', '#38bdf8');
const DEST_ICON = createPinIcon('DEST', '#065f46', '#34d399');

function FitBoundsHandler({ bounds }) {
  const map = useMap();
  useEffect(() => {
    if (bounds && bounds.length > 0) {
      map.fitBounds(bounds, { padding: [40, 40] });
    }
  }, [map, bounds]);
  return null;
}

function tierToHeatIntensity(tier, score) {
  const key = String(tier || 'LOW').toUpperCase();
  if (key === 'UNAVAILABLE') return null;
  if (key === 'NO TRAVEL') return 1.0;
  if (key === 'SEVERE') return 0.84;
  if (key === 'HIGH') return 0.65;
  if (key === 'MODERATE') return 0.42;
  return Math.max(0.16, Math.min(0.25, (Number(score) || 10) / 100));
}

function CorridorHeatmapLayer({ points, visible }) {
  const map = useMap();

  useEffect(() => {
    if (!visible || !points || points.length === 0 || typeof L.heatLayer !== 'function') {
      return undefined;
    }

    const heatLayer = L.heatLayer(points, {
      radius: 22,
      blur: 18,
      maxZoom: 10,
      minOpacity: 0.22,
      gradient: {
        0.2: '#10b981', // LOW
        0.42: '#f59e0b', // MODERATE
        0.65: '#f97316', // HIGH
        0.84: '#ef4444', // SEVERE
        1.0: '#881337', // NO TRAVEL
      },
    }).addTo(map);

    return () => {
      map.removeLayer(heatLayer);
    };
  }, [map, points, visible]);

  return null;
}

export default function RouteMap({
  trip,
  selectedRouteIndex = null,
  forecastMode = 'eta',
  forecastHour = 0,
  showHeatmap = true,
  isLoading = false,
  errorMessage = null,
  heightClass = 'h-[440px]',
}) {
  const routes = trip?.routes || [];

  const activeHeatmapRoutes = useMemo(() => {
    if (selectedRouteIndex === null) return routes;
    return routes.filter((r) => r.route_index === selectedRouteIndex);
  }, [routes, selectedRouteIndex]);

  const bounds = useMemo(() => {
    const pts = [];
    activeHeatmapRoutes.forEach((r) => {
      const coords = r.geometry_geojson?.coordinates || [];
      const step = Math.max(1, Math.floor(coords.length / 60));
      for (let i = 0; i < coords.length; i += step) {
        pts.push([coords[i][1], coords[i][0]]);
      }
      if (coords.length > 0) {
        const last = coords[coords.length - 1];
        pts.push([last[1], last[0]]);
      }
    });
    if (pts.length === 0 && trip?.origin_lat != null && trip?.destination_lat != null) {
      pts.push([trip.origin_lat, trip.origin_lon], [trip.destination_lat, trip.destination_lon]);
    }
    return pts;
  }, [activeHeatmapRoutes, trip]);

  const heatmapPoints = useMemo(() => {
    const pts = [];
    activeHeatmapRoutes.forEach((route) => {
      const cps = route.checkpoints || [];
      cps.forEach((cp, idx) => {
        const snapshot =
          forecastMode === 'snapshot' ? cp.hourly_forecast_48h?.[forecastHour] : null;
        const tier = snapshot ? snapshot.tier : cp.final_risk_tier;
        const score = snapshot ? snapshot.risk_score : cp.risk_score;
        const intensity = tierToHeatIntensity(tier, score);
        if (intensity === null) return;

        pts.push([cp.latitude, cp.longitude, intensity]);

        if (idx < cps.length - 1) {
          const next = cps[idx + 1];
          const nextSnap =
            forecastMode === 'snapshot' ? next.hourly_forecast_48h?.[forecastHour] : null;
          const nextTier = nextSnap ? nextSnap.tier : next.final_risk_tier;
          const nextScore = nextSnap ? nextSnap.risk_score : next.risk_score;
          const nextIntensity = tierToHeatIntensity(nextTier, nextScore);
          if (nextIntensity !== null) {
            pts.push([
              (cp.latitude + next.latitude) / 2,
              (cp.longitude + next.longitude) / 2,
              (intensity + nextIntensity) / 2,
            ]);
          }
        }
      });
    });
    return pts;
  }, [activeHeatmapRoutes, forecastMode, forecastHour]);

  const originPos =
    trip?.origin_lat != null && trip?.origin_lon != null
      ? [trip.origin_lat, trip.origin_lon]
      : null;
  const destPos =
    trip?.destination_lat != null && trip?.destination_lon != null
      ? [trip.destination_lat, trip.destination_lon]
      : null;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClass}`}
    >
      <MapContainer
        center={originPos || [40.5, -96.0]}
        zoom={5}
        preferCanvas
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FitBoundsHandler bounds={bounds} />
        <CorridorHeatmapLayer points={heatmapPoints} visible={showHeatmap} />

        {/* Draw non-selected/non-recommended routes first, then recommended route on top */}
        {[...routes]
          .sort((a, b) => Number(a.is_recommended) - Number(b.is_recommended))
          .map((route) => {
            const coords = (route.geometry_geojson?.coordinates || []).map(
              ([lon, lat]) => [lat, lon]
            );
            const isSelected =
              selectedRouteIndex === null || selectedRouteIndex === route.route_index;
            const isUnsafe =
              route.is_unsafe_no_travel ||
              (route.no_travel_miles ?? route.risk_breakdown_miles?.no_travel ?? 0) > 0;
            const baseColor = isUnsafe
              ? '#be123c'
              : route.is_recommended
              ? '#059669'
              : ROUTE_COLORS[route.route_index % ROUTE_COLORS.length];

            return (
              <React.Fragment key={route.route_index}>
                {route.is_recommended && (
                  <Polyline
                    positions={coords}
                    pathOptions={{
                      color: '#a7f3d0',
                      weight: 10,
                      opacity: isSelected ? 0.75 : 0.25,
                    }}
                  />
                )}
                <Polyline
                  positions={coords}
                  pathOptions={{
                    color: baseColor,
                    weight: route.is_recommended ? 5 : isSelected ? 4 : 2.5,
                    opacity: isSelected ? 0.95 : 0.3,
                    dashArray: route.is_recommended ? undefined : isUnsafe ? '4 6' : '8 6',
                  }}
                />
              </React.Fragment>
            );
          })}

        {/* Weather Checkpoints */}
        {activeHeatmapRoutes.map((route) =>
          (route.checkpoints || []).map((cp) => {
            const snapshot =
              forecastMode === 'snapshot' ? cp.hourly_forecast_48h?.[forecastHour] : null;
            const tier = snapshot ? snapshot.tier : cp.final_risk_tier;
            const tierCfg = getRiskTierConfig(tier);

            return (
              <CircleMarker
                key={`${route.route_index}-${cp.sequence_index}`}
                center={[cp.latitude, cp.longitude]}
                radius={cp.sequence_index === 0 || cp.segment_miles === 0 ? 7 : 5.5}
                pathOptions={{
                  color: '#0f172a',
                  weight: 1.5,
                  fillColor: tierCfg.color,
                  fillOpacity: 0.92,
                }}
              >
                <Popup>
                  <CheckpointPopup
                    checkpoint={cp}
                    routeName={route.name}
                    forecastMode={forecastMode}
                    snapshot={snapshot}
                  />
                </Popup>
              </CircleMarker>
            );
          })
        )}

        {/* Origin & Destination Markers */}
        {originPos && (
          <Marker position={originPos} icon={ORIGIN_ICON}>
            <Popup>
              <div className="text-xs">
                <div className="font-bold text-slate-900">Origin</div>
                <div className="text-slate-700">{trip.origin_input}</div>
                <div className="mt-1 font-mono text-[10px] text-slate-400">
                  {originPos[0].toFixed(4)}, {originPos[1].toFixed(4)}
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {destPos && (
          <Marker position={destPos} icon={DEST_ICON}>
            <Popup>
              <div className="text-xs">
                <div className="font-bold text-emerald-800">Destination</div>
                <div className="text-slate-700">{trip.destination_input}</div>
                <div className="mt-1 font-mono text-[10px] text-slate-400">
                  {destPos[0].toFixed(4)}, {destPos[1].toFixed(4)}
                </div>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-slate-900/35 backdrop-blur-[1px]">
          <div className="flex items-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 shadow-lg">
            <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
            Generating routes, checkpoints &amp; corridor weather...
          </div>
        </div>
      )}

      {/* Error State Banner */}
      {errorMessage && !isLoading && (
        <div className="absolute left-3 right-3 top-3 z-[450] flex items-center gap-2 rounded-lg border border-red-200 bg-red-50/95 px-3 py-2 text-xs font-medium text-red-800 shadow">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Floating Risk + Route Legend */}
      <div className="pointer-events-auto absolute bottom-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] shadow-md backdrop-blur sm:right-auto">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-semibold text-slate-700">Risk:</span>
          {Object.values(RISK_TIERS).map((t) => (
            <span key={t.label} className="inline-flex items-center gap-1 text-slate-600">
              <span
                className="h-2.5 w-2.5 rounded-full border border-slate-700/30"
                style={{ backgroundColor: t.color }}
              />
              {t.label}
            </span>
          ))}
        </div>
        {routes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-1 sm:border-l sm:border-t-0 sm:pl-2.5 sm:pt-0">
            {routes.map((r) => {
              const isUnsafe =
                r.is_unsafe_no_travel ||
                (r.no_travel_miles ?? r.risk_breakdown_miles?.no_travel ?? 0) > 0;
              const c = isUnsafe
                ? '#be123c'
                : r.is_recommended
                ? '#059669'
                : ROUTE_COLORS[r.route_index % ROUTE_COLORS.length];
              return (
                <span key={r.route_index} className="inline-flex items-center gap-1 text-slate-700">
                  <span
                    className="inline-block h-1.5 w-4 rounded"
                    style={{ backgroundColor: c }}
                  />
                  R{r.route_index + 1}
                  {r.is_recommended ? ' ★' : isUnsafe ? ' ⚠' : ''}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
