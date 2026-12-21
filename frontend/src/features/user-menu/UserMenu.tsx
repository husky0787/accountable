import { useEffect, useRef, useState } from 'react';
import { LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { getUserInitials } from '../auth/authClient';
import { useTheme, type ThemePreference } from '../../theme';
import './UserMenu.css';

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  Icon: typeof Sun;
}> = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

export function UserMenu() {
  const { user, signOut } = useAuth();
  const { preference, setPreference } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const displayName = user?.display_name ?? user?.email ?? 'Account';
  const email = user?.email ?? '';
  const showSecondaryEmail = Boolean(email && email !== displayName);
  const initials = getUserInitials(displayName, email);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function handleSignOut() {
    setOpen(false);
    await signOut();
  }

  return (
    <div className="user-menu" ref={containerRef}>
      <button
        type="button"
        className="user-menu-trigger"
        aria-label={`User menu for ${displayName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        {initials}
      </button>

      {open && (
        <div className="user-menu-panel" role="menu" aria-label="User settings">
          <div className="user-menu-identity">
            <div className="user-menu-name">{displayName}</div>
            {showSecondaryEmail && (
              <div className="user-menu-email">{email}</div>
            )}
          </div>

          <div className="user-menu-section">
            <div className="user-menu-section-label">Theme</div>
            <div
              className="theme-segmented"
              role="group"
              aria-label="Theme preference"
            >
              {THEME_OPTIONS.map(({ value, label, Icon }) => {
                const active = preference === value;
                return (
                  <button
                    key={value}
                    type="button"
                    className={`theme-segment${active ? ' active' : ''}`}
                    aria-pressed={active}
                    onClick={() => setPreference(value)}
                  >
                    <Icon size={14} aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            role="menuitem"
            className="user-menu-signout"
            onClick={() => void handleSignOut()}
          >
            <LogOut size={15} aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
