import { createManifest } from '@src/manifest';

describe('MV3 manifests', () => {
  it('generates valid Chrome MV3 manifest without legacy pitfalls', () => {
    const m = createManifest('chrome');
    expect(m.manifest_version).toBe(3);
    expect(m.background).toEqual({
      service_worker: 'src/background/index.js',
      type: 'module',
    });
    expect(m.side_panel?.default_path).toBe('src/sidepanel/index.html');
    expect(m.content_scripts).toBeUndefined();
    expect(m.web_accessible_resources).toBeUndefined();
    expect(m.optional_host_permissions).toEqual(['http://*/*', 'https://*/*']);
    expect(m.default_locale).toBe('en');
  });

  it('generates valid Firefox MV3 manifest with scripts and gecko ID', () => {
    const m = createManifest('firefox');
    expect(m.manifest_version).toBe(3);
    expect(m.background).toEqual({
      scripts: ['src/background/index.js'],
      type: 'module',
    });
    expect(m.sidebar_action?.default_panel).toBe('src/sidepanel/index.html');
    expect(m.browser_specific_settings?.gecko?.id).toBe(
      'sink-extension@zhuzhuyule.github.io'
    );
    expect(m.permissions).not.toContain('sidePanel');
    expect(m.content_scripts).toBeUndefined();
    expect(m.web_accessible_resources).toBeUndefined();
  });
});
