import {
  analyzeAndCreateQr,
  buildEmailPayload,
  buildSmsPayload,
  buildVCardPayload,
  buildWifiPayload,
  computeContrastRatio,
  decodeQrFromImageData,
  DEFAULT_QR_OPTIONS,
  renderQrCanvas,
  renderQrSvg,
} from '@src/util/qr-engine';

describe('qr-engine', () => {
  it('builds escaped Wi-Fi payload correctly', () => {
    expect(
      buildWifiPayload({
        ssid: 'Office;Lab:5G',
        encryption: 'WPA',
        password: 'p@ss,word\\1',
        hidden: true,
      })
    ).toBe('WIFI:T:WPA;S:Office\\;Lab\\:5G;P:p@ss\\,word\\\\1;H:true;;');
    expect(
      buildWifiPayload({ ssid: 'Guest', encryption: 'nopass', password: 'ignored' })
    ).toBe('WIFI:T:nopass;S:Guest;P:;H:false;;');
  });

  it('builds vCard, Email, and SMS payloads', () => {
    const vcard = buildVCardPayload({
      name: 'Lin',
      org: 'Sink',
      phone: '+8613800138000',
      email: 'lin@example.com',
      url: 'https://sink.cool',
    });
    expect(vcard).toContain('BEGIN:VCARD');
    expect(vcard).toContain('FN:Lin');
    expect(vcard).toContain('URL:https://sink.cool');
    expect(vcard).toContain('END:VCARD');

    expect(buildEmailPayload({ to: 'a@b.com', subject: 'Hi', body: 'Hello' })).toBe(
      'mailto:a@b.com?subject=Hi&body=Hello'
    );
    expect(buildSmsPayload({ phone: '10086', body: 'Hello' })).toBe(
      'sms:10086?body=Hello'
    );
  });

  it('computes contrast ratio and scannability diagnostics', () => {
    expect(computeContrastRatio('#000000', '#ffffff')).toBeGreaterThan(20);
    const good = analyzeAndCreateQr('https://sink.cool/abc', false, {
      fg: '#18181b',
      bg: '#ffffff',
    });
    expect(good.diagnostics.density).toBe('crisp');
    expect(good.diagnostics.scanReliability).toBe('excellent');

    const bad = analyzeAndCreateQr('https://sink.cool/abc', false, {
      fg: '#e4e4e7',
      bg: '#ffffff',
    });
    expect(bad.diagnostics.scanReliability).toBe('low_contrast');
  });

  it('renders custom SVG dot/eye styles, gradients, center logo, and escapes XML safely', () => {
    const svg = renderQrSvg('https://sink.cool/demo', {
      ...DEFAULT_QR_OPTIONS,
      dotStyle: 'diamond',
      eyeStyle: 'circle',
      useGradient: true,
      fg: '#065f46',
      fgEnd: '#10b981',
      logoMode: 'sink',
      cardStyle: 'badge',
      captionTitle: '<script>alert("x")</script>',
      captionSub: 'sink.cool/demo?a=1&b=2',
    });
    expect(svg).toContain('<linearGradient id="sinkQrGrad"');
    expect(svg).toContain('<polygon ');
    expect(svg).toContain('stroke="#10b981"');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(svg).toContain('a=1&amp;b=2');
  });

  it('round-trips a QR matrix through jsQR image data decoder', () => {
    const text = 'https://sink.cool/v2-qr';
    const { qr } = analyzeAndCreateQr(text, false);
    const count = qr.modules.size;
    const scale = 4;
    const margin = 4;
    const dim = (count + margin * 2) * scale;
    const rgba = new Uint8ClampedArray(dim * dim * 4);
    rgba.fill(255); // white background

    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (!qr.modules.get(r, c)) continue;
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const x = (c + margin) * scale + dx;
            const y = (r + margin) * scale + dy;
            const i = (y * dim + x) * 4;
            rgba[i] = 0;
            rgba[i + 1] = 0;
            rgba[i + 2] = 0;
            rgba[i + 3] = 255;
          }
        }
      }
    }

    expect(decodeQrFromImageData(rgba, dim, dim)).toBe(text);
  });

  it('awaits custom logo image load before resolving renderQrCanvas', async () => {
    const drawImage = jest.fn();
    const fillText = jest.fn();
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'center',
      textBaseline: 'middle',
      clearRect: jest.fn(),
      fillRect: jest.fn(),
      beginPath: jest.fn(),
      moveTo: jest.fn(),
      lineTo: jest.fn(),
      arc: jest.fn(),
      arcTo: jest.fn(),
      roundRect: jest.fn(),
      closePath: jest.fn(),
      clip: jest.fn(),
      fill: jest.fn(),
      stroke: jest.fn(),
      save: jest.fn(),
      restore: jest.fn(),
      drawImage,
      fillText,
    };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: jest.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;

    const origImage = globalThis.Image;
    let triggerLoad: (() => void) | null = null;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        triggerLoad = () => this.onload?.();
      }
    }
    globalThis.Image = MockImage as unknown as typeof Image;

    try {
      let resolved = false;
      const renderPromise = renderQrCanvas(mockCanvas, 'https://sink.cool/logo', {
        ...DEFAULT_QR_OPTIONS,
        logoMode: 'custom',
        logoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      }).then(() => {
        resolved = true;
      });

      await Promise.resolve();
      expect(resolved).toBe(false);
      expect(drawImage).not.toHaveBeenCalled();

      expect(triggerLoad).not.toBeNull();
      triggerLoad!();
      await renderPromise;

      expect(resolved).toBe(true);
      expect(drawImage).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.Image = origImage;
    }
  });
});
