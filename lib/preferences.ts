export type TextSize = 'default' | 'large' | 'xlarge';

const KEY = 'textSize';

export function getTextSize(): TextSize {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'large' || v === 'xlarge' ? v : 'default';
  } catch {
    return 'default';
  }
}

/** Scales every size in the app (all sizes are rem based). Remembered per browser. */
export function setTextSize(size: TextSize) {
  try {
    localStorage.setItem(KEY, size);
  } catch {}
  document.documentElement.dataset.textSize = size;
}
