import { createContext, use } from 'react';

export interface FootnoteDefinitionsContextValue {
  definitions: Record<string, string>;
  displayNumberMap: Record<string, number>;
}

export const FootnoteDefinitionsContext = createContext<FootnoteDefinitionsContextValue>({
  definitions: {},
  displayNumberMap: {},
});

export function useFootnoteDefinitions(): FootnoteDefinitionsContextValue {
  return use(FootnoteDefinitionsContext);
}

export function useFootnoteContent(identifier: string): string | undefined {
  const { definitions } = use(FootnoteDefinitionsContext);
  return definitions[identifier];
}

export function useFootnoteDisplayNumber(identifier: string): number | undefined {
  const { displayNumberMap } = use(FootnoteDefinitionsContext);
  return displayNumberMap[identifier];
}
