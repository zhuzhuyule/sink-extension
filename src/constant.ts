export enum SETTING {
  KEY = 'setting_key',
  INSTANCE_URL = 'instanceUrl',
  PASSWORD = 'password',
}

export const STORAGE_KEY = 'sink_v2_state';
export const SYNC_SNAPSHOT_KEY = 'sink_v2_sync_snapshot';
export const MY_GITHUB = 'https://github.com/zhuzhuyule/sink-extension';
export const UPSTREAM_SINK_GITHUB = 'https://github.com/ccbikai/Sink';
export const SPONSOR_API_BASE = 'https://support.ause.cc';
export const SPONSOR_PRODUCT_ID = 'sink-extension';
export const SPONSOR_URL = 'https://support.ause.cc/?product=sink-extension';
export const TRACKING_PARAMS = [
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'twclid',
  'igshid',
  'igsh',
  'mc_cid',
  'mc_eid',
  '_hsenc',
  '_hsmi',
  'spm',
  'vd_source',
  'si',
  'ref_src',
  'mkt_tok',
] as const;

export const REQUEST_TIMEOUT_MS = 15_000;
export const DEFAULT_LINK_LIMIT = 200;
