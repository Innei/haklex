import type { ReactElement } from 'react';
import { useEffect, useMemo, useState } from 'react';

import type { CodeBlockChrome } from './CodeBlockCard';
import { CodeBlockCard } from './CodeBlockCard';
import { normalizeLanguage } from './constants';
import { highlightCode } from './highlight';
import * as styles from './styles.css';

export type { CodeBlockChrome } from './CodeBlockCard';
export type { HighlightColorScheme } from './highlight';
export type { CodeLanguage } from './languages';

export interface CodeBlockProps {
  chrome?: CodeBlockChrome;
  className?: string;
  code: string;
  collapsible?: boolean;
  language?: string;
  showCopyButton?: boolean;
  showLineNumbers?: boolean;
}

export function CodeBlock({
  chrome,
  className,
  collapsible = true,
  code,
  language,
  showCopyButton = true,
  showLineNumbers = false,
}: CodeBlockProps): ReactElement {
  const normalizedLanguage = normalizeLanguage(language);
  const [highlighted, setHighlighted] = useState<{
    code: string;
    html: string;
    language: string;
  } | null>(null);
  const html =
    highlighted && highlighted.code === code && highlighted.language === normalizedLanguage
      ? highlighted.html
      : null;

  useEffect(() => {
    let cancelled = false;

    highlightCode(code, normalizedLanguage)
      .then((result) => {
        if (!cancelled) setHighlighted({ code, html: result, language: normalizedLanguage });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [code, normalizedLanguage]);

  const fallbackLines = useMemo(() => {
    const seen = new Map<string, number>();
    return code.split('\n').map((line) => {
      const occurrence = seen.get(line) ?? 0;
      seen.set(line, occurrence + 1);
      return { key: `${occurrence}:${line}`, line };
    });
  }, [code]);

  const linedClassName = [
    showLineNumbers && styles.lined,
    showLineNumbers && styles.linedWithNumbers,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <CodeBlockCard
      static
      chrome={chrome}
      className={className}
      code={code}
      collapsible={collapsible}
      language={language}
      showCopyButton={showCopyButton}
    >
      {html ? (
        <div className={linedClassName} dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <pre className={linedClassName}>
          <code>
            {fallbackLines.map(({ key, line }) => (
              <span className="line" key={key}>
                {line}
              </span>
            ))}
          </code>
        </pre>
      )}
    </CodeBlockCard>
  );
}
