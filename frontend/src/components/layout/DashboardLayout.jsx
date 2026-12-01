/**
 * App layout after login:
 *   desktop (md+): sidebar on the left + top bar
 *   mobile:        top bar with a menu button (slide-in drawer) + bottom bar
 * The top bar has the rider/driver mode switch and the user menu.
 */
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth, homePath } from '../../context/AuthContext';
import { NAV, ACCOUNT_NAV } from './navigation';
import Logo from './Logo';
import StatusBadge from '../shared/StatusBadge';
import { Button } from '../ui';
import { initials } from '../../utils/format';

function NavList({ items, onNavigate }) {
  return (
    <ul className="space-y-1">
      {items.map(({ to, label, icon: Icon, end }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            {label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function Sidebar({ onNavigate }) {
  const { mode } = useAuth();
  return (
    <nav aria-label="Main" className="flex h-full flex-col gap-6 p-4">
      <Logo to={homePath(mode)} />
      <div className="flex-1 space-y-6">
        <div>
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{mode === 'ADMIN' ? 'Admin' : mode === 'DRIVER' ? 'Driver' : 'Rider'}</p>
          <NavList items={NAV[mode]} onNavigate={onNavigate} />
        </div>
        <div>
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Account</p>
          <NavList items={ACCOUNT_NAV.filter((item) => !item.hideFor?.includes(mode))} onNavigate={onNavigate} />
        </div>
      </div>
    </nav>
  );
}

/** Switch between rider and driver menus (only for users with both roles). */
function ModeSwitch() {
  const { user, mode, setMode } = useAuth();
  const navigate = useNavigate();
  if (!(user.roles.includes('RIDER') && user.roles.includes('DRIVER'))) return null;
  const choose = (m) => {
    setMode(m);
    navigate(homePath(m));
  };
  return (
    <div role="group" aria-label="Switch mode" className="flex rounded-lg bg-slate-100 p-0.5 text-sm">
      {['RIDER', 'DRIVER'].map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => choose(m)}
          className={`rounded-md px-2.5 py-1 font-medium sm:px-3 ${mode === m ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}
        >
          {m === 'RIDER' ? 'Rider' : 'Driver'}
        </button>
      ))}
    </div>
  );
}

export default function DashboardLayout() {
  const { user, mode, logout, isVerified } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setDrawerOpen(false), [location.pathname]);

  const bottomItems = NAV[mode].slice(0, 4);
  const showVerifyBanner = !isVerified && mode !== 'ADMIN' && !location.pathname.startsWith('/app/verif');

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white md:block">
        <Sidebar />
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl">
            <button type="button" onClick={() => setDrawerOpen(false)} className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            <Sidebar onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      <div className="md:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-slate-200 bg-white/90 px-3 backdrop-blur sm:gap-3 sm:px-4">
          <button type="button" onClick={() => setDrawerOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="md:hidden">
            <Logo to={homePath(mode)} />
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <ModeSwitch />
            <Link to="/app/profile" className="hidden items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-100 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">{initials(user.name)}</span>
              <span className="text-left leading-tight">
                <span className="block text-sm font-medium text-slate-800">{user.name}</span>
                <StatusBadge status={user.status} />
              </span>
            </Link>
            <Button variant="ghost" size="sm" icon={LogOut} onClick={logout} aria-label="Log out">
              <span className="hidden lg:inline">Log out</span>
            </Button>
          </div>
        </header>

        <main id="main" className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:pb-10">
          {showVerifyBanner && (
            <div className="mb-6 flex flex-col gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200 sm:flex-row sm:items-center">
              <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="flex-1">Your account is not verified yet. You need to finish verification before you can book or offer rides.</p>
              <Button as={Link} to="/app/verification" size="sm" variant="secondary">
                Continue verification
              </Button>
            </div>
          )}
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom bar */}
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white md:hidden">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${bottomItems.length}, minmax(0, 1fr))` }}>
          {bottomItems.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isActive ? 'text-brand-700' : 'text-slate-500'}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
