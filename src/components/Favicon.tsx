import { useState } from 'preact/hooks';
import { getDomainHost, getFaviconCandidates } from '@src/util/url';
import { IconGlobe } from './Icons';

interface FaviconProps {
  url: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-5 w-5 text-[10px]',
  md: 'h-7 w-7 text-xs',
  lg: 'h-9 w-9 text-sm',
};

const loadedFaviconUrls = new Set<string>();
const failedFaviconUrls = new Set<string>();

function findNextCandidateIndex(candidates: string[], startAt = 0): number {
  for (let i = startAt; i < candidates.length; i += 1) {
    if (!failedFaviconUrls.has(candidates[i])) return i;
  }
  return candidates.length;
}

export const Favicon = ({ url, size = 'md', className = '' }: FaviconProps) => {
  const host = getDomainHost(url);
  const candidates = getFaviconCandidates(url);
  const firstValidIdx = findNextCandidateIndex(candidates, 0);

  const [loadState, setLoadState] = useState<{
    host: string;
    idx: number;
    loadedSrc: string;
  }>(() => ({
    host,
    idx: firstValidIdx,
    loadedSrc:
      candidates[firstValidIdx] && loadedFaviconUrls.has(candidates[firstValidIdx])
        ? candidates[firstValidIdx]
        : '',
  }));

  const activeIdx = loadState.host === host ? loadState.idx : firstValidIdx;
  const src = candidates[activeIdx];
  const isLoaded = Boolean(
    src && (loadedFaviconUrls.has(src) || (loadState.host === host && loadState.loadedSrc === src))
  );
  const initial = host ? host.replace(/^www\./, '').charAt(0).toUpperCase() : '';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 font-semibold text-zinc-600 dark:border-zinc-700/80 dark:bg-zinc-800 dark:text-zinc-300 ${SIZE_MAP[size]} ${className}`}
    >
      {!isLoaded && (
        <span aria-hidden='true' className='select-none'>
          {initial || <IconGlobe className='h-3.5 w-3.5 opacity-60' />}
        </span>
      )}
      {src && (
        <img
          key={src}
          src={src}
          alt=''
          decoding='sync'
          className={`absolute inset-0 h-full w-full object-cover ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
          onLoad={() => {
            loadedFaviconUrls.add(src);
            setLoadState({ host, idx: activeIdx, loadedSrc: src });
          }}
          onError={() => {
            failedFaviconUrls.add(src);
            const nextIdx = findNextCandidateIndex(candidates, activeIdx + 1);
            setLoadState({ host, idx: nextIdx, loadedSrc: '' });
          }}
        />
      )}
    </span>
  );
};
