import * as React from 'react';

import type { PortalTheme } from './portal-context';
import { PortalThemeContext, usePortalTheme } from './portal-context';

export function PortalThemeProvider({
  className,
  theme,
  children,
}: {
  className: string;
  theme: PortalTheme;
  children?: React.ReactNode;
}) {
  return (
    <PortalThemeContext value={React.useMemo(() => ({ className, theme }), [className, theme])}>
      {children}
    </PortalThemeContext>
  );
}

export function PortalThemeWrapper({ children }: { children: React.ReactNode }) {
  const { className, theme } = usePortalTheme();
  if (!className) return children;
  return (
    <div
      suppressHydrationWarning
      className={className}
      data-theme={theme}
      style={{ display: 'contents' }}
    >
      {children}
    </div>
  );
}
