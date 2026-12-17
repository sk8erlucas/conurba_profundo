import * as THREE from 'three';
import { RoadPath } from './path';

const W = 640;
const H = 400;
const FONT = '"Segoe UI", system-ui, sans-serif';

/**
 * GPS de la pantalla táctil del auto.
 * - Dibuja el mapa con la ruta y la flecha del auto.
 * - Va diciendo por dónde estás yendo (voz del navegador, speechSynthesis).
 * - Cada tanto "recalcula" y te ubica unos metros MÁS ATRÁS de donde estás.
 */
export class GPS {
  texture: THREE.CanvasTexture;
  enabled = false;
  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private lag = 0;
  private recalcIn = 12;
  private recalcBanner = 0;
  private announced = new Set<string>();
  private lastLine = '';
  private drawT = 0;
  private voice: SpeechSynthesisVoice | null = null;
  private pendingFollow = 0;
  private startClock = 23 * 60 + 12;
  private elapsed = 0;
  /** normal · roto (estática / en blanco) · destino NUNCA */
  mode: 'normal' | 'broken' | 'never' = 'normal';
  private modeT = 0;
  /** voz desactivada (por ejemplo cuando está roto) */
  muted = false;
  volume = 0.9;
  /** posición que "cree" el GPS (para debug) */
  gpsS = 0;

  constructor(private path: RoadPath, private onward = 0) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    const pickVoice = () => {
      const vs = speechSynthesis.getVoices();
      this.voice =
        vs.find((v) => v.lang === 'es-AR') ??
        vs.find((v) => v.lang === 'es-US') ??
        vs.find((v) => v.lang === 'es-MX') ??
        vs.find((v) => v.lang.startsWith('es')) ??
        null;
    };
    if ('speechSynthesis' in window) {
      pickVoice();
      speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
    }
  }

  get clock() {
    const m = Math.floor(this.startClock + this.elapsed / 60) % (24 * 60);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }

  speak(text: string, interrupt = false) {
    if (this.muted) return;
    this.lastLine = text;
    if (!('speechSynthesis' in window)) return;
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace('Av.', 'Avenida'));
    u.lang = this.voice?.lang ?? 'es-AR';
    if (this.voice) u.voice = this.voice;
    u.rate = 0.95;
    u.pitch = 0.85;
    u.volume = this.volume;
    speechSynthesis.speak(u);
  }

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    this.speak(`Ruta calculada. Siga por ${this.path.streetAt(0)}.`, true);
  }

  /** forzar un recálculo (el GPS "vuelve para atrás") */
  recalc() {
    this.lag = 10 + Math.random() * 8;
    this.recalcBanner = 2.6;
    this.recalcIn = 9 + Math.random() * 9;
    this.speak('Recalculando.', true);
    this.pendingFollow = 2.4;
  }

  /**
   * otro recorrido (el del country): el GPS anda bien, sin recalcular de la nada.
   * `clock` = hora que marca, en minutos desde la medianoche.
   */
  setPath(path: RoadPath, clock: number) {
    this.path = path;
    this.onward = 0;
    this.announced.clear();
    this.arrived = false;
    this.lag = 1.5;
    this.recalcBanner = 0;
    this.recalcIn = Infinity;
    this.pendingFollow = 0;
    this.lastLine = '';
    this.startClock = clock;
    this.elapsed = 0;
    this.enabled = true;
    this.setMode('normal');
  }

  /** llegaste: el GPS lo dice una vez */
  arrived = false;

  setMode(m: 'normal' | 'broken' | 'never') {
    this.mode = m;
    this.modeT = 0;
    this.muted = m === 'broken';
    if (m === 'broken') window.speechSynthesis?.cancel();
  }

  repeat() {
    if (this.lastLine) this.speak(this.lastLine, true);
    else this.speak(`Siga por ${this.path.streetAt(this.gpsS)}.`, true);
  }

  update(dt: number, s: number, speed: number, yaw: number) {
    this.elapsed += dt;
    // el GPS siempre va un poco atrasado; al recalcular, salta varios metros para atrás
    this.lag = Math.max(1.5, this.lag - dt * 0.6);
    this.gpsS = Math.max(0, s - this.lag);

    this.modeT += dt;
    if (this.enabled && this.mode === 'normal') {
      if (Math.abs(speed) > 1) this.recalcIn -= dt;
      if (this.recalcIn <= 0) {
        this.recalcIn = 9 + Math.random() * 9;
        this.lag = 7 + Math.random() * 9;
        this.recalcBanner = 2.6;
        this.speak('Recalculando.', true);
        this.pendingFollow = 2.4;
      }
      if (this.pendingFollow > 0) {
        this.pendingFollow -= dt;
        if (this.pendingFollow <= 0) this.speak(`Continúe por ${this.path.streetAt(this.gpsS)}.`);
      }
      this.path.corners.forEach((c, i) => {
        const d = c.s - this.gpsS;
        if (d < 150 && d > 70 && !this.announced.has(`f${i}`)) {
          this.announced.add(`f${i}`);
          this.speak(`En ${Math.round(d / 10) * 10} metros, gire a la ${c.dir} en ${c.street}.`);
        }
        if (d < 35 && d > 0 && !this.announced.has(`n${i}`)) {
          this.announced.add(`n${i}`);
          this.speak(`Gire a la ${c.dir}.`, true);
        }
        if (d < -18 && !this.announced.has(`a${i}`)) {
          this.announced.add(`a${i}`);
          this.speak(`Continúe por ${c.street}.`);
        }
      });
      if (!this.arrived && this.onward === 0 && this.path.extra === 0 && s > this.path.length - 8) {
        this.arrived = true;
        this.speak('Llegó a su destino.', true);
      }
    }
    this.recalcBanner = Math.max(0, this.recalcBanner - dt);

    this.drawT -= dt;
    if (this.drawT <= 0) {
      this.drawT = Math.abs(speed) > 0.1 || this.recalcBanner > 0 || this.mode !== 'normal' ? 1 / 10 : 1 / 3;
      this.draw(yaw);
    }
  }

  private draw(yaw: number) {
    const g = this.g;
    if (this.mode === 'broken') return this.drawBroken();
    const sg = this.gpsS;
    const me = this.path.pointAt(sg);
    // orientación: la del camino donde el GPS cree que estás (no la real)
    const hy = this.path.yawAt(sg) * 0.85 + yaw * 0.15;
    const fx = -Math.sin(hy);
    const fz = -Math.cos(hy);
    const rx = Math.cos(hy);
    const rz = -Math.sin(hy);
    const cx = W / 2;
    const cy = H * 0.68;
    const scale = 2.3;
    const P = (x: number, z: number): [number, number] => {
      const dx = x - me.x;
      const dz = z - me.z;
      return [cx + (dx * rx + dz * rz) * scale, cy - (dx * fx + dz * fz) * scale];
    };

    g.fillStyle = '#0e141b';
    g.fillRect(0, 0, W, H);
    // manzanas del barrio (cuadrícula falsa)
    g.strokeStyle = '#1c2633';
    g.lineWidth = 12;
    g.lineCap = 'round';
    const step = 55;
    const R = 220;
    const gx0 = Math.floor((me.x - R) / step) * step;
    const gz0 = Math.floor((me.z - R) / step) * step;
    for (let x = gx0; x < me.x + R; x += step) {
      g.beginPath();
      g.moveTo(...P(x + 12, me.z - R));
      g.lineTo(...P(x + 12, me.z + R));
      g.stroke();
    }
    for (let z = gz0; z < me.z + R; z += step) {
      g.beginPath();
      g.moveTo(...P(me.x - R, z + 20));
      g.lineTo(...P(me.x + R, z + 20));
      g.stroke();
    }
    // ruta: recorrida en gris, por delante en azul
    const poly = this.path.polyline;
    const split = Math.floor(sg / 4);
    g.lineJoin = 'round';
    g.lineWidth = 14;
    g.strokeStyle = '#3a4350';
    g.beginPath();
    poly.slice(0, split + 1).forEach((p, i) => (i ? g.lineTo(...P(p.x, p.z)) : g.moveTo(...P(p.x, p.z))));
    g.lineTo(...P(me.x, me.z));
    g.stroke();
    g.strokeStyle = '#3d8bff';
    g.beginPath();
    g.moveTo(...P(me.x, me.z));
    poly.slice(split + 1).forEach((p) => g.lineTo(...P(p.x, p.z)));
    g.stroke();
    // destino
    const end = poly[poly.length - 1];
    const [ex, ey] = P(end.x, end.z);
    g.fillStyle = '#ff4d4d';
    g.beginPath();
    g.arc(ex, ey, 9, 0, Math.PI * 2);
    g.fill();

    // flecha del auto
    g.save();
    g.translate(cx, cy);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#3d8bff';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -18);
    g.lineTo(13, 14);
    g.lineTo(0, 7);
    g.lineTo(-13, 14);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();

    // banner de instrucción
    const next = this.path.corners.find((c) => c.s > sg);
    if (this.recalcBanner > 0) {
      g.fillStyle = '#d97a00';
      g.fillRect(0, 0, W, 86);
      g.fillStyle = '#fff';
      g.font = `600 38px ${FONT}`;
      g.textAlign = 'left';
      const dots = '.'.repeat(1 + (Math.floor(performance.now() / 300) % 3));
      g.fillText('Recalculando' + dots, 30, 56);
    } else {
      g.fillStyle = '#12543a';
      g.fillRect(0, 0, W, 86);
      g.fillStyle = '#fff';
      g.textAlign = 'left';
      if (this.arrived) {
        g.font = `600 34px ${FONT}`;
        g.fillText('Llegó a su destino', 30, 56);
      } else if (next && next.s - sg < 250) {
        const d = Math.max(0, Math.round((next.s - sg) / 10) * 10);
        this.arrow(48, 43, next.dir === 'derecha' ? 1 : -1);
        g.font = `700 40px ${FONT}`;
        g.fillText(`${d} m`, 96, 56);
        g.font = `400 26px ${FONT}`;
        g.fillText(next.street, 240, 54);
      } else {
        this.arrow(48, 43, 0);
        g.font = `400 30px ${FONT}`;
        g.fillText(`Siga por ${this.path.streetAt(sg)}`, 96, 54);
      }
    }
    // barra inferior: hora · cuánto falta · llegada
    g.fillStyle = 'rgba(8,12,16,0.92)';
    g.fillRect(0, H - 56, W, 56);
    g.font = `400 24px ${FONT}`;
    g.fillStyle = '#c9d1d9';
    g.textAlign = 'left';
    g.fillText(this.clock, 20, H - 20);
    const remainKm = (Math.max(0, this.path.length - sg) + this.path.extra + this.onward) / 1000;
    const mins = Math.ceil(remainKm * 2.1);
    if (this.mode === 'never') {
      const blink = Math.floor(performance.now() / 700) % 2 === 0;
      g.fillStyle = blink ? '#ff4d4d' : '#a33';
      g.font = `700 26px ${FONT}`;
      g.textAlign = 'center';
      g.fillText('Tiempo restante: NUNCA', W / 2 + 30, H - 20);
    } else {
      const etaM = this.startClock + this.elapsed / 60 + mins;
      const eta = `${String(Math.floor(etaM / 60) % 24).padStart(2, '0')}:${String(Math.floor(etaM % 60)).padStart(2, '0')}`;
      g.textAlign = 'center';
      g.font = `600 25px ${FONT}`;
      g.fillStyle = '#e6edf3';
      g.fillText(`Faltan ${remainKm.toFixed(1).replace('.', ',')} km · ${mins} min`, W / 2 + 10, H - 20);
      g.textAlign = 'right';
      g.font = `400 22px ${FONT}`;
      g.fillStyle = '#8b949e';
      g.fillText(`Llegada ${eta}`, W - 20, H - 20);
    }
    g.fillStyle = '#6e7681';
    g.font = `400 18px ${FONT}`;
    g.textAlign = 'right';
    g.fillText(`→ ${this.path.destination}`, W - 16, 110);
    if (this.mode === 'never' && this.modeT < 1.2) this.noise(1 - this.modeT / 1.2);

    this.texture.needsUpdate = true;
  }

  private noise(k: number) {
    const g = this.g;
    for (let i = 0; i < 1500 * k; i++) {
      const v = Math.floor(Math.random() * 255);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(Math.random() * W, Math.random() * H, 3, 3);
    }
    for (let i = 0; i < 8 * k; i++) {
      const y = Math.random() * H;
      g.drawImage(this.canvas, 0, y, W, 20, (Math.random() - 0.5) * 120 * k, y, W, 20);
    }
  }

  /** GPS roto: primero estática, después pantalla vacía buscando señal */
  private drawBroken() {
    const g = this.g;
    g.fillStyle = '#05070a';
    g.fillRect(0, 0, W, H);
    if (this.modeT < 1.8) this.noise(1);
    else {
      g.fillStyle = '#30363d';
      g.font = `400 28px ${FONT}`;
      g.textAlign = 'center';
      if (Math.floor(performance.now() / 900) % 2 === 0) g.fillText('Buscando señal GPS…', W / 2, H / 2);
      g.font = `400 20px ${FONT}`;
      g.fillText('— km · — min', W / 2, H / 2 + 40);
      if (Math.random() < 0.04) this.noise(0.4);
    }
    this.texture.needsUpdate = true;
  }

  private arrow(x: number, y: number, dir: number) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.strokeStyle = '#fff';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(0, 26);
    g.lineTo(0, 0);
    if (dir !== 0) g.lineTo(dir * 18, 0);
    g.stroke();
    g.fillStyle = '#fff';
    g.beginPath();
    if (dir === 0) {
      g.moveTo(-12, 2);
      g.lineTo(12, 2);
      g.lineTo(0, -16);
    } else {
      g.moveTo(dir * 16, -12);
      g.lineTo(dir * 16, 12);
      g.lineTo(dir * 32, 0);
    }
    g.fill();
    g.restore();
  }
}
