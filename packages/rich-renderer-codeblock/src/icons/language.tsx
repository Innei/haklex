import type { FC } from 'react';
import { useMemo } from 'react';

import * as styles from '../styles.css';
import { getLanguageIconSvg } from './language-icon-map';

export const LanguageIcon: FC<{
  language: string;
  size?: number;
  className?: string;
}> = ({
  language,
  size = 14,
  className = `${styles.langIcon} ${styles.semanticClassNames.langIcon}`,
}) => {
  const html = useMemo(() => getLanguageIconSvg(language), [language]);

  if (!html) {
    return (
      <span
        className={className}
        style={{
          width: size,
          height: size,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: 0.6,
          fontSize: size * 0.6,
        }}
      >
        •
      </span>
    );
  }

  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
      style={{ width: size, height: size }}
    />
  );
};
