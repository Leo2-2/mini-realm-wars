/**
 * Mobile auto-landscape viewport manager.
 *
 * Web browsers on iOS (Safari/WeChat) do not allow locking hardware screen orientation,
 * and Android Chrome only allows locking after a user gesture + fullscreen.
 * When a phone opens the game in portrait mode, we automatically rotate `#app` 90° clockwise
 * into a full-screen landscape stage (width = 100dvh, height = 100dvw) and remap pointer,
 * canvas, roadmap SVG, and swipe coordinates cleanly. When the user physically turns the
 * phone to native landscape, CSS rotation automatically turns off while keeping compact
 * mobile-landscape HUD proportions.
 */

let rotatedLandscape = false;
let compactLandscape = false;

export function isRotatedLandscape(): boolean {
  return rotatedLandscape;
}

export function isCompactLandscape(): boolean {
  return compactLandscape;
}

export function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  const longSide = Math.max(window.innerWidth, window.innerHeight);
  return (coarse && shortSide <= 640) || (shortSide <= 540 && longSide <= 1024);
}

export function canRequestNativeLandscapeFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.documentElement.requestFullscreen) && isMobileViewport();
}

export async function requestNativeLandscapeFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (mode: 'landscape' | 'portrait' | 'any') => Promise<void>;
    };
    if (orientation?.lock) {
      await orientation.lock('landscape');
    }
    syncMobileLandscapeMode();
    return true;
  } catch {
    return false;
  }
}

export function syncMobileLandscapeMode(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const isPortrait = h > w;
  const mobile = isMobileViewport();

  // Rotate into landscape automatically whenever a phone/narrow touch screen is held in portrait
  rotatedLandscape = isPortrait && (mobile || w <= 620);

  // Compact landscape HUD applies when logical landscape height is short (rotated portrait phone or native landscape phone)
  const logicalHeight = rotatedLandscape ? w : h;
  const logicalWidth = rotatedLandscape ? h : w;
  compactLandscape = logicalHeight <= 540 && logicalWidth <= 1080;

  const root = document.documentElement;
  root.classList.toggle('mobile-landscape-rotated', rotatedLandscape);
  root.classList.toggle('mobile-landscape-compact', compactLandscape);
}

export function initMobileLandscapeManager(): () => void {
  syncMobileLandscapeMode();
  const onResize = () => {
    syncMobileLandscapeMode();
    // Some mobile browsers report final viewport dims one frame after orientationchange
    window.setTimeout(syncMobileLandscapeMode, 120);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.visualViewport?.removeEventListener('resize', onResize);
  };
}
