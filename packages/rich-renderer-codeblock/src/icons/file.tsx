import type { FC, ReactNode } from 'react';
import { useMemo } from 'react';

import { getFileIconSvg } from './file-icon-map';

export interface FileIconProps {
  /** Optional class for the wrapper (e.g. consumer styles). */
  className?: string;
  /** Fallback when no icon is found. Default "F". */
  fallback?: ReactNode;
  filename: string;
  size?: number;
}

export const FileIcon: FC<FileIconProps> = ({ filename, size = 16, className, fallback = 'F' }) => {
  const html = useMemo(() => getFileIconSvg(filename), [filename]);

  const wrapperStyle = {
    width: size,
    height: size,
    display: 'inline-flex' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    opacity: html ? 1 : 0.5,
    fontSize: size * 0.6,
  };

  if (!html) {
    return (
      <span className={className} style={wrapperStyle}>
        {fallback}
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
