import { SiGithub, SiTelegram, SiX, SiZhihu } from '@icons-pack/react-simple-icons';

import * as styles from './styles.css';

export interface MentionPlatformMeta {
  getUrl: (handle: string) => string;
  icon: React.ReactNode;
  label: string;
}

const GitHubIcon = (
  <SiGithub
    className={`${styles.mentionIconGitHub} ${styles.semanticClassNames.mentionIconGitHub}`}
    size="1em"
  />
);
const TwitterIcon = <SiX color="#1DA1F2" size="1em" />;
const TelegramIcon = <SiTelegram color="#2AABEE" size="1em" />;
const ZhihuIcon = <SiZhihu color="#0084FF" size="1em" />;

export const platformMetaMap: Record<string, MentionPlatformMeta> = {
  GH: {
    label: 'GitHub',
    icon: GitHubIcon,
    getUrl: (handle) => `https://github.com/${encodeURIComponent(handle)}`,
  },
  TW: {
    label: 'X',
    icon: TwitterIcon,
    getUrl: (handle) => `https://twitter.com/${encodeURIComponent(handle)}`,
  },
  TG: {
    label: 'Telegram',
    icon: TelegramIcon,
    getUrl: (handle) => `https://t.me/${encodeURIComponent(handle)}`,
  },
  ZH: {
    label: 'Zhihu',
    icon: ZhihuIcon,
    getUrl: (handle) => `https://www.zhihu.com/people/${encodeURIComponent(handle)}`,
  },
};

export const platformKeys = Object.keys(platformMetaMap);
