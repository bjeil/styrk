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

/**
 * Deterministiske farger for Recharts basert direkte på React `theme`-state.
 * Unngår at grafer henger ett render etter når `useEffect` oppdaterer `.light`.
 */
export function chartTheme(mode?: ThemeMode) {
  const light = mode ? mode === 'light' : isLightTheme();
  return {
    tick: light ? 'rgb(51, 65, 85)' : 'rgb(203, 213, 225)',
    grid: light ? 'rgb(15, 23, 42)' : 'rgb(255, 255, 255)',
    tooltipBg: light ? 'rgb(255, 255, 255)' : 'rgb(29, 58, 84)',
    tooltipBorder: light ? 'rgba(15, 23, 42, 0.2)' : 'rgba(255, 255, 255, 0.15)',
    text: light ? 'rgb(15, 23, 42)' : 'rgb(248, 250, 252)',
    strength: light ? 'rgb(180, 132, 18)' : 'rgb(219, 192, 103)',
    cardio: light ? 'rgb(2, 132, 199)' : 'rgb(56, 189, 248)'
  };
}
