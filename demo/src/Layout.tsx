import type { ColorScheme, RichEditorVariant } from '@haklex/rich-editor';
import { DialogStackProvider } from '@haklex/rich-editor-ui';
import { PollDataProvider } from '@haklex/rich-ext-poll';
import { Menu } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';

import { Logo } from './components/Logo';
import { CommandPalette } from './components/shell/CommandPalette';
import type { ThemeMode } from './components/shell/Sidebar';
import { Sidebar } from './components/shell/Sidebar';
import { ThemeContext } from './context/ThemeContext';
import { SetVariantContext, VariantContext } from './context/VariantContext';
import { mockPollAdapter } from './fixtures/mock-poll-adapter';

function useSystemColorScheme(): ColorScheme {
  const [scheme, setScheme] = useState<ColorScheme>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setScheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return scheme;
}

export function Layout() {
  const location = useLocation();
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const [variant, setVariant] = useState<RichEditorVariant>('article');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const systemScheme = useSystemColorScheme();
  const resolved: ColorScheme = themeMode === 'system' ? systemScheme : themeMode;

  // Close the mobile drawer whenever the route (path or query) changes.
  const routeKey = `${location.pathname}${location.search}`;
  const [drawerRouteKey, setDrawerRouteKey] = useState(routeKey);
  if (drawerRouteKey !== routeKey) {
    setDrawerRouteKey(routeKey);
    setDrawerOpen(false);
  }

  useLayoutEffect(() => {
    if (!location.hash && mainRef.current) mainRef.current.scrollTop = 0;
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const previousBodyMargin = document.body.style.margin;
    document.body.style.margin = '0';
    return () => {
      document.body.style.margin = previousBodyMargin;
    };
  }, []);

  return (
    <ThemeContext value={resolved}>
      <DialogStackProvider>
        <PollDataProvider adapter={mockPollAdapter}>
          <div className="app" data-drawer={drawerOpen ? 'open' : 'closed'} data-theme={resolved}>
            <header className="mobile-bar">
              <button
                aria-expanded={drawerOpen}
                aria-label="Open navigation"
                className="icon-btn"
                type="button"
                onClick={() => setDrawerOpen(true)}
              >
                <Menu size={18} />
              </button>
              <Link className="sidebar-brand" to="/editor">
                <Logo size={20} />
                haklex
              </Link>
            </header>
            <div aria-hidden="true" className="drawer-scrim" onClick={() => setDrawerOpen(false)} />
            <Sidebar
              themeMode={themeMode}
              onOpenSearch={() => setPaletteOpen(true)}
              onThemeModeChange={setThemeMode}
            />
            <main className="app-main" ref={mainRef}>
              <SetVariantContext value={setVariant}>
                <VariantContext value={variant}>
                  <Outlet />
                </VariantContext>
              </SetVariantContext>
            </main>
            {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
          </div>
        </PollDataProvider>
      </DialogStackProvider>
    </ThemeContext>
  );
}
