export class Input {
  keys = new Set<string>();
  /** teclas apretadas en este frame (flanco) */
  pressed = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  clicked = false;
  /** click izquierdo mantenido */
  held = false;
  rightClicked = false;
  locked = false;

  constructor(
    private el: HTMLElement,
    onLockChange: (locked: boolean) => void,
  ) {
    addEventListener('keydown', (e) => {
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.held = false;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) this.clicked = this.held = true;
      if (e.button === 2) this.rightClicked = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.held = false;
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener(
      'wheel',
      (e) => {
        if (this.locked) this.wheel += Math.sign(e.deltaY);
      },
      { passive: true },
    );
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.el;
      onLockChange(this.locked);
    });
  }

  lock() {
    try {
      const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {});
    } catch {
      /* el navegador no dejó: se reintenta con el próximo click */
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  forward() {
    return this.keys.has('KeyW') || this.keys.has('ArrowUp');
  }
  back() {
    return this.keys.has('KeyS') || this.keys.has('ArrowDown');
  }
  forwardPressed() {
    return this.pressed.has('KeyW') || this.pressed.has('ArrowUp');
  }

  endFrame() {
    this.pressed.clear();
    this.mouseDX = this.mouseDY = this.wheel = 0;
    this.clicked = this.rightClicked = false;
  }
}
