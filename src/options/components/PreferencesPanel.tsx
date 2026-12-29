import { useState } from 'preact/hooks';
import { useI18n } from '@src/i18n';
import { useAppState, useToast } from '@src/state/store';
import type { CopyFormat, LocalePreference, ThemePreference } from '@src/types/sink';
import {
  applySidePanelActionBehavior,
  supportsSidePanelBehavior,
} from '@src/util/browser';
import { IconPlus, IconTrash } from '@src/components/Icons';
import { SupportDeveloperCard } from '@src/components/SupportDeveloperCard';

interface PreferencesPanelProps {
  onOpenSponsor?: () => void;
}

export const PreferencesPanel = ({ onOpenSponsor }: PreferencesPanelProps = {}) => {
  const { t } = useI18n();
  const { state, updatePreferences } = useAppState();
  const { showToast } = useToast();
  const prefs = state.preferences;

  const [presetName, setPresetName] = useState('');
  const [presetSource, setPresetSource] = useState('');
  const [presetMedium, setPresetMedium] = useState('');
  const [presetCampaign, setPresetCampaign] = useState('');

  const handleAddPreset = async (e: Event) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    await updatePreferences({
      utmPresets: [
        ...prefs.utmPresets,
        {
          id: `utm_${Date.now()}`,
          name: presetName.trim(),
          params: {
            utm_source: presetSource.trim() || undefined,
            utm_medium: presetMedium.trim() || undefined,
            utm_campaign: presetCampaign.trim() || undefined,
          },
        },
      ],
    });
    setPresetName('');
    setPresetSource('');
    setPresetMedium('');
    setPresetCampaign('');
    showToast(t('save'), 'success');
  };

  return (
    <div className='mx-auto w-full max-w-3xl space-y-5'>
      <div>
        <h1 className='text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100'>
          {t('navPreferences')}
        </h1>
      </div>

      {/* General */}
      <div className='sink-card space-y-4 p-5'>
        <h2 className='text-xs font-semibold uppercase tracking-wide text-zinc-500'>
          {t('prefGeneral')}
        </h2>

        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
          <div>
            <label className='mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300'>
              {t('prefLanguage')}
            </label>
            <select
              value={prefs.locale}
              onChange={e =>
                updatePreferences({
                  locale: (e.target as HTMLSelectElement).value as LocalePreference,
                })
              }
              className='sink-input text-xs'
            >
              <option value='auto'>{t('prefLangAuto')}</option>
              <option value='zh-CN'>{t('prefLangZh')}</option>
              <option value='en'>{t('prefLangEn')}</option>
            </select>
          </div>

          <div>
            <label className='mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300'>
              {t('prefTheme')}
            </label>
            <select
              value={prefs.theme}
              onChange={e =>
                updatePreferences({
                  theme: (e.target as HTMLSelectElement).value as ThemePreference,
                })
              }
              className='sink-input text-xs'
            >
              <option value='system'>{t('prefThemeSystem')}</option>
              <option value='light'>{t('prefThemeLight')}</option>
              <option value='dark'>{t('prefThemeDark')}</option>
            </select>
          </div>

          <div>
            <label className='mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300'>
              {t('prefDefaultCopyFormat')}
            </label>
            <select
              value={prefs.defaultCopyFormat}
              onChange={e =>
                updatePreferences({
                  defaultCopyFormat: (e.target as HTMLSelectElement).value as CopyFormat,
                })
              }
              className='sink-input text-xs'
            >
              <option value='url'>{t('prefFormatUrl')}</option>
              <option value='markdown'>{t('prefFormatMd')}</option>
              <option value='html'>{t('prefFormatHtml')}</option>
            </select>
          </div>
        </div>

        <div className='space-y-2.5 border-t border-zinc-100 pt-3 dark:border-zinc-800'>
          <ToggleRow
            label={t('prefAutoCopy')}
            checked={prefs.autoCopyOnCreate}
            onChange={v => updatePreferences({ autoCopyOnCreate: v })}
          />
          <ToggleRow
            label={t('prefAutoClean')}
            checked={prefs.autoCleanTracking}
            onChange={v => updatePreferences({ autoCleanTracking: v })}
          />
          <ToggleRow
            label={t('prefTabBadge')}
            checked={prefs.showTabBadge}
            onChange={v => updatePreferences({ showTabBadge: v })}
          />
          <ToggleRow
            label={t('prefAutoShowInlineQr')}
            checked={Boolean(prefs.autoShowInlineQr)}
            onChange={v => updatePreferences({ autoShowInlineQr: v })}
          />
          {supportsSidePanelBehavior() && (
            <ToggleRow
              label={t('prefOpenInSidePanel')}
              checked={Boolean(prefs.openInSidePanel)}
              onChange={async v => {
                await updatePreferences({ openInSidePanel: v });
                await applySidePanelActionBehavior(v);
                showToast(
                  v ? t('sidePanelPinnedToast') : t('sidePanelUnpinnedToast'),
                  'success'
                );
              }}
            />
          )}
        </div>
      </div>

      {/* UTM Presets */}
      <div className='sink-card space-y-3 p-5'>
        <h2 className='text-xs font-semibold uppercase tracking-wide text-zinc-500'>
          {t('utmPresets')}
        </h2>
        <div className='space-y-1.5'>
          {prefs.utmPresets.map(preset => (
            <div
              key={preset.id}
              className='flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800'
            >
              <div>
                <div className='font-medium text-zinc-900 dark:text-zinc-100'>
                  {preset.name}
                </div>
                <div className='font-mono text-[11px] text-zinc-500'>
                  {Object.entries(preset.params)
                    .filter(([, v]) => Boolean(v))
                    .map(([k, v]) => `${k}=${v}`)
                    .join(' & ')}
                </div>
              </div>
              <button
                type='button'
                onClick={() =>
                  updatePreferences({
                    utmPresets: prefs.utmPresets.filter(p => p.id !== preset.id),
                  })
                }
                className='sink-btn-ghost text-red-500'
              >
                <IconTrash className='h-3.5 w-3.5' />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddPreset} className='grid grid-cols-2 gap-2 pt-2 sm:grid-cols-5'>
          <input
            value={presetName}
            onInput={e => setPresetName((e.target as HTMLInputElement).value)}
            placeholder={t('utmPresetNamePlaceholder')}
            className='sink-input text-xs'
            required
          />
          <input
            value={presetSource}
            onInput={e => setPresetSource((e.target as HTMLInputElement).value)}
            placeholder='source'
            className='sink-input text-xs'
          />
          <input
            value={presetMedium}
            onInput={e => setPresetMedium((e.target as HTMLInputElement).value)}
            placeholder='medium'
            className='sink-input text-xs'
          />
          <input
            value={presetCampaign}
            onInput={e => setPresetCampaign((e.target as HTMLInputElement).value)}
            placeholder='campaign'
            className='sink-input text-xs'
          />
          <button type='submit' className='sink-btn-secondary'>
            <IconPlus className='h-3.5 w-3.5' />
            {t('save')}
          </button>
        </form>
      </div>

      {/* Shortcuts */}
      <div className='sink-card space-y-2.5 p-5'>
        <h2 className='text-xs font-semibold uppercase tracking-wide text-zinc-500'>
          {t('prefShortcuts')}
        </h2>
        <div className='divide-y divide-zinc-100 text-xs dark:divide-zinc-800'>
          {[
            { label: t('shortcutQuickShorten'), keys: 'Alt + Shift + S' },
            { label: t('shortcutQr'), keys: 'Ctrl / ⌘ + D' },
            { label: t('shortcutSubmit'), keys: 'Ctrl / ⌘ + Enter' },
          ].map(row => (
            <div key={row.label} className='flex items-center justify-between py-2'>
              <span className='text-zinc-700 dark:text-zinc-300'>{row.label}</span>
              <kbd className='rounded border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'>
                {row.keys}
              </kbd>
            </div>
          ))}
        </div>
        <p className='text-[11px] text-zinc-400'>{t('shortcutHint')}</p>
      </div>

      {/* About & Open Source Support */}
      <SupportDeveloperCard variant='panel' onOpenSponsor={onOpenSponsor} />
    </div>
  );
};

const ToggleRow = ({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) => (
  <div
    onClick={() => onChange(!checked)}
    className='flex cursor-pointer select-none items-center justify-between gap-4 rounded-lg py-0.5 text-xs text-zinc-700 transition-colors hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100'
  >
    <span>{label}</span>
    <button
      type='button'
      role='switch'
      aria-label={label}
      aria-checked={checked}
      onClick={e => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
        checked ? 'bg-emerald-600' : 'bg-zinc-200 dark:bg-zinc-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </button>
  </div>
);
