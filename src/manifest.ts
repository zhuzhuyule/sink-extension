import packageJson from '../package.json';
import { ManifestType } from '@src/manifest-type';

export type BrowserTarget = 'chrome' | 'firefox';

export function createManifest(target: BrowserTarget = 'chrome'): ManifestType {
  const common: ManifestType = {
    manifest_version: 3,
    name: '__MSG_extName__',
    version: packageJson.version,
    description: '__MSG_extDescription__',
    homepage_url: 'https://github.com/zhuzhuyule/sink-extension',
    default_locale: 'en',
    options_ui: {
      page: 'src/options/index.html',
      open_in_tab: true,
    },
    action: {
      default_popup: 'src/popup/index.html',
      default_icon: 'icon32.png',
    },
    icons: {
      '16': 'icon16.png',
      '32': 'icon32.png',
      '48': 'icon48.png',
      '128': 'icon128.png',
      '256': 'icon256.png',
    },
    optional_host_permissions: ['http://*/*', 'https://*/*'],
    commands: {
      'quick-shorten': {
        suggested_key: {
          default: 'Alt+Shift+S',
        },
        description: '__MSG_cmdQuickShorten__',
      },
      'open-sidepanel': {
        suggested_key: {
          default: 'Alt+Shift+L',
        },
        description: '__MSG_cmdOpenSidePanel__',
      },
    },
  };

  if (target === 'firefox') {
    return {
      ...common,
      permissions: ['storage', 'activeTab', 'scripting', 'contextMenus', 'notifications'],
      background: {
        scripts: ['src/background/index.js'],
        type: 'module',
      },
      sidebar_action: {
        default_panel: 'src/sidepanel/index.html',
        default_title: '__MSG_extName__',
        default_icon: 'icon32.png',
      },
      browser_specific_settings: {
        gecko: {
          id: 'sink-extension@zhuzhuyule.github.io',
          strict_min_version: '115.0',
          data_collection_permissions: {
            required: ['none'],
          },
        },
      },
    };
  }

  return {
    ...common,
    permissions: [
      'storage',
      'activeTab',
      'scripting',
      'contextMenus',
      'sidePanel',
      'notifications',
    ],
    background: {
      service_worker: 'src/background/index.js',
      type: 'module',
    },
    side_panel: {
      default_path: 'src/sidepanel/index.html',
    },
  };
}

export default createManifest('chrome');
