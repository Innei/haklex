import {
  ActionButton,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Popover,
  PopoverPanel,
  PopoverTrigger,
  TextInput,
} from '@haklex/rich-editor-ui';
import { useAtom, useAtomValue } from 'jotai';
import {
  ChevronDown,
  ClipboardPaste,
  FolderOpen,
  ImageIcon,
  ImageUp,
  Link,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';

import { dropTargetAtom, openPanelAtom, srcAtom } from './atoms';
import * as controls from './controls.css';
import { isUsableImageSrc } from './image-file';
import { ImageFilesPanel } from './ImageFilesPanel';
import { useImageHost } from './ImageHostContext';
import { stopMouseDown } from './stop-mouse-down';
import * as styles from './styles.css';
import { useReplaceImage } from './useReplaceImage';
import { useReplaceImageDialog } from './useReplaceImageDialog';

function LinkPanel({ onDone }: { onDone: () => void }) {
  const { labels } = useImageHost();
  const current = useAtomValue(srcAtom);
  const { replaceWithUrl } = useReplaceImage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(/^data:/i.test(current) ? '' : current);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const src = value.trim();
    if (!isUsableImageSrc(src)) {
      setError(labels.linkInvalid);
      return;
    }
    if (src === current) {
      onDone();
      return;
    }
    if (await replaceWithUrl(src, 'menu')) onDone();
    else setError(labels.linkLoadFailed);
  };

  return (
    <form
      className={controls.panelSection}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className={controls.panelLabel}>{labels.fromLink.replace(/…$/, '')}</label>
      <div className={controls.linkRow}>
        <TextInput
          autoFocus
          aria-invalid={error ? true : undefined}
          inputMode="url"
          invalid={!!error}
          placeholder={labels.linkPlaceholder}
          ref={inputRef}
          type="text"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
        />
        <ActionButton size="md" type="submit" variant="solid">
          {labels.replace}
        </ActionButton>
      </div>
      {error && (
        <span className={controls.panelHint} data-link-error="" role="alert">
          {error}
        </span>
      )}
    </form>
  );
}

/** The toolbar's Replace menu; `empty` draws it as the dashed "Add an image" box of an image with no file yet. */
export function ImageReplaceMenu({ variant = 'toolbar' }: { variant?: 'empty' | 'toolbar' }) {
  const { labels, fileSourcesDisabled, listFiles } = useImageHost();
  const [panel, setPanel] = useAtom(openPanelAtom);
  const openReplaceDialog = useReplaceImageDialog();
  const { pasteFromClipboard } = useReplaceImage();
  const fileDisabled = !!fileSourcesDisabled;
  const dropTarget = useAtomValue(dropTargetAtom);

  return (
    <span className={controls.replaceWrap}>
      <DropdownMenu
        open={panel === 'replace'}
        onOpenChange={(open) => setPanel(open ? 'replace' : null)}
      >
        {variant === 'empty' ? (
          <DropdownMenuTrigger
            render={
              <button
                className={`${styles.editPlaceholder} ${styles.semanticClassNames.editPlaceholder}`}
                data-drop-target={dropTarget ? '' : undefined}
                type="button"
                onMouseDown={stopMouseDown}
              />
            }
          >
            <ImageIcon size={24} />
            <span>{labels.addImage}</span>
          </DropdownMenuTrigger>
        ) : (
          <DropdownMenuTrigger
            render={
              <ActionButton
                aria-label={labels.replace}
                className={controls.triggerButton}
                size="md"
                onMouseDown={stopMouseDown}
              />
            }
          >
            <ImageUp className={controls.triggerIcon} />
            <span>{labels.replace}</span>
            <ChevronDown className={controls.chevron} />
          </DropdownMenuTrigger>
        )}
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            data-source="upload"
            disabled={fileDisabled}
            shortcut="Mod+O"
            onClick={() => void openReplaceDialog('menu')}
          >
            <Upload />
            {labels.upload}
          </DropdownMenuItem>
          <DropdownMenuItem
            data-source="paste"
            disabled={fileDisabled}
            onClick={() => void pasteFromClipboard()}
          >
            <ClipboardPaste />
            {labels.paste}
          </DropdownMenuItem>
          <DropdownMenuItem data-source="link" onClick={() => setPanel('link')}>
            <Link />
            {labels.fromLink}
          </DropdownMenuItem>
          {listFiles && (
            <DropdownMenuItem data-source="files" onClick={() => setPanel('files')}>
              <FolderOpen />
              {labels.fromFiles}
            </DropdownMenuItem>
          )}
          <div className={controls.menuHint} data-file-sources={fileDisabled ? 'disabled' : 'on'}>
            {fileSourcesDisabled ?? labels.replaceHint}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      <Popover open={panel === 'link'} onOpenChange={(open) => setPanel(open ? 'link' : null)}>
        <PopoverTrigger render={<span aria-hidden className={controls.anchor} />} />
        <PopoverPanel align="start" className={controls.panel} side="bottom" size="lg">
          <LinkPanel onDone={() => setPanel(null)} />
        </PopoverPanel>
      </Popover>
      {listFiles && (
        <Popover open={panel === 'files'} onOpenChange={(open) => setPanel(open ? 'files' : null)}>
          <PopoverTrigger render={<span aria-hidden className={controls.anchor} />} />
          <PopoverPanel align="start" className={controls.panel} side="bottom" size="lg">
            <ImageFilesPanel listFiles={listFiles} onDone={() => setPanel(null)} />
          </PopoverPanel>
        </Popover>
      )}
    </span>
  );
}
