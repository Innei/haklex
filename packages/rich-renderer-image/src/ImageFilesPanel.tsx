import { useAtomValue } from 'jotai';
import { useEffect, useState } from 'react';

import { srcAtom } from './atoms';
import * as controls from './controls.css';
import type { ImageFileEntry } from './ImageHostContext';
import { useImageHost } from './ImageHostContext';
import { useReplaceImage } from './useReplaceImage';

/** The images already stored with the document, newest first as the host lists them. */
export function ImageFilesPanel({
  listFiles,
  onDone,
}: {
  listFiles: () => Promise<ImageFileEntry[]>;
  onDone: () => void;
}) {
  const { labels } = useImageHost();
  const current = useAtomValue(srcAtom);
  const { replaceWithUrl } = useReplaceImage();
  const [files, setFiles] = useState<ImageFileEntry[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    listFiles().then(
      (list) => live && setFiles(list.filter((entry) => entry.src !== current)),
      (error: unknown) => live && setFailed(error instanceof Error ? error.message : String(error)),
    );
    return () => {
      live = false;
    };
  }, [current, listFiles]);

  return (
    <div className={controls.panelSection}>
      <span className={controls.panelLabel}>{labels.fromFiles}</span>
      {failed ? (
        <span className={controls.panelHint} role="alert">
          {failed}
        </span>
      ) : files === null ? (
        <span className={controls.panelHint}>{labels.filesLoading}</span>
      ) : files.length === 0 ? (
        <span className={controls.panelHint} data-files-empty="">
          {labels.filesEmpty}
        </span>
      ) : (
        <div className={controls.fileGrid}>
          {files.map((entry) => (
            <button
              className={controls.fileButton}
              data-src={entry.src}
              key={entry.src}
              title={entry.name}
              type="button"
              onClick={() => {
                void replaceWithUrl(entry.src, 'menu', entry).then((ok) => ok && onDone());
              }}
            >
              <img alt="" className={controls.fileThumb} loading="lazy" src={entry.src} />
              <span className={controls.fileName}>{entry.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
