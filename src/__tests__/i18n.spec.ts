import { en, zhCN, translate } from '@src/i18n';

describe('i18n dictionaries', () => {
  it('maintains 100% key parity between en and zh-CN', () => {
    const enKeys = Object.keys(en).sort();
    const zhKeys = Object.keys(zhCN).sort();
    expect(zhKeys).toEqual(enKeys);
  });

  it('interpolates placeholder variables', () => {
    expect(translate('en', 'cleanTracking', { count: 3 })).toBe('Clean -3');
    expect(translate('zh-CN', 'cleanTracking', { count: 3 })).toBe('净化 -3');
  });
});
