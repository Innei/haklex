import * as React from 'react';

export type PortalTheme = 'light' | 'dark';

export type PortalThemeContextType = {
  className: string;
  theme: PortalTheme;
};

export const PortalThemeContext = React.createContext<PortalThemeContextType>({
  className: '',
  theme: 'light',
});

const PortalContainerContext = React.createContext<Element | null>(null);
export const PortalContainerProvider = PortalContainerContext;

export function usePortalContainer(): Element {
  return React.use(PortalContainerContext) ?? document.body;
}

export function usePortalTheme() {
  return React.use(PortalThemeContext);
}
