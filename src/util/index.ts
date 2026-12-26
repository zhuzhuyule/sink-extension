import { getActiveInstanceState } from '@src/services/storage';
import { normalizeInstanceUrl } from './url';

const DEBOUNCE_TIMERS: Record<string, ReturnType<typeof setTimeout>> = {};

export function debounce<T extends (...args: never[]) => void>(
  key: string,
  cb: T,
  duration = 250
) {
  return (...args: Parameters<T>) => {
    if (DEBOUNCE_TIMERS[key]) {
      clearTimeout(DEBOUNCE_TIMERS[key]);
    }
    DEBOUNCE_TIMERS[key] = setTimeout(() => {
      cb(...args);
    }, duration);
  };
}

export function copyToClipboard(
  text: string,
  cb?: (success: boolean) => void
): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof window !== 'undefined' &&
    window.isSecureContext
  ) {
    return navigator.clipboard.writeText(text).then(
      () => {
        cb?.(true);
        return true;
      },
      () => {
        const ok = fallbackCopyTextToClipboard(text);
        cb?.(ok);
        return ok;
      }
    );
  }
  const ok = fallbackCopyTextToClipboard(text);
  cb?.(ok);
  return Promise.resolve(ok);
}

function fallbackCopyTextToClipboard(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.style.position = 'fixed';
  textArea.style.top = '0';
  textArea.style.left = '-9999px';
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();

  let success = false;
  try {
    success = document.execCommand('copy');
  } catch {
    success = false;
  }
  document.body.removeChild(textArea);
  return success;
}

export async function copyBlobToClipboard(blob: Blob): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  try {
    const item = new ClipboardItem({ [blob.type || 'image/png']: blob });
    await navigator.clipboard.write([item]);
    return true;
  } catch {
    return false;
  }
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Legacy helper wrapper kept for compatibility; prefers active v2 SinkInstance.
 */
export async function request(api: string, options?: RequestInit) {
  const { activeInstance } = await getActiveInstanceState();
  if (!activeInstance) {
    throw new Error('No Sink instance configured');
  }
  const base = normalizeInstanceUrl(activeInstance.url);
  const headers: Record<string, string> = {
    ...(options?.headers as Record<string, string>),
    Authorization: `Bearer ${activeInstance.token}`,
  };
  if (activeInstance.cfAccessClientId && activeInstance.cfAccessClientSecret) {
    headers['CF-Access-Client-Id'] = activeInstance.cfAccessClientId;
    headers['CF-Access-Client-Secret'] = activeInstance.cfAccessClientSecret;
  }
  const response = await fetch(`${base}${api}`, { ...options, headers });
  return response.json().catch(() => null);
}
