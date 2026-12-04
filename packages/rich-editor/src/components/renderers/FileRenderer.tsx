import { fileMetaText } from '../../utils/file-meta';

export interface FileRendererProps {
  display?: 'block' | 'inline';
  ext?: string;
  mimeType?: string;
  name: string;
  nodeKey?: string;
  size?: number;
  src: string;
}

export function FileRenderer({ src, name, size, ext, display }: FileRendererProps) {
  if (display === 'inline') {
    return (
      <a
        className="rich-file-chip"
        download={name}
        href={src || undefined}
        rel="noopener noreferrer"
        target="_blank"
      >
        {name}
      </a>
    );
  }

  const meta = fileMetaText(name, size, ext);

  return (
    <a
      className="rich-file-card"
      download={name}
      href={src || undefined}
      rel="noopener noreferrer"
      target="_blank"
    >
      <span className="rich-file-card-name">{name}</span>
      {meta && <span className="rich-file-card-meta">{meta}</span>}
    </a>
  );
}
