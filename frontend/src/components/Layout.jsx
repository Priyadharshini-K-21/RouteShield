import React, { useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  Activity,
  CloudLightning,
  Compass,
  GitCompare,
  History,
  LayoutDashboard,
  Menu,
  PlusCircle,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useTrip } from '../context/TripContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, subtitle: 'Fleet route & weather overview' },
  { to: '/planner', label: 'Route Planner', icon: Compass, subtitle: 'Configure corridor & load weight' },
  { to: '/comparison', label: 'Route Comparison', icon: GitCompare, subtitle: 'Compare 3 alternative corridors' },
  { to: '/weather', label: 'Weather Analysis', icon: CloudLightning, subtitle: '0–48h forecast & weight rules' },
  { to: '/history', label: 'Trip History', icon: History, subtitle: 'Saved route evaluations' },
];

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const { activeTrip, backendStatus, backendError } = useTrip();

  const currentNav =
    NAV_ITEMS.find((item) => item.to === location.pathname) || NAV_ITEMS[0];

  const statusBadge =
    backendStatus === 'connected'
      ? {
          cls: 'border-emerald-200 bg-emerald-50 text-emerald-700',
          text: 'Live Django API',
          short: 'Live',
        }
      : backendStatus === 'checking'
      ? {
          cls: 'border-sky-200 bg-sky-50 text-sky-700',
          text: 'Connecting API...',
          short: 'Sync',
        }
      : {
          cls: 'border-red-200 bg-red-50 text-red-700',
          text: 'Backend Offline',
          short: 'Offline',
        };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-slate-900 text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500 text-slate-950 shadow-sm">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">
                RouteShield TMS
              </div>
              <div className="text-[11px] text-slate-400">
                Weather-Aware Routing
              </div>
            </div>
          </Link>
          <button
            type="button"
            className="rounded-md p-1 text-slate-400 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Operations
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-sky-500/15 text-sky-400 ring-1 ring-inset ring-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Active Load Card in Sidebar */}
        <div className="border-t border-slate-800 p-4">
          <div className="rounded-xl bg-slate-800/70 p-3 text-xs">
            <div className="flex items-center justify-between text-slate-400">
              <span>Active Corridor</span>
              <ShieldCheck
                className={`h-3.5 w-3.5 ${
                  activeTrip ? 'text-emerald-400' : 'text-slate-500'
                }`}
              />
            </div>
            {activeTrip ? (
              <>
                <div className="mt-1 truncate font-semibold text-white">
                  {activeTrip.origin_input} → {activeTrip.destination_input}
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-slate-400">
                  <span>
                    {(activeTrip.load_weight ?? activeTrip.load_weight_lbs ?? 0).toLocaleString()} lbs
                  </span>
                  <span>
                    {activeTrip.checkpoint_interval ?? activeTrip.checkpoint_interval_miles} mi step
                  </span>
                </div>
              </>
            ) : (
              <div className="mt-1 text-[11px] text-slate-400">
                No active route selected
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-base font-bold text-slate-900 sm:text-lg">
                {currentNav.label}
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                {currentNav.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${statusBadge.cls}`}
              title={backendError || statusBadge.text}
            >
              <Activity className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{statusBadge.text}</span>
              <span className="sm:hidden">{statusBadge.short}</span>
            </div>

            <Link
              to="/planner"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Plan Route</span>
            </Link>
          </div>
        </header>

        {/* Backend Error Banner (only when unreachable) */}
        {backendStatus === 'offline' && backendError && (
          <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-900 sm:px-6">
            <span className="font-semibold">Backend Connection Error:</span>{' '}
            {backendError}
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
