/** Every word the image chrome shows. Hosts pass their own (a translation) through ImageHostProvider. */
export interface ImageLabels {
  addCaption: string;
  addImage: string;
  alt: string;
  altHint: string;
  altMissing: string;
  altPlaceholder: string;
  cancel: string;
  caption: string;
  center: string;
  clipboardEmpty: string;
  comment: string;
  copied: string;
  copy: string;
  copyFailed: string;
  decorative: string;
  decorativeHint: string;
  delete: string;
  deleted: string;
  download: string;
  dropToReplace: string;
  duplicate: string;
  filesEmpty: string;
  filesLoading: string;
  fromFiles: string;
  fromLink: string;
  heightPx: string;
  keepCurrent: string;
  left: string;
  linkInvalid: string;
  linkLoadFailed: string;
  linkPlaceholder: string;
  loadFailed: string;
  missing: (name: string) => string;
  more: string;
  notReplaced: string;
  openOriginal: string;
  paste: string;
  position: string;
  reload: string;
  replace: string;
  replaced: string;
  replaceHint: string;
  right: string;
  saveFailed: (name: string, reason: string) => string;
  saving: (name: string) => string;
  toolbar: string;
  tryAgain: string;
  undo: string;
  upload: string;
  viewFull: string;
  width: string;
  widthAuto: string;
  widthNatural: string;
  widthPercent: string;
  widthPx: string;
  wrapLeft: string;
  wrapRight: string;
}

export const DEFAULT_IMAGE_LABELS: ImageLabels = {
  addCaption: 'Add a caption',
  addImage: 'Add an image',
  alt: 'Alt',
  altMissing: 'No alt text',
  altPlaceholder: 'Describe the image',
  altHint: 'Saved as you type · Esc reverts',
  cancel: 'Cancel',
  caption: 'Caption',
  center: 'Center',
  clipboardEmpty: 'There is no image on the clipboard',
  comment: 'Comment on image',
  copied: 'Image copied',
  copy: 'Copy image',
  copyFailed: 'The image could not be copied',
  decorative: 'Decorative',
  decorativeHint: 'Screen readers skip it; no alt text needed',
  delete: 'Delete',
  deleted: 'Image deleted',
  download: 'Download',
  dropToReplace: 'Drop to replace this image',
  duplicate: 'Duplicate',
  filesEmpty: 'No other images in this document yet',
  filesLoading: 'Loading…',
  fromFiles: 'From this document’s files',
  fromLink: 'From a link…',
  heightPx: 'Height in pixels',
  keepCurrent: 'Keep current',
  left: 'Left',
  linkInvalid: 'Enter an image link',
  linkLoadFailed: 'That link did not load as an image',
  linkPlaceholder: 'https://…',
  loadFailed: 'Image failed to load',
  missing: (name) => `${name} could not be loaded`,
  more: 'More actions',
  notReplaced: 'The image was removed before the new file was saved',
  openOriginal: 'Open original',
  paste: 'Paste from clipboard',
  position: 'Position',
  reload: 'Reload',
  replace: 'Replace',
  replaced: 'Image replaced',
  replaceHint: 'Or drop an image on this one. Alt text, caption, size and position stay.',
  right: 'Right',
  saveFailed: (name, reason) => `${name} was not saved: ${reason}`,
  saving: (name) => `Saving ${name}`,
  toolbar: 'Image',
  tryAgain: 'Try again',
  undo: 'Undo',
  upload: 'Upload from computer',
  viewFull: 'View full size',
  width: 'Width',
  widthAuto: 'Auto',
  widthNatural: 'Natural size, up to the column',
  widthPercent: 'Width, percent of the column',
  widthPx: 'Width in pixels',
  wrapLeft: 'Wrap left',
  wrapRight: 'Wrap right',
};
