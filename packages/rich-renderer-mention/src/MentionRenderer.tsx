import type { ReactNode } from 'react';

import { ExtraPlatformContext, useExtraPlatforms } from './ExtraPlatformContext';
import type { MentionPlatformMeta } from './mention-platforms';
import { platformMetaMap } from './mention-platforms';
import * as styles from './styles.css';

export interface MentionRendererProps {
  displayName?: string;
  handle: string;
  platform: string;
}

export function MentionPlatformProvider({
  platforms,
  children,
}: {
  platforms: Record<string, MentionPlatformMeta>;
  children: ReactNode;
}) {
  return <ExtraPlatformContext value={platforms}>{children}</ExtraPlatformContext>;
}

export function MentionRenderer({ platform, handle, displayName }: MentionRendererProps) {
  const extraPlatforms = useExtraPlatforms();
  const normalizedHandle = handle.replace(/^@+/, '');
  const meta = platformMetaMap[platform] ?? extraPlatforms[platform];
  const label = displayName || normalizedHandle;

  if (meta) {
    return (
      <span className={`${styles.mention} ${styles.semanticClassNames.mention}`}>
        <span
          aria-hidden
          className={`${styles.mentionIcon} ${styles.semanticClassNames.mentionIcon}`}
        >
          {meta.icon}
        </span>
        <a
          className={`${styles.mentionHandle} ${styles.semanticClassNames.mentionHandle}`}
          href={meta.getUrl(normalizedHandle)}
          rel="noopener noreferrer"
          target="_blank"
        >
          {label}
        </a>
      </span>
    );
  }

  return (
    <span
      className={`${styles.mention} ${styles.semanticClassNames.mention} ${styles.mentionPlain} ${styles.semanticClassNames.mentionPlain}`}
    >
      <span className={`${styles.mentionHandle} ${styles.semanticClassNames.mentionHandle}`}>
        @{label}
      </span>
    </span>
  );
}
