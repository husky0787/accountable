import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Moon, Plus, Sun } from 'lucide-react';
import { useTheme } from '../theme';

interface LayoutProps {
  onNewDeal: () => void;
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/organizations', label: 'Organizations' },
  { to: '/contacts', label: 'Contacts' },
  { to: '/deals', label: 'Deals' },
  { to: '/pipeline', label: 'Pipeline' },
];

export function Layout({ onNewDeal, children }: LayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <Link to="/" className="brand-mark">
            <span className="brand-dot" aria-hidden="true" />
            Accountable
          </Link>
          <span className="brand-tagline">Calm daily sales ledger</span>
        </div>

        <nav className="nav-links" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `nav-link${isActive ? ' active' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-secondary theme-toggle"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? (
              <>
                <Sun size={16} aria-hidden="true" />
                Light
              </>
            ) : (
              <>
                <Moon size={16} aria-hidden="true" />
                Dark
              </>
            )}
          </button>

          <button type="button" className="btn btn-primary" onClick={onNewDeal}>
            <Plus size={16} aria-hidden="true" />
            New deal
          </button>
        </div>
      </header>

      <main>{children}</main>
    </div>
  );
}
