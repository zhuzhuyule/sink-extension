import { MY_GITHUB, SPONSOR_URL } from '@src/constant';
import { useI18n } from '@src/i18n';
import {
  IconBrandMark,
  IconExternal,
  IconHeartSpark,
  IconStar,
} from './Icons';

interface SupportDeveloperCardProps {
  variant?: 'sidebar' | 'panel';
  onOpenSponsor?: () => void;
}

export const SupportDeveloperCard = ({
  variant = 'sidebar',
  onOpenSponsor,
}: SupportDeveloperCardProps) => {
  const { t } = useI18n();

  if (variant === 'sidebar') {
    const content = (
      <>
        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-50 via-white to-amber-50/80 ring-1 ring-rose-200/60 dark:from-rose-950/50 dark:via-zinc-900 dark:to-amber-950/30 dark:ring-rose-800/40'>
          <IconHeartSpark className='h-4 w-4 transition-transform duration-200 group-hover:scale-110' />
        </span>
        <span className='min-w-0 flex-1'>
          <span className='block truncate text-xs font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
            {t('sponsorCardTitle')}
          </span>
          <span className='mt-0.5 block truncate text-[10.5px] text-zinc-500 dark:text-zinc-400'>
            {t('sponsorCardSub')}
          </span>
        </span>
        <span className='shrink-0 rounded-xl border border-zinc-200/90 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors duration-150 group-hover:border-zinc-900 group-hover:bg-zinc-900 group-hover:text-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:group-hover:border-emerald-500 dark:group-hover:bg-emerald-600 dark:group-hover:text-white'>
          {t('sponsorCardCta')}
        </span>
      </>
    );

    const cardClass =
      'group flex w-full items-center gap-2.5 rounded-2xl border border-zinc-200/85 bg-gradient-to-b from-white to-zinc-50/90 p-2.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[border-color,box-shadow,transform] duration-150 hover:border-zinc-300 hover:shadow-[0_4px_12px_-4px_rgba(0,0,0,0.08)] active:scale-[0.99] dark:border-zinc-800 dark:from-zinc-900 dark:to-zinc-900/70 dark:hover:border-zinc-700';

    if (onOpenSponsor) {
      return (
        <button type='button' onClick={onOpenSponsor} className={cardClass}>
          {content}
        </button>
      );
    }

    return (
      <a href={SPONSOR_URL} target='_blank' rel='noopener noreferrer' className={cardClass}>
        {content}
      </a>
    );
  }

  return (
    <div className='sink-card space-y-4 p-5'>
      <div className='flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex items-start gap-3'>
          <span className='mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-50 via-white to-amber-50/80 ring-1 ring-rose-200/60 dark:from-rose-950/50 dark:via-zinc-900 dark:to-amber-950/30 dark:ring-rose-800/40'>
            <IconHeartSpark className='h-5 w-5' />
          </span>
          <div className='min-w-0'>
            <div className='flex flex-wrap items-center gap-2'>
              <h2 className='text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
                {t('sponsorPanelTitle')}
              </h2>
              <span className='rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'>
                v2.1.1 · MIT
              </span>
            </div>
            <p className='mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400'>
              {t('aboutSectionDesc')}
            </p>
          </div>
        </div>

        {onOpenSponsor ? (
          <button
            type='button'
            onClick={onOpenSponsor}
            className='inline-flex shrink-0 items-center gap-1 self-start rounded-xl border border-zinc-200/90 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors duration-150 hover:border-zinc-900 hover:bg-zinc-900 hover:text-white sm:self-center dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:border-emerald-500 dark:hover:bg-emerald-600'
          >
            <span>{t('sponsorCardCta')}</span>
          </button>
        ) : (
          <a
            href={SPONSOR_URL}
            target='_blank'
            rel='noopener noreferrer'
            className='inline-flex shrink-0 items-center gap-1 self-start rounded-xl border border-zinc-200/90 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors duration-150 hover:border-zinc-900 hover:bg-zinc-900 hover:text-white sm:self-center dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:border-emerald-500 dark:hover:bg-emerald-600'
          >
            <span>{t('sponsorCardCta')}</span>
            <IconExternal className='h-3 w-3 opacity-70' />
          </a>
        )}
      </div>

      <div className='flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800'>
        <div className='flex items-center gap-2 text-zinc-500 dark:text-zinc-400'>
          <IconBrandMark className='h-5 w-5' />
          <span className='font-medium text-zinc-700 dark:text-zinc-300'>
            {t('appName')}
          </span>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <a
            href={SPONSOR_URL}
            target='_blank'
            rel='noopener noreferrer'
            className='sink-btn-secondary py-1 text-[11px]'
          >
            <span>{t('sponsorOpenMatrix')}</span>
            <IconExternal className='h-3 w-3 opacity-70' />
          </a>
          <a
            href={MY_GITHUB}
            target='_blank'
            rel='noreferrer'
            className='sink-btn-secondary py-1 text-[11px]'
          >
            <IconStar className='h-3.5 w-3.5 text-amber-500' />
            <span>{t('sponsorStarGithub')}</span>
          </a>
          <a
            href={`${MY_GITHUB}/issues`}
            target='_blank'
            rel='noreferrer'
            className='sink-btn-secondary py-1 text-[11px]'
          >
            <span>{t('sponsorFeedback')}</span>
            <IconExternal className='h-3 w-3 opacity-70' />
          </a>
        </div>
      </div>
    </div>
  );
};
