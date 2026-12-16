# Weather-Aware Truck Routing — Frontend Package

React.js + Vite frontend for **RouteShield TMS (Weather-Aware Truck Routing)**.

## Tech Stack & Dependencies

- **Framework**: `react` (`^18.3.1`), `react-dom`, `react-router-dom` (`^6.28.0`)
- **Build & Tooling**: `vite` (`^6.0.3`), `@vitejs/plugin-react`, `tailwindcss` (`^3.4.17`), `postcss`, `autoprefixer`
- **Mapping & Heatmap**: `leaflet` (`^1.9.4`), `react-leaflet` (`^4.2.1`), `leaflet.heat` (`^0.2.0`)
- **HTTP Client & Charts**: `axios` (`^1.7.9`), `recharts` (`^2.15.0`), `lucide-react` (`^0.468.0`)
- **Testing**: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`

## Environment Variables

Copy `.env.example` to `.env`:

```env
VITE_API_BASE_URL=http://localhost:8000/api
```

## Available Scripts

| Command | Purpose |
|---|---|
| `npm.cmd run dev` | Start Vite development server (`http://localhost:5173`) |
| `npm.cmd run build` | Produce optimized production bundle in `dist/` |
| `npm.cmd run preview` | Preview production build locally |
| `npm.cmd test` | Run Vitest + React Testing Library test suite |

## Key Modules (`src/`)

- `api/client.js`, `api/tripsApi.js`: Centralized Axios instance & Django REST API functions
- `context/TripContext.jsx`: Shared trip state (`loading`, `empty`, `error`, `ready`) with zero sample-data fallback on API errors
- `components/RouteMap.jsx`, `components/CheckpointPopup.jsx`, `components/ForecastSlider.jsx`: Interactive Leaflet map, polylines, corridor heatmap, checkpoint details, and 0–48h slider
- `pages/`: `DashboardPage`, `RoutePlannerPage`, `RouteComparisonPage`, `WeatherAnalysisPage`, `TripHistoryPage`
