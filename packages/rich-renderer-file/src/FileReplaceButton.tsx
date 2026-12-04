import { ActionButton } from '@haklex/rich-editor-ui';
import { RefreshCw } from 'lucide-react';
import { useRef } from 'react';

import type { FileReplaceState } from './useFileReplace';

type FileReplaceButtonProps = Omit<FileReplaceState, 'available'>;

export function FileReplaceButton({
  handleReplaceFile,
  replacePercent,
  replacing,
}: FileReplaceButtonProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={fileInputRef}
        style={{ display: 'none' }}
        type="file"
        onChange={(e) => {
          void handleReplaceFile(e.currentTarget.files?.[0] ?? null);
          e.currentTarget.value = '';
        }}
      />
      <ActionButton
        disabled={replacing}
        size="md"
        variant="outline"
        onClick={() => fileInputRef.current?.click()}
      >
        <RefreshCw />
        {replacing ? `Uploading ${replacePercent}%` : 'Replace file…'}
      </ActionButton>
    </>
  );
}
