import { useSyncExternalStore } from 'react';

import type { KbdPlatform } from './keys';
import { detectPlatform } from './keys';

const subscribe = () => () => {};
const clientPlatform = () =>
  detectPlatform(typeof navigator === 'undefined' ? undefined : navigator);
const serverPlatform = (): KbdPlatform => 'other';

export function useKbdPlatform(): KbdPlatform {
  return useSyncExternalStore(subscribe, clientPlatform, serverPlatform);
}
