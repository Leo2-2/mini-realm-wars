import { sound } from './audio';

const GATE_LEFT_URL = '/sprites/ui/gate_left.jpg';
const GATE_RIGHT_URL = '/sprites/ui/gate_right.jpg';

export class GateTransitionController {
  private root: HTMLDivElement;
  private busy = false;
  private timers: number[] = [];

  constructor(mountParent: HTMLElement = document.body) {
    // Preload both hand-painted door textures immediately so the very first slam is instant
    if (typeof Image !== 'undefined') {
      const imgL = new Image();
      imgL.src = GATE_LEFT_URL;
      const imgR = new Image();
      imgR.src = GATE_RIGHT_URL;
    }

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

  /**
   * Slam the two hand-painted heavy oak-and-iron castle doors shut (0.5s),
   * execute `onSwap()` while fully closed, then swing the doors open (0.5s).
   */
  public run(onSwap: () => void): void {
    if (this.busy) {
      this.clearTimers();
      onSwap();
      this.root.classList.remove('is-closing', 'is-closed', 'is-opening', 'is-active');
      this.busy = false;
      return;
    }

    this.busy = true;
    this.clearTimers();

    this.root.classList.remove('is-closed', 'is-opening');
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
      try {
        onSwap();
      } catch (err) {
        console.error('Gate transition swap failed:', err);
      }

      const t2 = window.setTimeout(() => {
        this.root.classList.remove('is-closing', 'is-closed');
        this.root.classList.add('is-opening');
        sound.playGateOpen();

        const t3 = window.setTimeout(() => {
          this.root.classList.remove('is-opening', 'is-active');
          this.busy = false;
        }, OPEN_MS + 30);
        this.timers.push(t3);
      }, HOLD_MS);
      this.timers.push(t2);
    }, CLOSE_MS);

    this.timers.push(t1);
  }
}
