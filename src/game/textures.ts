import * as THREE from 'three';
import { mulberry32, range, pick, type RNG } from './rng';

/**
 * Texturas generadas por código para el prototipo.
 * Cada una representa ~2x2 m (salvo las de calle). En la Fase 3 se reemplazan
 * por texturas reales (Poly Haven / ambientCG / fotos propias).
 */

const cache = new Map<string, THREE.Texture>();
const cached = (key: string, make: () => THREE.Texture) => {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
};

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function toTex(c: HTMLCanvasElement, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

type G = CanvasRenderingContext2D;

function speckle(g: G, w: number, h: number, r: RNG, n: number, alpha: number, colors: string[], size = 3) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * r();
    g.fillStyle = pick(r, colors);
    const s = 1 + r() * size;
    g.fillRect(r() * w, r() * h, s, s);
  }
  g.globalAlpha = 1;
}

/** Mugre: oscurece abajo y chorreaduras desde arriba. */
function grime(g: G, w: number, h: number, r: RNG, strength = 1) {
  const grad = g.createLinearGradient(0, h * 0.55, 0, h);
  grad.addColorStop(0, 'rgba(30,22,14,0)');
  grad.addColorStop(1, `rgba(30,22,14,${0.5 * strength})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) {
    const x = r() * w;
    const len = h * range(r, 0.1, 0.55);
    const gr = g.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, `rgba(18,14,10,${0.35 * strength})`);
    gr.addColorStop(1, 'rgba(18,14,10,0)');
    g.fillStyle = gr;
    g.fillRect(x, 0, range(r, 2, 12), len);
  }
}

/** Ladrillo hueco sin revocar (el clásico naranja). */
export const brickTex = () =>
  cached('brick', () => {
    const W = 512;
    const [c, g] = canvas(W, W);
    const r = mulberry32(7);
    g.fillStyle = '#5f5a52';
    g.fillRect(0, 0, W, W);
    const cols = 6;
    const rows = 12;
    const bw = W / cols;
    const bh = W / rows;
    for (let row = 0; row < rows; row++) {
      const off = (row % 2) * (bw / 2);
      for (let i = -1; i <= cols; i++) {
        const x = i * bw + off;
        const y = row * bh;
        const l = range(r, -7, 7);
        g.fillStyle = `hsl(${range(r, 12, 22)},${range(r, 42, 58)}%,${30 + l}%)`;
        g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
        g.fillStyle = 'rgba(0,0,0,0.18)';
        g.fillRect(x + 3, y + bh - 7, bw - 6, 4);
        if (r() < 0.06) {
          // ladrillo roto: se ve el hueco
          g.fillStyle = '#1a120c';
          g.fillRect(x + bw * 0.3, y + bh * 0.3, bw * 0.35, bh * 0.4);
        }
      }
    }
    speckle(g, W, W, r, 4000, 0.25, ['#000', '#3a2a20', '#c08060']);
    grime(g, W, W, r);
    return toTex(c);
  });

/** Bloque de cemento gris. */
export const blockTex = () =>
  cached('block', () => {
    const W = 512;
    const [c, g] = canvas(W, W);
    const r = mulberry32(11);
    g.fillStyle = '#4c4b48';
    g.fillRect(0, 0, W, W);
    const cols = 5;
    const rows = 10;
    const bw = W / cols;
    const bh = W / rows;
    for (let row = 0; row < rows; row++) {
      const off = (row % 2) * (bw / 2);
      for (let i = -1; i <= cols; i++) {
        const l = range(r, 0, 10);
        g.fillStyle = `hsl(40,4%,${38 + l}%)`;
        g.fillRect(i * bw + off + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
    speckle(g, W, W, r, 6000, 0.3, ['#222', '#777', '#555']);
    grime(g, W, W, r, 1.2);
    return toTex(c);
  });

/** Revoque pintado, descascarado (se ve el ladrillo abajo). */
export const plasterTex = (hex: string) =>
  cached('plaster' + hex, () => {
    const W = 512;
    const [c, g] = canvas(W, W);
    const r = mulberry32(hex.length * 97 + parseInt(hex.slice(1), 16));
    g.fillStyle = hex;
    g.fillRect(0, 0, W, W);
    speckle(g, W, W, r, 9000, 0.12, ['#000', '#fff'], 4);
    // manchas de humedad
    for (let i = 0; i < 6; i++) {
      const x = r() * W;
      const y = r() * W;
      const rad = range(r, 30, 120);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(40,35,25,0.35)');
      gr.addColorStop(1, 'rgba(40,35,25,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // descascarado
    for (let i = 0; i < 7; i++) {
      const x = r() * W;
      const y = r() * W;
      g.fillStyle = `hsl(18,45%,${range(r, 26, 34)}%)`;
      g.beginPath();
      const n = 9;
      const rad = range(r, 12, 45);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const rr = rad * range(r, 0.5, 1.3);
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.7);
      }
      g.fill();
    }
    grime(g, W, W, r, 1.1);
    return toTex(c);
  });

/** Chapa acanalada galvanizada con óxido. */
export const chapaTex = (rusty = 0.5) =>
  cached('chapa' + rusty, () => {
    const W = 256;
    const [c, g] = canvas(W, W);
    const r = mulberry32(23 + Math.round(rusty * 10));
    for (let x = 0; x < W; x++) {
      const v = Math.sin((x / W) * Math.PI * 2 * 14);
      const l = 40 + v * 9;
      g.fillStyle = `hsl(200,4%,${l}%)`;
      g.fillRect(x, 0, 1, W);
    }
    for (let i = 0; i < 18 * rusty; i++) {
      const x = r() * W;
      const y = r() * W;
      const rad = range(r, 8, 40);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(110,55,25,0.75)');
      gr.addColorStop(1, 'rgba(110,55,25,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 25; i++) {
      const x = r() * W;
      g.fillStyle = `rgba(90,45,20,${0.3 * rusty})`;
      g.fillRect(x, r() * W * 0.5, range(r, 1, 4), range(r, 20, 120));
    }
    speckle(g, W, W, r, 1500, 0.2, ['#000', '#6b3a1c']);
    return toTex(c);
  });

/** Puerta/portón de chapa pintada. */
export const metalDoorTex = (hex: string) =>
  cached('door' + hex, () => {
    const W = 256;
    const H = 512;
    const [c, g] = canvas(W, H);
    const r = mulberry32(parseInt(hex.slice(1), 16));
    g.fillStyle = hex;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 6;
    g.strokeRect(24, 24, W - 48, H * 0.42);
    g.strokeRect(24, H * 0.5, W - 48, H * 0.45);
    g.fillStyle = '#222';
    g.fillRect(W - 50, H * 0.48, 18, 30); // cerradura
    for (let i = 0; i < 14; i++) {
      const x = r() * W;
      const y = H * range(r, 0.6, 1);
      const rad = range(r, 10, 50);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(100,50,20,0.7)');
      gr.addColorStop(1, 'rgba(100,50,20,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    speckle(g, W, H, r, 3000, 0.2, ['#000', '#fff']);
    return toTex(c, false);
  });

/** Calle de tierra: u = a lo ancho (0..1), v = a lo largo. */
export const dirtRoadTex = () =>
  cached('dirtroad', () => {
    const W = 256;
    const H = 512;
    const [c, g] = canvas(W, H);
    const r = mulberry32(31);
    g.fillStyle = '#463928';
    g.fillRect(0, 0, W, H);
    for (const cx of [0.3, 0.7]) {
      const gr = g.createLinearGradient(W * cx - 22, 0, W * cx + 22, 0);
      gr.addColorStop(0, 'rgba(30,24,16,0)');
      gr.addColorStop(0.5, 'rgba(30,24,16,0.55)');
      gr.addColorStop(1, 'rgba(30,24,16,0)');
      g.fillStyle = gr;
      g.fillRect(W * cx - 22, 0, 44, H);
    }
    speckle(g, W, H, r, 9000, 0.5, ['#6b5a44', '#2b2218', '#7a6b55', '#1d1610'], 4);
    // bordes con pasto seco
    for (let i = 0; i < 900; i++) {
      const side = r() < 0.5 ? r() * 30 : W - r() * 30;
      g.strokeStyle = pick(r, ['#3b3a22', '#4a4628', '#2c2c18']);
      g.globalAlpha = 0.7;
      g.beginPath();
      const y = r() * H;
      g.moveTo(side, y);
      g.lineTo(side + range(r, -4, 4), y - range(r, 4, 14));
      g.stroke();
    }
    g.globalAlpha = 1;
    return toTex(c);
  });

/** Terreno general (baldíos, banquinas). */
export const groundTex = () =>
  cached('ground', () => {
    const W = 256;
    const [c, g] = canvas(W, W);
    const r = mulberry32(37);
    g.fillStyle = '#3a3123';
    g.fillRect(0, 0, W, W);
    for (let i = 0; i < 30; i++) {
      const x = r() * W;
      const y = r() * W;
      const rad = range(r, 10, 50);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(55,58,30,0.6)');
      gr.addColorStop(1, 'rgba(55,58,30,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    speckle(g, W, W, r, 5000, 0.5, ['#5b4d3a', '#1f1a12', '#4b4a2c'], 3);
    // basura: pedacitos de plástico de colores
    speckle(g, W, W, r, 40, 0.8, ['#a33', '#36a', '#ddd', '#3a3'], 3);
    return toTex(c);
  });

/** Asfalto roto con línea central gastada: u = ancho, v = largo. */
export const asphaltTex = () =>
  cached('asphalt', () => {
    const W = 256;
    const H = 512;
    const [c, g] = canvas(W, H);
    const r = mulberry32(41);
    g.fillStyle = '#29292b';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, r, 12000, 0.4, ['#3a3a3c', '#18181a', '#444'], 2);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `rgba(15,15,16,${range(r, 0.3, 0.6)})`;
      g.fillRect(r() * W, r() * H, range(r, 30, 90), range(r, 30, 120));
    }
    // línea central gastada
    g.fillStyle = 'rgba(210,200,150,0.28)';
    for (let y = 0; y < H; y += 160) g.fillRect(W / 2 - 3, y, 6, 80);
    // grietas
    g.strokeStyle = '#111';
    g.lineWidth = 1.5;
    for (let i = 0; i < 10; i++) {
      let x = r() * W;
      let y = r() * H;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 14; k++) {
        x += range(r, -10, 10);
        y += range(r, -12, 12);
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // bordes con tierra
    for (const [x0, x1] of [
      [0, 26],
      [W, W - 26],
    ]) {
      const gr = g.createLinearGradient(x0, 0, x1, 0);
      gr.addColorStop(0, 'rgba(60,48,32,0.9)');
      gr.addColorStop(1, 'rgba(60,48,32,0)');
      g.fillStyle = gr;
      g.fillRect(Math.min(x0, x1), 0, 26, H);
    }
    return toTex(c);
  });

/** Vereda de baldosas de cemento. */
export const sidewalkTex = () =>
  cached('sidewalk', () => {
    const W = 256;
    const [c, g] = canvas(W, W);
    const r = mulberry32(43);
    g.fillStyle = '#5c5952';
    g.fillRect(0, 0, W, W);
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        g.fillStyle = `hsl(40,5%,${32 + r() * 8}%)`;
        g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62);
        if (r() < 0.2) g.clearRect(x * 64 + 10, y * 64 + 10, 30, 20); // baldosa que falta
      }
    speckle(g, W, W, r, 3000, 0.3, ['#222', '#888']);
    return toTex(c);
  });

/** Pintadas en paredes (fondo transparente). Textos inventados, nada de marcas ni políticos. */
const GRAFFITI = [
  ['KIOSCO', 'EL TURCO'],
  ['SE VENDE', 'DUEÑO'],
  ['AGUANTE', 'EL BARRIO'],
  ['NO TIRAR', 'BASURA'],
  ['GOMERÍA', '24 HS'],
  ['FLETES', 'ECONÓMICOS'],
  ['LUCHO ♥ MARI'],
  ['CUMBIA', 'NENA'],
  ['ACÁ NO', 'SE PARA'],
  ['VOLVÉ', 'TEMPRANO'],
];

export const graffitiTex = (i: number) =>
  cached('graf' + i, () => {
    const W = 512;
    const H = 256;
    const [c, g] = canvas(W, H);
    const r = mulberry32(100 + i);
    const lines = GRAFFITI[i % GRAFFITI.length];
    const color = pick(r, ['#9e1f17', '#1b3a86', '#111111', '#2a6b2e', '#b5651d']);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate(range(r, -0.06, 0.06));
    const size = lines.length > 1 ? 74 : 64;
    g.font = `${r() < 0.5 ? 'italic ' : ''}900 ${size}px Impact, "Arial Black", sans-serif`;
    lines.forEach((t, k) => g.fillText(t, 0, (k - (lines.length - 1) / 2) * size * 1.05));
    g.restore();
    // firmas/garabatos
    g.strokeStyle = pick(r, ['#111', '#333', '#1b3a86']);
    g.lineWidth = 4;
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      let x = range(r, 20, W - 140);
      let y = range(r, 30, H - 30);
      g.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += range(r, 10, 30);
        y += range(r, -25, 25);
        g.quadraticCurveTo(x - 10, y + range(r, -30, 30), x, y);
      }
      g.stroke();
    }
    // desgaste
    g.globalCompositeOperation = 'destination-out';
    speckle(g, W, H, r, 5000, 0.8, ['#000'], 5);
    g.globalCompositeOperation = 'source-over';
    return toTex(c, false);
  });

/** Ajusta las UV de una caja para que la textura se repita cada `tile` metros. */
export function tiledBox(w: number, h: number, d: number, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++)
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(idx, (uv.getX(idx) * dims[f][0]) / tile, (uv.getY(idx) * dims[f][1]) / tile);
    }
  return g;
}
