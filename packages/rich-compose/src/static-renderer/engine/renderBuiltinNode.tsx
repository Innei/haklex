import {
  detailsClassNames,
  detailsStyles,
  getTagBgColor,
  LinkFavicon,
  RendererWrapper,
  RubyRenderer,
  semanticClassNames,
  type SharedStyleKey,
  sharedStyles,
} from '@haklex/rich-editor/static';
import { Link } from 'lucide-react';
import { createElement, type ReactNode } from 'react';

import { HtmlComment } from '../components/HtmlComment';

const shared = (key: SharedStyleKey): string => `${semanticClassNames[key]} ${sharedStyles[key]}`;
const headingClassNames = {
  h1: shared('headingH1'),
  h2: shared('headingH2'),
  h3: shared('headingH3'),
  h4: shared('headingH4'),
  h5: shared('headingH5'),
  h6: shared('headingH6'),
} as const;

export function textToSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replaceAll(/[^\s\w\u3000-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF-]/g, '')
    .replaceAll(/[\s_]+/g, '-')
    .replaceAll(/^-+|-+$/g, '');
}

export function claimSlug(base: string, claimed: Map<string, number>): string {
  if (!base) return '';
  let count = claimed.get(base) ?? 0;
  let slug = count === 0 ? base : `${base}-${count}`;
  while (count > 0 && claimed.has(slug)) {
    count += 1;
    slug = `${base}-${count}`;
  }
  claimed.set(base, count + 1);
  if (slug !== base) claimed.set(slug, Math.max(claimed.get(slug) ?? 0, 1));
  return slug;
}

function extractText(node: any): string {
  if (node.type === 'comment') return '';
  if (node.text) return node.text;
  if (node.children) return node.children.map(extractText).join('');
  return '';
}

const OPEN_QUOTE_RE = /^["'«‘“‹「『＂＇]/;
const CLOSE_QUOTE_RE = /["'»’”›」』＂＇]$/;

export function renderBuiltinNode(
  node: any,
  key: string,
  children: ReactNode[] | null,
  headingSlugs: Map<string, number>,
  textContent?: string,
  headingSlug?: string,
): ReactNode {
  switch (node.type) {
    case 'root': {
      return <>{children}</>;
    }
    case 'paragraph': {
      const align = node.format ? ({ textAlign: node.format } as const) : undefined;
      return (
        <p className={shared('paragraph')} key={key} style={align}>
          {children ?? <br />}
        </p>
      );
    }
    case 'heading': {
      const Tag = node.tag as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      const text = textContent || extractText(node);
      const baseSlug = textToSlug(text);
      const slug = headingSlug ?? claimSlug(baseSlug, headingSlugs);
      return (
        <Tag className={headingClassNames[Tag]} id={slug || undefined} key={key}>
          {slug && (
            <a className={shared('headingAnchor')} href={`#${slug}`} tabIndex={0}>
              <Link aria-hidden size={14} strokeWidth={2} />
            </a>
          )}
          {children}
        </Tag>
      );
    }
    case 'rich-quote':
    case 'quote': {
      const quoteText = (textContent || extractText(node)).trim();
      const hasOpenQuote = OPEN_QUOTE_RE.test(quoteText);
      const hasCloseQuote = CLOSE_QUOTE_RE.test(quoteText);
      const attribution = (node as any).attribution as string | null | undefined;
      return (
        <blockquote
          className={shared('quote')}
          data-no-close-quote={hasCloseQuote ? '' : undefined}
          data-no-open-quote={hasOpenQuote ? '' : undefined}
          key={key}
        >
          {children}
          {attribution && <footer className={shared('quoteAttribution')}>— {attribution}</footer>}
        </blockquote>
      );
    }
    case 'list': {
      const Tag = node.listType === 'number' ? 'ol' : 'ul';
      const cls =
        node.listType === 'number'
          ? shared('listOl')
          : node.listType === 'check'
            ? `${shared('checklist')} ${shared('listUl')}`
            : shared('listUl');
      return (
        <Tag className={cls} key={key} start={node.start !== 1 ? node.start : undefined}>
          {children}
        </Tag>
      );
    }
    case 'listitem': {
      const isChecklist = node.checked !== undefined;
      const hasNestedList = node.children?.some((c: any) => c.type === 'list');
      const value = typeof node.value === 'number' && node.value > 1 ? node.value : undefined;
      let cls: string;
      if (hasNestedList) {
        cls = shared('listNestedItem');
      } else if (isChecklist) {
        cls = node.checked
          ? `${shared('listItem')} ${shared('listItemChecked')}`
          : `${shared('listItem')} ${shared('listItemUnchecked')}`;
      } else {
        cls = shared('listItem');
      }
      return (
        <li className={cls} key={key} value={value}>
          {children}
        </li>
      );
    }
    case 'link': {
      return (
        <a
          className={shared('link')}
          href={node.url}
          key={key}
          rel={node.rel || 'noopener'}
          target={node.target || '_blank'}
        >
          <LinkFavicon href={node.url} />
          {children}
        </a>
      );
    }
    case 'autolink': {
      return (
        <a className={shared('link')} href={node.url} key={key} rel="noopener" target="_blank">
          <LinkFavicon href={node.url} />
          {children}
        </a>
      );
    }
    case 'horizontalrule': {
      return <hr className={shared('hr')} key={key} />;
    }
    case 'table': {
      return (
        <div className={shared('tableScrollableWrapper')} key={key}>
          <table className={shared('table')}>{children}</table>
        </div>
      );
    }
    case 'tablerow': {
      return <tr key={key}>{children}</tr>;
    }
    case 'tablecell': {
      const CellTag = node.headerState ? 'th' : 'td';
      const cls = node.headerState ? shared('tableCellHeader') : shared('tableCell');
      return (
        <CellTag className={cls} colSpan={node.colSpan > 1 ? node.colSpan : undefined} key={key}>
          {children}
        </CellTag>
      );
    }
    case 'details': {
      const summary = node.summary || '';
      return (
        <details
          className={`${detailsClassNames.details} ${detailsStyles.details}`}
          key={key}
          open={node.open || undefined}
        >
          <summary className={`${detailsClassNames.summary} ${detailsStyles.summary}`}>
            <span
              aria-hidden="true"
              className={`${detailsClassNames.chevron} ${detailsStyles.chevron}`}
            >
              <svg
                fill="none"
                height="20"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.5"
                viewBox="0 0 20 20"
                width="20"
              >
                <path d="M8 6L12 10L8 14" />
              </svg>
            </span>
            <span className={`${detailsClassNames.summaryText} ${detailsStyles.summaryText}`}>
              {summary}
            </span>
          </summary>
          <div className={`${detailsClassNames.content} ${detailsStyles.content}`}>{children}</div>
        </details>
      );
    }
    case 'spoiler': {
      return (
        <span className={shared('spoiler')} key={key} role="button" tabIndex={0}>
          {children}
        </span>
      );
    }
    case 'tag': {
      return (
        <span
          className={shared('tag')}
          key={key}
          style={{ backgroundColor: getTagBgColor(node.text) }}
        >
          {node.text}
        </span>
      );
    }
    case 'comment': {
      return <HtmlComment key={key} text={node.text ?? ''} />;
    }
    case 'ruby': {
      return createElement(RendererWrapper as any, {
        key,
        rendererKey: 'Ruby',
        defaultRenderer: RubyRenderer,
        props: {
          reading: node.reading ?? '',
          children,
        },
      });
    }
    case 'code': {
      return (
        <pre className="rich-code-block" key={key}>
          <code>{children}</code>
        </pre>
      );
    }
    case 'code-highlight': {
      return <span key={key}>{node.text}</span>;
    }
    case 'linebreak': {
      return <br key={key} />;
    }
    case 'tab': {
      return <span key={key}>{'  '}</span>;
    }
    default: {
      return null;
    }
  }
}
