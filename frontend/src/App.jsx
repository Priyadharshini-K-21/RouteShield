import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { TripProvider } from './context/TripContext';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import RoutePlannerPage from './pages/RoutePlannerPage';
import RouteComparisonPage from './pages/RouteComparisonPage';
import WeatherAnalysisPage from './pages/WeatherAnalysisPage';
import TripHistoryPage from './pages/TripHistoryPage';

export default function App() {
  return (
    <TripProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/planner" element={<RoutePlannerPage />} />
            <Route path="/comparison" element={<RouteComparisonPage />} />
            <Route path="/weather" element={<WeatherAnalysisPage />} />
            <Route path="/history" element={<TripHistoryPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </TripProvider>
  );
}
