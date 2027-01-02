/**
 * Mobile auto-landscape viewport manager.
 *
 * Web browsers on iOS (Safari/WeChat) do not allow locking hardware screen orientation,
 * and Android Chrome only allows locking after a user gesture + fullscreen.
 * When a phone or compact tablet opens the game in portrait mode, we automatically rotate `#app`
 * 90° clockwise into a full-screen landscape stage and remap pointer, canvas, roadmap SVG, and
 * swipe coordinates cleanly. When rotated or native landscape has logicalHeight > 540 (e.g. 600x960
 * tablet), `isTabletLandscape()` is true and compact phone typography is NOT forced.
 */

let rotatedLandscape = false;
let compactLandscape = false;
let tabletLandscape = false;

export function isRotatedLandscape(): boolean {
  return rotatedLandscape;
}

export function isCompactLandscape(): boolean {
  return compactLandscape;
}

export function isTabletLandscape(): boolean {
  return tabletLandscape;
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

  // Compact landscape HUD applies only when logical landscape height <= 540 (phones);
  // rotated tablets (e.g. 600x960 -> logical 960x600) keep tabletLandscape = true instead.
  const logicalHeight = rotatedLandscape ? w : h;
  const logicalWidth = rotatedLandscape ? h : w;
  compactLandscape = logicalHeight <= 540 && logicalWidth <= 1080;
  tabletLandscape = !compactLandscape && logicalHeight > 540;

  const root = document.documentElement;
  root.classList.toggle('mobile-landscape-rotated', rotatedLandscape);
  root.classList.toggle('mobile-landscape-compact', compactLandscape);
  root.classList.toggle('mobile-landscape-tablet', tabletLandscape);
  if (rotatedLandscape) {
    root.style.setProperty('--app-rot-w', `${h}px`);
    root.style.setProperty('--app-rot-h', `${w}px`);
  } else {
    root.style.removeProperty('--app-rot-w');
    root.style.removeProperty('--app-rot-h');
  }
}

export function findScrollableAncestor(target: EventTarget | null): HTMLElement | null {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.id === 'game-canvas') {
      return null;
    }
    const style = window.getComputedStyle(el);
    const canScrollY =
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      el.scrollHeight > el.clientHeight + 2;
    const canScrollX =
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 2;
    if (canScrollY || canScrollX) return el;
    el = el.parentElement;
  }
  return null;
}

/**
 * When `#app` is CSS-rotated 90deg clockwise on a portrait phone/tablet, many mobile browsers
 * either ignore rotated overflow touch-scrolling or hijack horizontal swipes for page
 * back/forward navigation. This lightweight bridge maps physical finger drag directly
 * into the nearest scrollable container's logical scrollTop / scrollLeft.
 */
function attachRotatedTouchScrollBridge(): () => void {
  let activeEl: HTMLElement | null = null;
  let startX = 0;
  let startY = 0;
  let startScrollTop = 0;
  let startScrollLeft = 0;
  let dragging = false;

  const onTouchStart = (e: TouchEvent) => {
    if (!rotatedLandscape || e.touches.length !== 1) {
      activeEl = null;
      dragging = false;
      return;
    }
    const scroller = findScrollableAncestor(e.target);
    if (!scroller) {
      activeEl = null;
      dragging = false;
      return;
    }
    const t = e.touches[0];
    activeEl = scroller;
    startX = t.clientX;
    startY = t.clientY;
    startScrollTop = scroller.scrollTop;
    startScrollLeft = scroller.scrollLeft;
    dragging = false;
  };

  const onTouchMove = (e: TouchEvent) => {
    if (!rotatedLandscape || !activeEl || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;

    if (!dragging && Math.hypot(dx, dy) < 8) return;
    dragging = true;

    const canY = activeEl.scrollHeight > activeEl.clientHeight + 2;
    const canX = activeEl.scrollWidth > activeEl.clientWidth + 2;
    if (canY) {
      // Visual UP (scroll down) = physical +X when rotated 90deg clockwise
      activeEl.scrollTop = startScrollTop + dx;
    }
    if (canX) {
      // Visual LEFT (scroll right) = physical -Y when rotated 90deg clockwise
      activeEl.scrollLeft = startScrollLeft - dy;
    }
    if ((canY || canX) && e.cancelable) {
      e.preventDefault();
    }
  };

  const onTouchEnd = () => {
    activeEl = null;
    dragging = false;
  };

  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return () => {
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', onTouchEnd);
    document.removeEventListener('touchcancel', onTouchEnd);
  };
}

export function initMobileLandscapeManager(): () => void {
  syncMobileLandscapeMode();
  const cleanupTouchScroll = attachRotatedTouchScrollBridge();
  const onResize = () => {
    syncMobileLandscapeMode();
    // Some mobile browsers report final viewport dims one frame after orientationchange
    window.setTimeout(syncMobileLandscapeMode, 120);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  return () => {
    cleanupTouchScroll();
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.visualViewport?.removeEventListener('resize', onResize);
  };
}
