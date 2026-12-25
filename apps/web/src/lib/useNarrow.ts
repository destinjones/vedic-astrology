import { useSyncExternalStore } from 'react';

const query = typeof matchMedia === 'function' ? matchMedia('(max-width: 560px)') : null;

const subscribe = (run: () => void) => {
  query?.addEventListener('change', run);
  return () => query?.removeEventListener('change', run);
};

/** True on a phone-sized window, for drawings that need other proportions there to keep their labels readable. */
export const useNarrow = () => useSyncExternalStore(subscribe, () => query?.matches ?? false, () => false);
