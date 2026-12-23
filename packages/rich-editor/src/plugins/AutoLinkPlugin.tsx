import { createLinkMatcherWithRegExp, type LinkMatcher } from '@lexical/link';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect } from 'react';

import { registerAutoLinkOutsideCode } from './auto-link-outside-code';

const URL_REGEX = /https?:\/\/(?:www\.)?[\w#%+.:=@~-]{1,256}\.[A-Za-z]{2}[\w#%&()+./:=?@~-]*/;

const EMAIL_REGEX = /(?:[\w%+.-]+@[\d.a-z-]+\.[a-z]{2,})/i;

const URL_MATCHER = createLinkMatcherWithRegExp(URL_REGEX);
const EMAIL_MATCHER = createLinkMatcherWithRegExp(EMAIL_REGEX, (text: string) => `mailto:${text}`);

const DEFAULT_MATCHERS: LinkMatcher[] = [URL_MATCHER, EMAIL_MATCHER];

interface AutoLinkPluginProps {
  matchers?: LinkMatcher[];
}

export function AutoLinkPlugin({ matchers }: AutoLinkPluginProps) {
  const [editor] = useLexicalComposerContext();

  useEffect(
    () => registerAutoLinkOutsideCode(editor, matchers ?? DEFAULT_MATCHERS),
    [editor, matchers],
  );

  return null;
}
