import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import Button from '../ui/Button.jsx';

const navLinkClass = ({ isActive }) =>
  `block rounded-md px-3 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-indigo-600 text-white'
      : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
  }`;

function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = user?.role === 'admin';

  const closeMenu = () => setMobileMenuOpen(false);

  const handleLogout = async () => {
    closeMenu();
    await logout();
    navigate('/events', { replace: true });
  };

  const navItems = (
    <>
      <NavLink to="/events" className={navLinkClass} onClick={closeMenu}>
        Events
      </NavLink>

      {isAuthenticated && (
        <>
          <NavLink to="/dashboard" className={navLinkClass} onClick={closeMenu}>
            Dashboard
          </NavLink>
          <NavLink to="/bookings" className={navLinkClass} onClick={closeMenu}>
            My Bookings
          </NavLink>
        </>
      )}

      {isAuthenticated && isAdmin && (
        <NavLink to="/admin/events" className={navLinkClass} onClick={closeMenu}>
          Admin Events
        </NavLink>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-20 border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/events"
            onClick={closeMenu}
            className="shrink-0 text-base font-bold tracking-tight text-indigo-600"
          >
            EventBook
          </Link>
          {isAuthenticated && (
            <div className="hidden min-w-0 border-l border-gray-200 pl-3 sm:block">
              <p className="truncate text-sm font-semibold text-gray-900">
                Welcome{user?.name ? `, ${user.name}` : ''}
              </p>
              <p className="truncate text-xs text-gray-600">{user?.email}</p>
            </div>
          )}
        </div>

        {/* Desktop navigation */}
        <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
          {navItems}
          {isAuthenticated ? (
            <Button onClick={handleLogout} variant="secondary" className="ml-2">
              Logout
            </Button>
          ) : (
            <div className="ml-2 flex items-center gap-2">
              <NavLink to="/login" className={navLinkClass}>
                Login
              </NavLink>
              <Link
                to="/register"
                className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
              >
                Sign Up
              </Link>
            </div>
          )}
        </nav>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((open) => !open)}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center justify-center rounded-md border border-gray-300 p-2 text-gray-700 hover:bg-gray-100 md:hidden"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {mobileMenuOpen ? (
              <path d="M18 6L6 18M6 6l12 12" />
            ) : (
              <path d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </div>

      {/* Mobile navigation */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-gray-200 bg-white px-4 py-3 md:hidden"
        >
          {isAuthenticated && (
            <div className="mb-3 border-b border-gray-100 pb-3 sm:hidden">
              <p className="text-sm font-semibold text-gray-900">
                Welcome{user?.name ? `, ${user.name}` : ''}
              </p>
              <p className="text-xs text-gray-600">{user?.email}</p>
            </div>
          )}

          <div className="flex flex-col gap-1">
            {navItems}
            {isAuthenticated ? (
              <Button
                onClick={handleLogout}
                variant="secondary"
                className="mt-2 w-full"
              >
                Logout
              </Button>
            ) : (
              <div className="mt-2 flex flex-col gap-2">
                <NavLink to="/login" className={navLinkClass} onClick={closeMenu}>
                  Login
                </NavLink>
                <Link
                  to="/register"
                  onClick={closeMenu}
                  className="block rounded-md bg-indigo-600 px-4 py-2 text-center text-sm font-medium text-white transition hover:bg-indigo-700"
                >
                  Sign Up
                </Link>
              </div>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}

export default Navbar;
