import { useMemo } from 'preact/hooks';
import { getFaviconCandidates } from './url';

export const useAvatar = (url: string) => {
  return useMemo(() => {
    const candidates = getFaviconCandidates(url);
    return candidates[0] || '';
  }, [url]);
};
