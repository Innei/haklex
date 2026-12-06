import { TooltipContent, TooltipRoot, TooltipTrigger } from '@haklex/rich-editor-ui';
import type { HTMLAttributes } from 'react';

import { semanticClassNames, sharedStyles } from '../../styles/shared.css';
import { clsx } from '../utils';
import { useFootnoteRef } from './FootnoteStaticRenderer';

export interface FootnoteRendererProps {
  identifier: string;
}

export function FootnoteRenderer({ identifier }: FootnoteRendererProps) {
  const { anchorProps, content, label } = useFootnoteRef(identifier);

  return (
    <span className={clsx(semanticClassNames.footnoteRefWrapper, sharedStyles.footnoteRefWrapper)}>
      <TooltipRoot>
        <TooltipTrigger
          render={(props: HTMLAttributes<HTMLElement>) => (
            <a {...props} {...anchorProps}>
              {label}
            </a>
          )}
        />
        {content ? <TooltipContent>{content}</TooltipContent> : null}
      </TooltipRoot>
    </span>
  );
}
