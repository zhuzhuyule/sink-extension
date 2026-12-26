import { useEffect, useState } from 'preact/hooks';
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

export const Favicon = ({ url, size = 'md', className = '' }: FaviconProps) => {
  const host = getDomainHost(url);
  const candidates = getFaviconCandidates(url);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [host]);

  const src = candidates[idx];
  const initial = host ? host.replace(/^www\./, '').charAt(0).toUpperCase() : '';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 font-semibold text-zinc-600 dark:border-zinc-700/80 dark:bg-zinc-800 dark:text-zinc-300 ${SIZE_MAP[size]} ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={host || 'site'}
          className='h-full w-full object-cover'
          onError={() => setIdx(prev => prev + 1)}
        />
      ) : initial ? (
        initial
      ) : (
        <IconGlobe className='h-3.5 w-3.5 opacity-60' />
      )}
    </span>
  );
};
