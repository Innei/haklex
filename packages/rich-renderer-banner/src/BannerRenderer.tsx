import type { BannerRendererProps } from '@haklex/rich-editor/renderers';
import type { FC } from 'react';

import { BANNER_ICONS } from './banner-types';
import * as css from './styles.css';

export const BannerRenderer: FC<BannerRendererProps> = ({ type }) => {
  const Icon = BANNER_ICONS[type];
  return (
    <span
      className={`${css.bannerIcon} ${css.bannerIconType({ type })} ${css.semanticClassNames.icon} ${css.semanticTypeClassNames.icon[type]}`}
    >
      <Icon height="1em" width="1em" />
    </span>
  );
};
