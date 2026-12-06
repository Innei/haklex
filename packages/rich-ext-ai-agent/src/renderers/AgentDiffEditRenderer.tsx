import { ActionButton } from '@haklex/rich-editor-ui';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import type { SerializedLexicalNode } from 'lexical';
import { Check, X } from 'lucide-react';
import type { ReactElement } from 'react';

import { getAgentDiffReviewController } from '../plugins/diff-node-controller';
import {
  hunkAccept,
  hunkBody,
  hunkGutter,
  hunkReject,
  hunkRoot,
} from '../plugins/diff-review-overlay.css';
import { AgentDiffStack } from './AgentDiffRenderer';

interface AgentDiffEditRendererProps {
  batchId: string;
  diffEntryId: string;
  nodeKey: string;
  opType: 'insert' | 'replace' | 'delete';
  originalNode?: SerializedLexicalNode | null;
  proposedNode?: SerializedLexicalNode | null;
}

export function AgentDiffEditRenderer({
  batchId,
  diffEntryId,
  nodeKey,
  originalNode,
  proposedNode,
}: AgentDiffEditRendererProps): ReactElement {
  const [editor] = useLexicalComposerContext();
  const actions = getAgentDiffReviewController(editor);

  return (
    <div className={hunkRoot}>
      <div className={hunkBody}>
        <AgentDiffStack originalNode={originalNode} proposedNode={proposedNode} />
      </div>

      <div aria-label="Review change" className={hunkGutter} role="group">
        <ActionButton
          icon
          aria-label="Reject change"
          className={hunkReject}
          size="sm"
          title="Reject change"
          variant="ghost"
          onClick={() => actions?.rejectNode(nodeKey, batchId, diffEntryId)}
        >
          <X />
        </ActionButton>
        <ActionButton
          icon
          aria-label="Accept change"
          className={hunkAccept}
          size="sm"
          title="Accept change"
          variant="ghost"
          onClick={() => actions?.acceptNode(nodeKey, batchId, diffEntryId)}
        >
          <Check />
        </ActionButton>
      </div>
    </div>
  );
}
