import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Mock react-leaflet & leaflet.heat so map rendering, markers, polylines & heatmap points can be asserted in jsdom
vi.mock('leaflet', () => ({
  default: {
    divIcon: vi.fn((opts) => opts),
    heatLayer: vi.fn(() => ({
      addTo: vi.fn(() => ({})),
    })),
  },
}));
vi.mock('leaflet.heat', () => ({}));
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="leaflet-map">{children}</div>,
  TileLayer: () => <div data-testid="tile-layer" />,
  Polyline: ({ pathOptions }) => (
    <div data-testid="route-polyline" data-color={pathOptions?.color} />
  ),
  CircleMarker: ({ children }) => (
    <div data-testid="checkpoint-marker">{children}</div>
  ),
  Marker: ({ children }) => <div data-testid="pin-marker">{children}</div>,
  Popup: ({ children }) => <div data-testid="map-popup">{children}</div>,
  useMap: () => ({
    fitBounds: vi.fn(),
    removeLayer: vi.fn(),
  }),
}));

import * as tripsApi from '../api/tripsApi';
import { TripProvider } from '../context/TripContext';
import RoutePlannerPage from '../pages/RoutePlannerPage';
import RouteComparisonPage from '../pages/RouteComparisonPage';
import DashboardPage from '../pages/DashboardPage';
import WeatherAnalysisPage from '../pages/WeatherAnalysisPage';
import TripHistoryPage from '../pages/TripHistoryPage';
import CheckpointPopup from '../components/CheckpointPopup';
import ForecastSlider from '../components/ForecastSlider';
import RouteMap from '../components/RouteMap';
import TripStateNotice from '../components/TripStateNotice';

const SAMPLE_BACKEND_RESPONSE = {
  id: 'trip-uuid-123',
  origin_input: 'Chicago, IL',
  origin_lat: 41.88,
  origin_lon: -87.63,
  destination_input: 'Denver, CO',
  destination_lat: 39.74,
  destination_lon: -104.99,
  departure_datetime: '2026-12-17T12:00:00Z',
  departure_time: '2026-12-17T12:00:00Z',
  load_weight: 42000,
  load_weight_lbs: 42000,
  estimated_gvw_lbs: 77000,
  load_weight_category: 'Max Heavy (>40k lb)',
  checkpoint_interval: 25,
  checkpoint_interval_miles: 25,
  recommended_route_index: 1,
  recommendation_status: 'RECOMMENDED_SAFE',
  recommendation_summary:
    'Route 2 — Southern Corridor recommended (Fewest Severe Miles): 0.0 mi Severe vs. 25.0 mi.',
  recommendation_details: {
    recommended_route_id: 'trip-uuid-123-r2',
    route_name: 'Route 2 — Southern Corridor',
    recommendation_status: 'RECOMMENDED_SAFE',
    explanation: 'Route 2 avoids 25.0 Severe miles on Route 1.',
    comparisons: [
      {
        route_index: 0,
        name: 'Route 1 — I-80',
        is_unsafe_no_travel: false,
        deciding_criterion: 'Fewest Severe Miles',
        comparison_summary: '0.0 mi Severe vs. 25.0 mi on Route 1.',
      },
      {
        route_index: 2,
        name: 'Route 3 — Northern',
        is_unsafe_no_travel: true,
        deciding_criterion: 'Safety Eligibility (NO TRAVEL)',
        comparison_summary: 'Excluded as unsafe due to 25.0 NO TRAVEL miles.',
      },
    ],
  },
  routes: [
    {
      id: 1,
      route_id: 'trip-uuid-123-r1',
      route_index: 0,
      name: 'Route 1 — I-80',
      is_recommended: false,
      is_unsafe_no_travel: false,
      total_distance_miles: 1004.4,
      total_duration_minutes: 1020,
      estimated_arrival_time: '2026-12-18T05:00:00Z',
      severe_risk_miles: 25.0,
      high_risk_miles: 50.0,
      no_travel_miles: 0.0,
      average_risk_score: 38.0,
      exposed_risk_miles: 75.0,
      risk_breakdown_miles: { low: 929.4, moderate: 0, high: 50, severe: 25, no_travel: 0 },
      geometry_geojson: { type: 'LineString', coordinates: [[-87.63, 41.88], [-104.99, 39.74]] },
      checkpoints: [
        {
          sequence_index: 0,
          mile_marker: 0,
          segment_miles: 25,
          latitude: 41.88,
          longitude: -87.63,
          estimated_arrival_time: '2026-12-17T12:00:00Z',
          eta_weather: {
            forecast_available: true,
            wind_mph: 38,
            rain_in_per_hr: 0.12,
            snow_in_per_hr: 0.0,
            condition: 'Moderate Rain',
          },
          individual_risks: {
            wind_risk: 'HIGH',
            rainfall_risk: 'MODERATE',
            snowfall_risk: 'LOW',
            load_weight_rule_risk: 'SEVERE',
            overall_risk: 'SEVERE',
          },
          final_risk_tier: 'SEVERE',
          risk_score: 80,
          applied_weight_rules: ['Wind 38.0 mph (35-44 mph) with load 42,000 lb (>40,000 lb): escalated to SEVERE'],
          hourly_forecast_48h: Array.from({ length: 49 }, (_, h) => ({
            hour_offset: h,
            timestamp: '2026-12-17T12:00:00Z',
            forecast_available: h < 36,
            risk_score: h < 36 ? 40 : 0,
            tier: h < 36 ? 'MODERATE' : 'UNAVAILABLE',
            weather: {
              forecast_available: h < 36,
              wind_mph: h < 36 ? 26 : null,
              rain_in_per_hr: h < 36 ? 0.05 : null,
              snow_in_per_hr: h < 36 ? 0 : null,
              condition: h < 36 ? 'Windy' : 'Forecast Unavailable',
            },
          })),
        },
      ],
    },
    {
      id: 2,
      route_id: 'trip-uuid-123-r2',
      route_index: 1,
      name: 'Route 2 — Southern Corridor',
      is_recommended: true,
      is_unsafe_no_travel: false,
      total_distance_miles: 1060.0,
      total_duration_minutes: 1080,
      estimated_arrival_time: '2026-12-18T06:00:00Z',
      severe_risk_miles: 0.0,
      high_risk_miles: 0.0,
      no_travel_miles: 0.0,
      average_risk_score: 12.0,
      exposed_risk_miles: 0.0,
      risk_breakdown_miles: { low: 1060.0, moderate: 0, high: 0, severe: 0, no_travel: 0 },
      geometry_geojson: { type: 'LineString', coordinates: [[-87.63, 41.88], [-94.5, 39.1], [-104.99, 39.74]] },
      checkpoints: [],
    },
    {
      id: 3,
      route_id: 'trip-uuid-123-r3',
      route_index: 2,
      name: 'Route 3 — Northern',
      is_recommended: false,
      is_unsafe_no_travel: true,
      total_distance_miles: 1080.0,
      total_duration_minutes: 1120,
      estimated_arrival_time: '2026-12-18T06:40:00Z',
      severe_risk_miles: 0.0,
      high_risk_miles: 0.0,
      no_travel_miles: 25.0,
      average_risk_score: 70.0,
      exposed_risk_miles: 25.0,
      risk_breakdown_miles: { low: 1055.0, moderate: 0, high: 0, severe: 0, no_travel: 25 },
      geometry_geojson: { type: 'LineString', coordinates: [[-87.63, 41.88], [-96.3, 42.1], [-104.99, 39.74]] },
      checkpoints: [],
    },
  ],
};

describe('Frontend Integration & Component QA Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates RoutePlanner form inputs and selects checkpoint intervals', async () => {
    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({ results: [] });

    render(
      <MemoryRouter>
        <TripProvider>
          <RoutePlannerPage />
        </TripProvider>
      </MemoryRouter>
    );

    // Clear origin and enter invalid load weight
    fireEvent.change(screen.getByLabelText(/Origin/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Truck Load Weight/i), { target: { value: '150000' } });
    fireEvent.click(screen.getByRole('button', { name: /Every 10 mi/i }));
    fireEvent.click(screen.getByRole('button', { name: /Calculate Routes/i }));

    expect(await screen.findByText(/Enter a valid origin/i)).toBeInTheDocument();
    expect(screen.getByText(/Load weight must be between 0 and 120,000 lbs/i)).toBeInTheDocument();
  });

  it('calls backend calculate endpoint and displays error without sample fallback when API fails', async () => {
    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({ results: [] });
    vi.spyOn(tripsApi, 'calculateRoutesApi').mockRejectedValue({
      response: { status: 400, data: { detail: 'Could not find location "BadCity".' } },
    });

    render(
      <MemoryRouter>
        <TripProvider>
          <RoutePlannerPage />
        </TripProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Origin/i), { target: { value: 'BadCity' } });
    fireEvent.click(screen.getByRole('button', { name: /Every 50 mi/i }));
    fireEvent.click(screen.getByRole('button', { name: /Calculate Routes/i }));

    const matches = await screen.findAllByText(/Could not find location "BadCity"/i);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Sample Data/i)).not.toBeInTheDocument();
  });

  it('generates routes through RoutePlanner and displays loading then recommendation summary', async () => {
    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({ results: [] });
    let resolveCalc;
    vi.spyOn(tripsApi, 'calculateRoutesApi').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCalc = resolve;
        })
    );

    render(
      <MemoryRouter>
        <TripProvider>
          <RoutePlannerPage />
        </TripProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Every 25 mi/i }));
    fireEvent.click(screen.getByRole('button', { name: /Calculate Routes/i }));

    expect(await screen.findByText(/Calculating Routes & Weather/i)).toBeInTheDocument();
    resolveCalc({ ...SAMPLE_BACKEND_RESPONSE, dataSource: 'live_api', isLiveApi: true });

    expect(await screen.findByText(/3 routes calculated & saved/i)).toBeInTheDocument();
  });

  it('renders 3 routes side-by-side in RouteComparisonPage with NO TRAVEL, Recommended, and Lowest Average Risk Score badges only on min-score route(s)', async () => {
    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({
      results: [SAMPLE_BACKEND_RESPONSE],
    });

    render(
      <MemoryRouter>
        <TripProvider>
          <RouteComparisonPage />
        </TripProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Route 2 — Southern Corridor')).toBeInTheDocument();
    expect(screen.getByText('Recommended')).toBeInTheDocument();
    expect(screen.getByText('UNSAFE — NO TRAVEL')).toBeInTheDocument();
    expect(screen.getByText(/Route 2 avoids 25.0 Severe miles/i)).toBeInTheDocument();

    // Only Route 2 (average_risk_score = 12.0 vs 38.0 and 70.0) gets the Lowest Average Risk Score badge
    const lowestBadges = screen.getAllByText('Lowest Average Risk Score');
    expect(lowestBadges).toHaveLength(1);
  });

  it('shows Lowest Average Risk Score on tied minimum routes and shows NO SAFE ROUTE when all routes have NO TRAVEL', async () => {
    const allUnsafeTied = {
      ...SAMPLE_BACKEND_RESPONSE,
      recommended_route_index: null,
      recommendation_status: 'NO_SAFE_ROUTE',
      recommendation_summary:
        'NO SAFE ROUTE AVAILABLE: All 3 route options encounter NO TRAVEL weather conditions.',
      recommendation_details: {
        recommended_route_id: null,
        recommendation_status: 'NO_SAFE_ROUTE',
        explanation:
          'NO SAFE ROUTE AVAILABLE: All 3 route options encounter NO TRAVEL weather conditions.',
        comparisons: [],
      },
      routes: SAMPLE_BACKEND_RESPONSE.routes.map((r, idx) => ({
        ...r,
        is_recommended: false,
        is_unsafe_no_travel: true,
        no_travel_miles: 25,
        average_risk_score: idx < 2 ? 65.0 : 88.0,
        risk_breakdown_miles: { ...r.risk_breakdown_miles, no_travel: 25 },
      })),
    };

    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({
      results: [allUnsafeTied],
    });

    render(
      <MemoryRouter>
        <TripProvider>
          <RouteComparisonPage />
        </TripProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('NO SAFE ROUTE')).toBeInTheDocument();
    expect(screen.queryByText('Recommended')).not.toBeInTheDocument();
    expect(screen.getAllByText('UNSAFE — NO TRAVEL')).toHaveLength(3);
    // Routes 0 and 1 tie at 65.0 (< 88.0), so exactly 2 badges appear
    expect(screen.getAllByText('Lowest Average Risk Score')).toHaveLength(2);
  });

  it('restores persisted trips from GET /api/trips/ after browser refresh (remount)', async () => {
    const listSpy = vi
      .spyOn(tripsApi, 'listTripsApi')
      .mockResolvedValue({ results: [SAMPLE_BACKEND_RESPONSE] });

    const { unmount } = render(
      <MemoryRouter>
        <TripProvider>
          <RouteComparisonPage />
        </TripProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText('Route 2 — Southern Corridor')).toBeInTheDocument();
    unmount();

    // Simulate full browser reload by mounting a fresh TripProvider
    render(
      <MemoryRouter>
        <TripProvider>
          <RouteComparisonPage />
        </TripProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText('Route 2 — Southern Corridor')).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalledTimes(2);
  });

  it('renders CheckpointPopup with all 9 required weather, risk, and load-weight fields', () => {
    const cp = SAMPLE_BACKEND_RESPONSE.routes[0].checkpoints[0];
    render(
      <CheckpointPopup
        checkpoint={cp}
        routeName="Route 1 — I-80"
        forecastMode="eta"
        snapshot={null}
      />
    );

    expect(screen.getByText(/Checkpoint #1 • 0 mi/i)).toBeInTheDocument();
    expect(screen.getByText(/38 mph/i)).toBeInTheDocument();
    expect(screen.getByText(/0.12 in\/hr/i)).toBeInTheDocument();
    expect(screen.getByText(/0 in\/hr/i)).toBeInTheDocument();
    expect(screen.getByText('Wind')).toBeInTheDocument();
    expect(screen.getByText('Rain')).toBeInTheDocument();
    expect(screen.getByText('Snow')).toBeInTheDocument();
    expect(screen.getByText(/Load-Weight Impact:/i)).toBeInTheDocument();
  });

  it('updates ForecastSlider offset and warns when forecast data is unavailable', () => {
    const setMode = vi.fn();
    const setHour = vi.fn();
    const setHeat = vi.fn();

    render(
      <ForecastSlider
        forecastMode="snapshot"
        setForecastMode={setMode}
        forecastHour={40}
        setForecastHour={setHour}
        showHeatmap={true}
        setShowHeatmap={setHeat}
        departureTime="2026-12-17T12:00:00Z"
        routes={SAMPLE_BACKEND_RESPONSE.routes}
        selectedRouteIndex={0}
      />
    );

    expect(screen.getByText('+40h OFFSET')).toBeInTheDocument();
    expect(screen.getByText(/Forecast unavailable for 1\/1 checkpoint\(s\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+24h' }));
    expect(setHour).toHaveBeenCalledWith(24);
  });

  it('renders RouteMap polylines, Origin/Dest pins, checkpoints, loading and error states', () => {
    render(
      <RouteMap
        trip={SAMPLE_BACKEND_RESPONSE}
        selectedRouteIndex={null}
        forecastMode="eta"
        forecastHour={0}
        showHeatmap
        isLoading={false}
        errorMessage={null}
      />
    );

    expect(screen.getByTestId('leaflet-map')).toBeInTheDocument();
    expect(screen.getAllByTestId('pin-marker')).toHaveLength(2); // Origin + Dest
    expect(screen.getAllByTestId('route-polyline').length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByTestId('checkpoint-marker')).toHaveLength(2); // Outer glow halo + inner marker
    expect(screen.getAllByTestId('map-popup')).toHaveLength(3); // Origin, Dest, and 1 checkpoint popup
  });

  it('renders TripStateNotice cleanly for loading, error, and empty states', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <TripStateNotice appState="loading" />
      </MemoryRouter>
    );
    expect(screen.getByText(/Connecting to Django Routing Backend/i)).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <TripStateNotice appState="error" backendError="Connection refused" onRetry={onRetry} />
      </MemoryRouter>
    );
    expect(screen.getByText('Connection refused')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry Connection/i }));
    expect(onRetry).toHaveBeenCalled();

    rerender(
      <MemoryRouter>
        <TripStateNotice appState="empty" />
      </MemoryRouter>
    );
    expect(screen.getByText(/No Trips Evaluated Yet/i)).toBeInTheDocument();
  });

  it('renders DashboardPage, WeatherAnalysisPage, and TripHistoryPage with dark command-centre components', async () => {
    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({
      results: [SAMPLE_BACKEND_RESPONSE],
    });

    const { unmount } = render(
      <MemoryRouter>
        <TripProvider>
          <DashboardPage />
        </TripProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Active Trip & Routes/i)).toBeInTheDocument();
    expect(screen.getByText(/Route Alternatives/i)).toBeInTheDocument();
    expect(screen.getByTestId('tile-layer')).toBeInTheDocument();
    expect(screen.queryByText(/Dark Map/i)).not.toBeInTheDocument();
    unmount();

    const { unmount: unmountWeather } = render(
      <MemoryRouter>
        <TripProvider>
          <WeatherAnalysisPage />
        </TripProvider>
      </MemoryRouter>
    );
    expect(
      await screen.findByText(/Corridor Weather & Load-Weight Impact Analysis/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Moderate Rain/i).length).toBeGreaterThanOrEqual(1);
    unmountWeather();

    render(
      <MemoryRouter>
        <TripProvider>
          <TripHistoryPage />
        </TripProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText(/Evaluated Trip History/i)).toBeInTheDocument();
    expect(screen.getByText(/1 persisted/i)).toBeInTheDocument();
  });

  it('renders Route Comparison BarChart bars immediately in palette colors before/after hover without white hover cursor border, including zero-value datasets', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 520,
      height: 320,
      top: 0,
      left: 0,
      bottom: 320,
      right: 520,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({
      results: [SAMPLE_BACKEND_RESPONSE],
    });

    const { container, unmount } = render(
      <MemoryRouter>
        <TripProvider>
          <RouteComparisonPage />
        </TripProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Lexicographic Safety Comparison')).toBeInTheDocument();

    // Bars must render immediately BEFORE any hover interaction in their exact RouteShield fills
    await waitFor(() => {
      expect(
        container.querySelectorAll('.recharts-bar-rectangle path.recharts-rectangle').length
      ).toBeGreaterThanOrEqual(4);
    });
    const barsBeforeHover = container.querySelectorAll('.recharts-bar-rectangle path.recharts-rectangle');
    const fillsBeforeHover = Array.from(barsBeforeHover).map((el) => el.getAttribute('fill'));
    expect(fillsBeforeHover).toContain('#9caf88'); // Avg Risk (Sage Green)
    expect(fillsBeforeHover).toContain('#cc5500'); // High Miles (Burnt Amber)
    expect(fillsBeforeHover).toContain('#e04f33'); // Severe Miles
    expect(fillsBeforeHover).toContain('#ff3b30'); // No-Travel Miles
    expect(fillsBeforeHover).not.toContain('#ffffff');
    expect(fillsBeforeHover).not.toContain('#fff');

    // All 3 routes appear on X-axis
    expect(container.textContent).toContain('Route 1');
    expect(container.textContent).toContain('Route 2');
    expect(container.textContent).toContain('Route 3');

    // Trigger mouse hover on chart wrapper and ensure no #ccc white cursor border appears
    const wrapper = container.querySelector('.recharts-wrapper');
    expect(wrapper).toBeInTheDocument();
    fireEvent.mouseMove(wrapper, { clientX: 140, clientY: 160 });

    const cursorEl = container.querySelector('.recharts-tooltip-cursor');
    if (cursorEl) {
      expect(cursorEl.getAttribute('stroke')).toBe('none');
      expect(cursorEl.getAttribute('fill')).toBe('rgba(156, 175, 136, 0.08)');
    }

    // Bars remain visible in their palette fills after hover
    const barsAfterHover = container.querySelectorAll('.recharts-bar-rectangle path.recharts-rectangle');
    expect(barsAfterHover.length).toBe(barsBeforeHover.length);
  });

  it('renders Route Comparison BarChart cleanly for all-zero datasets', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 520,
      height: 320,
      top: 0,
      left: 0,
      bottom: 320,
      right: 520,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const allZeroTrip = {
      ...SAMPLE_BACKEND_RESPONSE,
      routes: SAMPLE_BACKEND_RESPONSE.routes.map((r) => ({
        ...r,
        severe_risk_miles: 0,
        high_risk_miles: 0,
        no_travel_miles: 0,
        average_risk_score: 0,
        risk_breakdown_miles: { low: 0, moderate: 0, high: 0, severe: 0, no_travel: 0 },
      })),
    };
    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({ results: [allZeroTrip] });

    const { container } = render(
      <MemoryRouter>
        <TripProvider>
          <RouteComparisonPage />
        </TripProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText('Lexicographic Safety Comparison')).toBeInTheDocument();
    await waitFor(() => {
      expect(
        container.querySelector('.recharts-responsive-container')?.innerHTML || ''
      ).toContain('recharts-cartesian-grid');
    });
    expect(container.textContent).toContain('Route 1');
    expect(container.textContent).toContain('Route 2');
    expect(container.textContent).toContain('Route 3');
  });

  it('renders Dashboard Risk Miles Breakdown chart for non-zero and zero-value datasets', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 480,
      height: 240,
      top: 0,
      left: 0,
      bottom: 240,
      right: 480,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({
      results: [SAMPLE_BACKEND_RESPONSE],
    });

    const { container } = render(
      <MemoryRouter>
        <TripProvider>
          <DashboardPage />
        </TripProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Risk Miles Breakdown by Route/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        container.querySelectorAll('.recharts-bar-rectangle path.recharts-rectangle').length
      ).toBeGreaterThanOrEqual(4);
    });
    const stackedBars = container.querySelectorAll('.recharts-bar-rectangle path.recharts-rectangle');
    const stackedFills = Array.from(stackedBars).map((el) => el.getAttribute('fill'));
    expect(stackedFills).toContain('#9caf88');
    expect(stackedFills).toContain('#cc5500');
    expect(stackedFills).toContain('#e04f33');
    expect(stackedFills).toContain('#ff3b30');
  });

  it('renders Dashboard Risk Miles Breakdown chart cleanly for all-zero datasets', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 480,
      height: 240,
      top: 0,
      left: 0,
      bottom: 240,
      right: 480,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const zeroBreakdownTrip = {
      ...SAMPLE_BACKEND_RESPONSE,
      routes: SAMPLE_BACKEND_RESPONSE.routes.map((r) => ({
        ...r,
        risk_breakdown_miles: { low: 0, moderate: 0, high: 0, severe: 0, no_travel: 0 },
      })),
    };
    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({ results: [zeroBreakdownTrip] });

    const { container } = render(
      <MemoryRouter>
        <TripProvider>
          <DashboardPage />
        </TripProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText(/Risk Miles Breakdown by Route/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        container.querySelector('.recharts-responsive-container')?.innerHTML || ''
      ).toContain('recharts-cartesian-grid');
    });
    expect(container.textContent).toContain('Route 1');
    expect(container.textContent).toContain('Route 2');
    expect(container.textContent).toContain('Route 3');
  });

  it('supports keyboard typing and custom RouteShield spinner buttons on Truck Load Weight input', async () => {
    vi.spyOn(tripsApi, 'listTripsApi').mockResolvedValue({ results: [] });

    render(
      <MemoryRouter>
        <TripProvider>
          <RoutePlannerPage />
        </TripProvider>
      </MemoryRouter>
    );

    const weightInput = screen.getByLabelText(/Truck Load Weight/i);
    expect(weightInput).toHaveClass('no-native-spinner');
    expect(weightInput).toHaveValue(41500);
    expect(screen.getByText('lbs')).toBeInTheDocument();

    const incBtn = screen.getByRole('button', { name: /Increase load weight by 500 lbs/i });
    const decBtn = screen.getByRole('button', { name: /Decrease load weight by 500 lbs/i });

    fireEvent.click(incBtn);
    expect(weightInput).toHaveValue(42000);

    fireEvent.click(decBtn);
    expect(weightInput).toHaveValue(41500);

    // Keyboard input at upper bound disables increment button
    fireEvent.change(weightInput, { target: { value: '120000' } });
    expect(weightInput).toHaveValue(120000);
    expect(incBtn).toBeDisabled();

    // Decrement from upper bound steps cleanly
    fireEvent.click(decBtn);
    expect(weightInput).toHaveValue(119500);
    expect(incBtn).not.toBeDisabled();

    // Keyboard input at 0 disables decrement button
    fireEvent.change(weightInput, { target: { value: '0' } });
    expect(weightInput).toHaveValue(0);
    expect(decBtn).toBeDisabled();
  });
});
