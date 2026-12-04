import { highlightCode } from '@haklex/rich-editor-ui';
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useColorScheme } from '../../context/ColorSchemeContext';
import { useVariant } from '../../context/RendererConfigContext';
import { occurrenceKeys } from '../../utils/occurrence-keys';

interface HighlightResult {
  code: string;
  html: string;
  language: string;
  theme: 'dark' | 'light';
}

export interface CodeBlockRendererProps {
  code: string;
  cursorPlacement?: 'start' | 'end';
  editable?: boolean;
  language: string;
  onCodeChange?: (code: string) => void;
  onDelete?: () => void;
  onExitBlock?: (direction: 'before' | 'after') => void;
  onLanguageChange?: (language: string) => void;
  selected?: boolean;
  showLineNumbers?: boolean;
}

export function CodeBlockRenderer({
  code,
  language,
  showLineNumbers: showLineNumbersProp,
}: CodeBlockRendererProps) {
  const variant = useVariant();
  const showLineNumbers = showLineNumbersProp ?? (variant !== 'comment' && variant !== 'chat');
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? 'dark' : 'light';
  const [highlighted, setHighlighted] = useState<HighlightResult | null>(null);
  const highlightedHtml =
    highlighted?.code === code && highlighted.language === language && highlighted.theme === theme
      ? highlighted.html
      : null;
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let cancelled = false;

    highlightCode(code, language, theme)
      .then((html: string) => {
        if (!cancelled) {
          setHighlighted({ code, language, theme, html });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHighlighted(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code, language, theme]);

  useEffect(() => {
    return () => clearTimeout(copyTimerRef.current);
  }, []);

  const handleCopy = useCallback(() => {
    navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopied(true);
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  }, [code]);

  const header = language ? (
    <div className="rich-code-block-header">
      <span className="rich-code-block-lang">{language}</span>
      <button
        aria-label={copied ? 'Copied to clipboard' : 'Copy code'}
        className="rich-code-block-copy"
        type="button"
        onClick={handleCopy}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  ) : null;

  const gutterStyle = useMemo(
    () =>
      ({ '--rc-ln-digits': Math.max(2, String(code.split('\n').length).length) }) as CSSProperties,
    [code],
  );

  const wrapperClass = showLineNumbers
    ? 'rich-code-block rich-code-block-numbered'
    : 'rich-code-block';

  if (highlightedHtml) {
    return (
      <div className={wrapperClass} style={gutterStyle}>
        {header}
        <div dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
      </div>
    );
  }

  const lines = code.split('\n');
  const lineKeys = occurrenceKeys(lines);
  return (
    <div className={wrapperClass} style={gutterStyle}>
      {header}
      <pre>
        <code>
          {lines.map((line, i) => (
            <span className="line" key={lineKeys[i]}>
              {line}
              {i < lines.length - 1 ? '\n' : ''}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
