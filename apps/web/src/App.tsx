import { NavLink, Outlet } from 'react-router-dom';

import { useAuth } from '@/features/auth/AuthContext';

export function AppLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="app-layout">
      <nav className="app-nav">
        <NavLink to="/dashboard" className="app-nav__logo">
          ✂️ Shorts Capture
        </NavLink>

        <div className="app-nav__links">
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`
            }
          >
            Dashboard
          </NavLink>
          <NavLink
            to="/upload"
            className={({ isActive }) =>
              `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`
            }
          >
            Upload
          </NavLink>
        </div>

        {user && (
          <div className="app-nav__user">
            <span>{user.name}</span>
            <button className="btn btn--ghost btn--sm" onClick={logout}>
              Sign out
            </button>
          </div>
        )}
      </nav>

      <main className="page-content">
        <Outlet />
      </main>
    </div>
  );
}
