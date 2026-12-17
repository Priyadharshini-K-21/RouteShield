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
  Radio,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useTrip } from '../context/TripContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, subtitle: 'Fleet route & weather command centre' },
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
          cls: 'border-[#9caf88]/40 bg-[#9caf88]/15 text-[#c8d8b8]',
          dot: 'bg-[#9caf88]',
          text: 'Live Django API',
          short: 'Live',
        }
      : backendStatus === 'checking'
      ? {
          cls: 'border-[#a7a7a7]/30 bg-white/5 text-[#d4d4d4]',
          dot: 'bg-[#a7a7a7] animate-pulse',
          text: 'Connecting API...',
          short: 'Sync',
        }
      : {
          cls: 'border-[#cc5500]/50 bg-[#cc5500]/15 text-[#ff9d5c]',
          dot: 'bg-[#cc5500]',
          text: 'Backend Offline',
          short: 'Offline',
        };

  return (
    <div className="relative flex min-h-screen overflow-x-hidden bg-[#090b0a] text-[#f3f4f1]">
      {/* Subtle Ambient Command-Centre Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-[#9caf88]/10 blur-[130px]" />
        <div className="absolute -bottom-48 -right-40 h-[440px] w-[440px] rounded-full bg-[#cc5500]/8 blur-[140px]" />
      </div>

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left-Side Operations Panel */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[#a7a7a7]/15 bg-[#0d100f]/92 backdrop-blur-2xl transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#a7a7a7]/12 px-5">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#9caf88]/40 bg-[#9caf88]/15 text-[#9caf88] shadow-[0_0_20px_-4px_rgba(156,175,136,0.45)]">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-[#f3f4f1]">
                RouteShield <span className="text-[#9caf88]">TMS</span>
              </div>
              <div className="text-[10px] font-medium uppercase tracking-widest text-[#a7a7a7]">
                Command Centre
              </div>
            </div>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1 text-[#a7a7a7] hover:bg-white/5 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 px-3 py-5">
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#a7a7a7]/70">
            Operations Modules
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
                  `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'border border-[#9caf88]/30 bg-[#9caf88]/14 text-[#e2ecd8] shadow-[0_0_22px_-10px_rgba(156,175,136,0.6)]'
                      : 'border border-transparent text-[#a7a7a7] hover:border-[#a7a7a7]/15 hover:bg-white/[0.04] hover:text-[#f3f4f1]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`h-4 w-1 rounded-full transition-all ${
                        isActive ? 'bg-[#9caf88] shadow-[0_0_10px_#9caf88]' : 'bg-transparent'
                      }`}
                    />
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#9caf88]' : 'text-[#a7a7a7] group-hover:text-[#f3f4f1]'
                      }`}
                    />
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Active Dispatch Telemetry Card */}
        <div className="border-t border-[#a7a7a7]/12 p-4">
          <div className="rounded-xl border border-[#a7a7a7]/15 bg-white/[0.03] p-3.5 text-xs">
            <div className="flex items-center justify-between text-[#a7a7a7]">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider">
                <Radio className="h-3 w-3 text-[#9caf88]" />
                Active Corridor
              </span>
              <ShieldCheck
                className={`h-3.5 w-3.5 ${
                  activeTrip ? 'text-[#9caf88]' : 'text-[#a7a7a7]/50'
                }`}
              />
            </div>
            {activeTrip ? (
              <>
                <div className="mt-1.5 truncate font-semibold text-[#f3f4f1]">
                  {activeTrip.origin_input} → {activeTrip.destination_input}
                </div>
                <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-[#a7a7a7]">
                  <span>
                    {(activeTrip.load_weight ?? activeTrip.load_weight_lbs ?? 0).toLocaleString()} lb
                  </span>
                  <span className="rounded bg-white/5 px-1.5 py-0.5 text-[#c8d8b8]">
                    {activeTrip.checkpoint_interval ?? activeTrip.checkpoint_interval_miles} mi step
                  </span>
                </div>
              </>
            ) : (
              <div className="mt-1.5 text-[11px] text-[#a7a7a7]">
                No active route selected
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Compact Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#a7a7a7]/15 bg-[#0c0f0e]/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[#a7a7a7]/20 bg-white/5 p-1.5 text-[#a7a7a7] hover:text-white lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-baseline gap-3">
              <h1 className="text-sm font-bold tracking-tight text-[#f3f4f1] sm:text-base">
                {currentNav.label}
              </h1>
              <span className="hidden text-xs text-[#a7a7a7] md:inline">
                {currentNav.subtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusBadge.cls}`}
              title={backendError || statusBadge.text}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dot}`} />
              <Activity className="hidden h-3 w-3 sm:inline" />
              <span className="hidden sm:inline">{statusBadge.text}</span>
              <span className="sm:hidden">{statusBadge.short}</span>
            </div>

            <Link
              to="/planner"
              className="btn-aurora inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Plan Route</span>
            </Link>
          </div>
        </header>

        {/* Backend Error Banner (only when unreachable) */}
        {backendStatus === 'offline' && backendError && (
          <div className="border-b border-[#cc5500]/40 bg-[#cc5500]/15 px-4 py-2 text-xs text-[#ffba8c] backdrop-blur sm:px-6">
            <span className="font-semibold text-[#ff944d]">Backend Connection Error:</span>{' '}
            {backendError}
          </div>
        )}

        {/* Main Content */}
        <main className="animate-cmd-in flex-1 p-4 sm:p-5 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
