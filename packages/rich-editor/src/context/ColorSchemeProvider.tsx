import type { ReactNode } from 'react';

import type { ColorScheme } from './ColorSchemeContext';
import { ColorSchemeContext } from './ColorSchemeContext';

export function ColorSchemeProvider({
  colorScheme,
  children,
}: {
  colorScheme: ColorScheme;
  children: ReactNode;
}) {
  return <ColorSchemeContext value={colorScheme}>{children}</ColorSchemeContext>;
}
