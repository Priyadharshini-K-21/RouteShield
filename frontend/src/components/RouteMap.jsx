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

// Muted slate/steel colors for alternative corridors so Sage Green (#9caf88) stands out clearly
const ALT_ROUTE_COLORS = ['#8f9aa3', '#6e838c', '#7c8583'];

function createPinIcon(label, bgColor, borderColor, textColor = '#f3f4f1') {
  return L.divIcon({
    className: 'custom-map-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;padding:3px 9px;border-radius:9999px;background:${bgColor};color:${textColor};font-size:10px;font-weight:700;letter-spacing:0.06em;border:1.5px solid ${borderColor};box-shadow:0 0 18px rgba(0,0,0,0.7), 0 0 12px ${borderColor}55;white-space:nowrap;">${label}</div>`,
    iconSize: [70, 24],
    iconAnchor: [35, 12],
  });
}

const ORIGIN_ICON = createPinIcon('ORIGIN', '#141917', '#a7a7a7', '#f3f4f1');
const DEST_ICON = createPinIcon('DEST', '#182418', '#9caf88', '#e2ecd8');

function FitBoundsHandler({ bounds }) {
  const map = useMap();
  useEffect(() => {
    if (bounds && bounds.length > 0) {
      map.fitBounds(bounds, { padding: [44, 44] });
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
      radius: 24,
      blur: 20,
      maxZoom: 10,
      minOpacity: 0.28,
      gradient: {
        0.2: '#9caf88', // LOW (Sage)
        0.42: '#d4a359', // MODERATE
        0.65: '#cc5500', // HIGH (Burnt Amber)
        0.84: '#e04f33', // SEVERE
        1.0: '#ff3b30', // NO TRAVEL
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
  overlayTopLeft = null,
  overlayTopRight = null,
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
      className={`relative w-full overflow-hidden rounded-2xl border border-[#a7a7a7]/20 bg-[#0b0e0d] shadow-glass ${heightClass}`}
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

        {/* Draw alternative routes first, then Sage-Green recommended route on top */}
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
              ? '#cc5500'
              : route.is_recommended
                ? '#9caf88'
                : ALT_ROUTE_COLORS[route.route_index % ALT_ROUTE_COLORS.length];

            return (
              <React.Fragment key={route.route_index}>
                {route.is_recommended && (
                  <Polyline
                    positions={coords}
                    pathOptions={{
                      color: '#9caf88',
                      weight: 11,
                      opacity: isSelected ? 0.28 : 0.1,
                    }}
                  />
                )}
                <Polyline
                  positions={coords}
                  pathOptions={{
                    color: baseColor,
                    weight: route.is_recommended ? 5 : isSelected ? 3.5 : 2,
                    opacity: isSelected ? (route.is_recommended ? 0.98 : 0.72) : 0.25,
                    dashArray: route.is_recommended ? undefined : isUnsafe ? '5 6' : '7 7',
                  }}
                />
              </React.Fragment>
            );
          })}

        {/* Glowing Weather Checkpoints */}
        {activeHeatmapRoutes.map((route) =>
          (route.checkpoints || []).map((cp) => {
            const snapshot =
              forecastMode === 'snapshot' ? cp.hourly_forecast_48h?.[forecastHour] : null;
            const tier = snapshot ? snapshot.tier : cp.final_risk_tier;
            const tierCfg = getRiskTierConfig(tier);
            const isEndpoint = cp.sequence_index === 0 || cp.segment_miles === 0;

            return (
              <React.Fragment key={`${route.route_index}-${cp.sequence_index}`}>
                {/* Soft outer halo glow for checkpoint visibility on dark basemap */}
                <CircleMarker
                  center={[cp.latitude, cp.longitude]}
                  radius={isEndpoint ? 11 : 9}
                  pathOptions={{
                    stroke: false,
                    fillColor: tierCfg.color,
                    fillOpacity: 0.22,
                  }}
                />
                <CircleMarker
                  center={[cp.latitude, cp.longitude]}
                  radius={isEndpoint ? 6.5 : 5}
                  pathOptions={{
                    color: '#090b0a',
                    weight: 1.5,
                    fillColor: tierCfg.color,
                    fillOpacity: 0.96,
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
              </React.Fragment>
            );
          })
        )}

        {/* Origin & Destination Markers */}
        {originPos && (
          <Marker position={originPos} icon={ORIGIN_ICON}>
            <Popup>
              <div className="text-xs text-[#f3f4f1]">
                <div className="font-bold text-[#a7a7a7]">ORIGIN</div>
                <div className="mt-0.5 font-semibold">{trip.origin_input}</div>
                <div className="mt-1 font-mono text-[10px] text-[#a7a7a7]">
                  {originPos[0].toFixed(4)}, {originPos[1].toFixed(4)}
                </div>
              </div>
            </Popup>
          </Marker>
        )}

        {destPos && (
          <Marker position={destPos} icon={DEST_ICON}>
            <Popup>
              <div className="text-xs text-[#f3f4f1]">
                <div className="font-bold text-[#9caf88]">DESTINATION</div>
                <div className="mt-0.5 font-semibold">{trip.destination_input}</div>
                <div className="mt-1 font-mono text-[10px] text-[#a7a7a7]">
                  {destPos[0].toFixed(4)}, {destPos[1].toFixed(4)}
                </div>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Optional Floating Top-Left Glass Overlay */}
      {overlayTopLeft && (
        <div className="pointer-events-auto absolute left-3 top-3 z-[420] max-w-[calc(100%-6rem)]">
          {overlayTopLeft}
        </div>
      )}

      {/* Top-Right Optional Overlay */}
      {overlayTopRight && (
        <div className="pointer-events-auto absolute right-3 top-3 z-[420] flex flex-col items-end gap-2">
          {overlayTopRight}
        </div>
      )}

      {/* Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
          <div className="glass-panel-elevated flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-semibold text-[#f3f4f1]">
            <Loader2 className="h-4 w-4 animate-spin text-[#9caf88]" />
            Generating routes, checkpoints &amp; corridor weather...
          </div>
        </div>
      )}

      {/* Error State Banner */}
      {errorMessage && !isLoading && (
        <div className="absolute left-3 right-3 top-14 z-[450] flex items-center gap-2 rounded-xl border border-[#cc5500]/50 bg-[#1c120d]/95 px-3 py-2 text-xs font-medium text-[#ffba8c] shadow-lg backdrop-blur">
          <AlertCircle className="h-4 w-4 shrink-0 text-[#cc5500]" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Floating Glass Risk + Route Legend */}
      <div className="glass-panel-elevated pointer-events-auto absolute bottom-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-[11px] sm:right-auto">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-semibold text-[#a7a7a7]">Risk:</span>
          {Object.values(RISK_TIERS).map((t) => (
            <span key={t.label} className="inline-flex items-center gap-1 text-[#d6d9d7]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: t.color, boxShadow: `0 0 8px ${t.color}` }}
              />
              {t.label}
            </span>
          ))}
        </div>
        {routes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#a7a7a7]/15 pt-1 sm:border-l sm:border-t-0 sm:pl-2.5 sm:pt-0">
            {routes.map((r) => {
              const isUnsafe =
                r.is_unsafe_no_travel ||
                (r.no_travel_miles ?? r.risk_breakdown_miles?.no_travel ?? 0) > 0;
              const c = isUnsafe
                ? '#cc5500'
                : r.is_recommended
                  ? '#9caf88'
                  : ALT_ROUTE_COLORS[r.route_index % ALT_ROUTE_COLORS.length];
              return (
                <span key={r.route_index} className="inline-flex items-center gap-1 text-[#f3f4f1]">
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
