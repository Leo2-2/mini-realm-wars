import { sound } from './audio';

const GATE_LEFT_URL = 'sprites/ui/gate_left.webp';
const GATE_RIGHT_URL = 'sprites/ui/gate_right.webp';

export class GateTransitionController {
  private root: HTMLDivElement;
  private busy = false;
  private timers: number[] = [];

  constructor(mountParent: HTMLElement = document.body) {
    const existing = document.getElementById('kr-gate-transition') as HTMLDivElement | null;
    if (existing) {
      this.root = existing;
      return;
    }

    const root = document.createElement('div');
    root.id = 'kr-gate-transition';
    root.className = 'kr-gate-overlay';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `
      <div class="kr-gate-door kr-gate-left">
        <img class="kr-gate-img is-left" src="${GATE_LEFT_URL}" alt="" draggable="false" />
      </div>
      <div class="kr-gate-door kr-gate-right">
        <img class="kr-gate-img is-right" src="${GATE_RIGHT_URL}" alt="" draggable="false" />
      </div>
      <div class="kr-gate-seam-flash"></div>
      <div class="kr-gate-loading" aria-live="polite">
        <span class="kr-gate-loading-rune">✦</span>
        <span>正在展开战场…</span>
      </div>
    `;
    mountParent.appendChild(root);
    this.root = root;
  }

  private clearTimers(): void {
    for (const id of this.timers) {
      window.clearTimeout(id);
    }
    this.timers = [];
  }

  private invokeSwap(onSwap: () => void | Promise<void>): void | Promise<void> {
    try {
      return onSwap();
    } catch (err) {
      console.error('Gate transition swap failed:', err);
      return undefined;
    }
  }

  /**
   * Slam the two hand-painted heavy oak-and-iron castle doors shut (0.5s), run the
   * optional async scene swap while holding the gate closed, then swing the doors open.
   */
  public run(onSwap: () => void | Promise<void>): void {
    if (this.busy) {
      this.clearTimers();
      this.busy = false;
      this.root.classList.remove('is-closing', 'is-closed', 'is-opening', 'is-active', 'is-loading');
      const result = this.invokeSwap(onSwap);
      if (result && typeof (result as Promise<void>).finally === 'function') {
        this.root.classList.add('is-active', 'is-closed', 'is-loading');
        this.busy = true;
        void Promise.resolve(result).finally(() => {
          this.root.classList.remove('is-active', 'is-closed', 'is-loading');
          this.busy = false;
        });
      }
      return;
    }

    this.busy = true;
    this.clearTimers();

    this.root.classList.remove('is-closed', 'is-opening', 'is-loading');
    this.root.classList.add('is-active');
    // Force layout reflow so the 0.5s close transition always starts from fully open
    void this.root.offsetWidth;
    this.root.classList.add('is-closing');
    sound.playGateSlam();

    const CLOSE_MS = 500;
    const HOLD_MS = 220;
    const OPEN_MS = 500;

    const t1 = window.setTimeout(() => {
      this.root.classList.add('is-closed');
      const swapStartedAt = performance.now();
      const result = this.invokeSwap(onSwap);

      const scheduleOpen = () => {
        const elapsed = performance.now() - swapStartedAt;
        const waitMs = Math.max(0, HOLD_MS - elapsed);
        const t2 = window.setTimeout(() => {
          this.root.classList.remove('is-closing', 'is-closed', 'is-loading');
          this.root.classList.add('is-opening');
          sound.playGateOpen();

          const t3 = window.setTimeout(() => {
            this.root.classList.remove('is-opening', 'is-active', 'is-loading');
            this.busy = false;
          }, OPEN_MS + 30);
          this.timers.push(t3);
        }, waitMs);
        this.timers.push(t2);
      };

      if (result && typeof (result as Promise<void>).then === 'function') {
        this.root.classList.add('is-loading');
        void Promise.resolve(result)
          .catch((err) => console.error('Gate transition async swap failed:', err))
          .finally(() => {
            this.root.classList.remove('is-loading');
            scheduleOpen();
          });
      } else {
        scheduleOpen();
      }
    }, CLOSE_MS);

    this.timers.push(t1);
  }
}