import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useLayoutEffect, useRef } from 'react';

import {
  type AgentStreamMode,
  createAgentStreamPlayer,
  type PlaybackState,
  type PlayerOptions,
} from './player';

export interface AgentStreamPluginProps {
  agentName?: string;
  backlogSeconds?: number;
  charsPerSecond?: number;
  maxSeconds?: number;
  mode?: AgentStreamMode;
  onPlaybackChange?: (state: PlaybackState) => void;
  scrollContainer?: HTMLElement | null | { current: HTMLElement | null };
}

const resolveContainer = (container: AgentStreamPluginProps['scrollContainer']) =>
  container && 'current' in container ? container.current : (container ?? null);

export function AgentStreamPlugin({
  agentName = 'AI',
  backlogSeconds = 6,
  charsPerSecond = 80,
  maxSeconds = 3,
  mode = 'highlight',
  onPlaybackChange,
  scrollContainer,
}: AgentStreamPluginProps) {
  const [editor] = useLexicalComposerContext();
  const optionsRef = useRef<() => PlayerOptions>(null!);
  useLayoutEffect(() => {
    optionsRef.current = () => ({
      agentName,
      backlogSeconds,
      charsPerSecond,
      maxSeconds,
      mode,
      onPlaybackChange,
      scrollContainer: resolveContainer(scrollContainer),
    });
  });

  useEffect(() => {
    const player = createAgentStreamPlayer(editor, () => optionsRef.current());
    return player.dispose;
  }, [editor]);

  return null;
}
