export type ThemeMode = 'dark' | 'light';

const THEME_KEY = 'styrk:theme';

export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  const saved = window.localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return 'dark';
}

export function applyTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'light') {
    root.classList.add('light');
  } else {
    root.classList.remove('light');
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', mode === 'light' ? '#f1f5f9' : '#132436');
  }
  try {
    window.localStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function isLightTheme(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('light');
}

function cssVar(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function rgbTriplet(name: string, fallback: string): string {
  const v = cssVar(name, fallback);
  return `rgb(${v.replace(/\s+/g, ', ')})`;
}

export function chartTheme() {
  const light = isLightTheme();
  return {
    tick: rgbTriplet('--chart-tick', light ? '51 65 85' : '203 213 225'),
    grid: rgbTriplet('--chart-grid', light ? '15 23 42' : '255 255 255'),
    tooltipBg: rgbTriplet('--chart-tooltip-bg', light ? '255 255 255' : '29 58 84'),
    tooltipBorder: light ? 'rgba(15, 23, 42, 0.2)' : 'rgba(255, 255, 255, 0.15)',
    text: rgbTriplet('--app-text', light ? '15 23 42' : '248 250 252'),
    strength: rgbTriplet('--app-strength', light ? '180 132 18' : '219 192 103'),
    cardio: rgbTriplet('--app-cardio', light ? '2 132 199' : '56 189 248')
  };
}
