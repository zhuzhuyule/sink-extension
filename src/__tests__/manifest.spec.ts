import { createManifest } from '@src/manifest';

describe('MV3 manifests', () => {
  it('generates valid Chrome MV3 manifest without legacy pitfalls', () => {
    const m = createManifest('chrome');
    expect(m.manifest_version).toBe(3);
    expect(m.homepage_url).toBe('https://github.com/zhuzhuyule/sink-extension');
    expect(m.background).toEqual({
      service_worker: 'src/background/index.js',
      type: 'module',
    });
    expect(m.side_panel?.default_path).toBe('src/sidepanel/index.html');
    expect(m.content_scripts).toBeUndefined();
    expect(m.web_accessible_resources).toBeUndefined();
    expect(m.permissions).toContain('activeTab');
    expect(m.permissions).toContain('scripting');
    expect(m.permissions).not.toContain('tabs');
    expect(m.host_permissions).toBeUndefined();
    expect(m.optional_host_permissions).toEqual(['http://*/*', 'https://*/*']);
    expect(m.default_locale).toBe('en');
    expect(m.commands?.['open-sidepanel']?.suggested_key?.default).toBe('Alt+Shift+L');
  });

  it('generates valid Firefox MV3 manifest with scripts and gecko ID', () => {
    const m = createManifest('firefox');
    expect(m.manifest_version).toBe(3);
    expect(m.homepage_url).toBe('https://github.com/zhuzhuyule/sink-extension');
    expect(m.background).toEqual({
      scripts: ['src/background/index.js'],
      type: 'module',
    });
    expect(m.sidebar_action?.default_panel).toBe('src/sidepanel/index.html');
    expect(m.browser_specific_settings?.gecko?.id).toBe(
      'sink-extension@zhuzhuyule.github.io'
    );
    expect(
      m.browser_specific_settings?.gecko?.data_collection_permissions?.required
    ).toEqual(['none']);
    expect(m.commands?.['open-sidepanel']?.suggested_key?.default).toBe('Alt+Shift+L');
    expect(m.permissions).not.toContain('sidePanel');
    expect(m.permissions).not.toContain('tabs');
    expect(m.permissions).toContain('activeTab');
    expect(m.permissions).toContain('scripting');
    expect(m.host_permissions).toBeUndefined();
    expect(m.optional_host_permissions).toEqual(['http://*/*', 'https://*/*']);
    expect(m.content_scripts).toBeUndefined();
    expect(m.web_accessible_resources).toBeUndefined();
  });
});
