import { useEffect, useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { useToast } from '@src/state/store';
import { hasOriginPermission, requestOriginPermission } from '@src/util/browser';
import { safeParseUrl } from '@src/util/url';
import { IconShield } from './Icons';

interface OriginPermissionBannerProps {
  instanceUrl: string;
  onGranted?: () => void;
}

export const OriginPermissionBanner = ({
  instanceUrl,
  onGranted,
}: OriginPermissionBannerProps) => {
  const { t } = useI18n();
  const { showToast } = useToast();
  const [granted, setGranted] = useState(true);

  useEffect(() => {
    let active = true;
    if (!instanceUrl) {
      setGranted(true);
      return;
    }
    hasOriginPermission(instanceUrl).then(ok => {
      if (active) setGranted(ok);
    });
    return () => {
      active = false;
    };
  }, [instanceUrl]);

  if (granted || !instanceUrl) return null;
  const origin = safeParseUrl(instanceUrl)?.origin || instanceUrl;

  const handleGrant = async () => {
    const ok = await requestOriginPermission(instanceUrl);
    if (ok) {
      setGranted(true);
      showToast(t('permissionGranted'), 'success');
      onGranted?.();
    } else {
      showToast(t('permissionDenied'), 'error');
    }
  };

  return (
    <div className='mb-3 flex items-start justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200'>
      <div className='flex items-start gap-2'>
        <IconShield className='mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400' />
        <div>
          <p className='font-semibold'>{t('permissionNeededTitle')}</p>
          <p className='mt-0.5 leading-snug opacity-90'>
            {t('permissionNeededDesc', { origin })}
          </p>
        </div>
      </div>
      <button
        type='button'
        onClick={handleGrant}
        className='shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-500'
      >
        {t('grantPermission')}
      </button>
    </div>
  );
};
