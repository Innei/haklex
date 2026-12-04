import type { AlertRendererProps } from '@haklex/rich-editor/renderers';
import type { FC } from 'react';

import { ALERT_ICONS, ALERT_LABELS } from './alert-types';
import * as css from './styles.css';

export const AlertRenderer: FC<AlertRendererProps> = ({ type }) => {
  const Icon = ALERT_ICONS[type];
  const label = ALERT_LABELS[type];

  return (
    <div
      className={`${css.alertHeader} ${css.alertType({ type })} ${css.semanticClassNames.header} ${css.semanticTypeClassNames.header[type]}`}
    >
      <Icon className={`${css.alertIcon} ${css.semanticClassNames.icon}`} />
      <span className={`${css.alertLabel} ${css.semanticClassNames.label}`}>{label}</span>
    </div>
  );
};
