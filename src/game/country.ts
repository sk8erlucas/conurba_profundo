import * as THREE from 'three';
import { Batcher, type Lamp } from './world';
import { COUNTRY_APPROACH, RoadPath } from './path';
import { HOME } from './home';
import { photoMat, tiledBox } from './textures';
import { mulberry32, range, pick } from './rng';

/**
 * Escena 8: la llegada al country Los Alerces.
 * Afuera del paredón sigue el conurbano (tierra, oscuridad). Adentro está todo iluminado y prolijo:
 * faroles blancos, pasto cortado, casas con las ventanas prendidas, una pileta iluminada.
 * La garita está vacía, con la luz prendida, y la barrera arriba. Y no se escucha nada.
 *
 * Todo en coordenadas locales de la casa de Diego (HOME): el grupo está parado en HOME.
 */

/** eje de la avenida de entrada (x) */
const AX = -60;
/** paredón y portón (z) */
const GATE_Z = 100;
/** calle de la casa (z), la misma de home.ts */
const STREET_Z = 29.5;
/** donde arranca el auto, afuera, sobre la tierra */
const START_Z = COUNTRY_APPROACH;
const ROAD_HW = 3.6;

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });

/** plano horizontal con UV que se repiten cada `tile` metros */
function flat(w: number, d: number, tile: number) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  return g;
}

/** mancha de luz en el piso (se suma a lo que haya abajo) */
function poolTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.7, 'rgba(255,255,255,0.15)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** cartel de texto (canvas) */
function signTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Country {
  group = new THREE.Group();
  lamps: Lamp[] = [];
  path: RoadPath;
  /** metros del recorrido: la garita, los lomos de burro */
  readonly gateS: number;
  readonly bumps: number[];
  /** dónde está la barrera (mundo), para el sonido */
  readonly barrierPos: THREE.Vector3;
  /** 0 = afuera, 1 = adentro del country (niebla, luz y silencio) */
  inside = 0;
  private barrier = new THREE.Group();
  private barrierAngle = 1.38;
  private barrierTarget = 1.38;
  private chair = new THREE.Group();
  private chairSpin = 0;
  private t = 0;

  constructor(scene: THREE.Scene) {
    const G = this.group;
    G.position.copy(HOME);
    G.visible = false;
    scene.add(G);
    const I = new THREE.Matrix4();
    const b = new Batcher();
    const r = mulberry32(412);

    // ---------- el recorrido: afuera → portón → avenida → calle de casa → entrada del auto ----------
    const w = (x: number, z: number): [number, number] => [HOME.x + x, HOME.z + z];
    this.path = new RoadPath({
      points: [w(AX, START_Z), w(AX, STREET_Z), w(0.25, STREET_Z), w(0.25, 7.2)],
      radii: [10, 6],
      streets: ['Acceso Los Alerces', 'Los Aromos', 'Los Aromos 412'],
      destination: 'Casa',
      extra: 0,
    });
    this.gateS = START_Z - GATE_Z;
    this.bumps = [START_Z - 72, START_Z - 47];

    // ---------- materiales ----------
    const lawn = photoMat('grass', 1, 1, { color: 0x4d8a36 });
    const asphalt = photoMat('asphalt', 1, 1, { color: 0x3e3e42 });
    const dirt = photoMat('mud', 1, 1, { color: 0x5d564c });
    const curb = std({ color: 0xc9c5bb, roughness: 0.8 });
    const paint = std({ color: 0xd8d6cc, roughness: 0.7 });
    const yellow = std({ color: 0xd9a514, roughness: 0.6 });
    const blackStripe = std({ color: 0x141414, roughness: 0.6 });
    const concrete = std({ color: 0x9a968e, roughness: 0.75 });
    const stone = std({ color: 0x8c826f, roughness: 0.95 });
    const stoneDark = std({ color: 0x6e665a, roughness: 0.9 });
    const hedge = std({ color: 0x1f3d18, roughness: 1 });
    // copas iluminadas desde abajo por los reflectores
    const leaves = std({ color: 0x24441d, roughness: 1, emissive: 0x2e5a1c, emissiveIntensity: 0.22 });
    const trunk = std({ color: 0x3b2a1e, roughness: 1 });
    const poleMat = std({ color: 0x2b2d30, roughness: 0.5, metalness: 0.6 });
    const white = std({ color: 0xb9b4aa, roughness: 0.9 });
    const gray = std({ color: 0x8e8f8f, roughness: 0.85 });
    const wood = std({ color: 0x7a5233, roughness: 0.7 });
    const roof = std({ color: 0x2a2b2e, roughness: 0.8 });
    const garage = std({ color: 0x55585c, roughness: 0.5, metalness: 0.3 });
    const glassDark = std({ color: 0x0b0e12, roughness: 0.12, metalness: 0.6 });
    const winWarm = std({ color: 0x201408, emissive: 0xffc68a, emissiveIntensity: 1.0 });
    const winCool = std({ color: 0x14161a, emissive: 0xe2ecff, emissiveIntensity: 0.7 });
    const sconce = std({ color: 0x221a10, emissive: 0xffd9a0, emissiveIntensity: 3 });
    const poolMat = std({ color: 0x062430, emissive: 0x2fc4ff, emissiveIntensity: 1.1, roughness: 0.2 });
    const lampMat = std({ color: 0x222222, emissive: 0xfff0d8, emissiveIntensity: 3.5 });
    const glass = new THREE.MeshBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.1, depthWrite: false });
    const glow = new THREE.MeshBasicMaterial({
      map: poolTexture(),
      color: 0xffd9a8,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    // las balizas y apliques: manchitas chicas y suaves
    const glowSoft = glow.clone();
    glowSoft.opacity = 0.16;
    const glowCool = glow.clone();
    glowCool.color.setHex(0xdfeaff);
    const glowPool = glow.clone();
    glowPool.color.setHex(0x2aa8ff);
    glowPool.opacity = 0.35;

    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, M = I, ry = 0) =>
      b.add(new THREE.BoxGeometry(w, h, d), mat, M, [x, y, z], [0, ry, 0]);
    const pool = (x: number, z: number, size: number, mat = glow) => b.add(flat(size, size, size), mat, I, [x, 0.03, z]);

    // ---------- piso ----------
    // pasto cortado en todo el country (adentro del paredón)
    b.add(flat(260, 160, 3), lawn, I, [-40, 0, 20]);
    // afuera: sigue la tierra del conurbano
    b.add(flat(7, START_Z - GATE_Z + 2, 2.6), dirt, I, [AX, 0.02, (START_Z + GATE_Z) / 2]);
    // asfalto nuevo: la avenida y la calle de casa
    const insideLen = GATE_Z + 1 - (STREET_Z + 3.5);
    b.add(flat(ROAD_HW * 2, insideLen, 3), asphalt, I, [AX, 0.02, STREET_Z + 3.5 + insideLen / 2]);
    b.add(flat(110, 7, 3), asphalt, I, [AX - ROAD_HW + 55, 0.02, STREET_Z]);
    // esquina redondeada (por adentro de la curva) y la entrada del auto de casa, ensanchada
    // (cuarto de círculo: rellena el triángulo entre la avenida y la calle)
    const corner = new THREE.Shape();
    const c0x = AX + ROAD_HW;
    const c0z = STREET_Z + 3.5;
    const CR = 5.5;
    corner.moveTo(c0x, -c0z);
    corner.lineTo(c0x + CR, -c0z);
    corner.absarc(c0x + CR, -(c0z + CR), CR, Math.PI / 2, Math.PI, false);
    corner.lineTo(c0x, -c0z);
    const cornerGeo = new THREE.ShapeGeometry(corner, 10);
    cornerGeo.rotateX(-Math.PI / 2);
    b.add(cornerGeo, asphalt, I, [0, 0.019, 0]);
    box(9, 0.025, 3.9, concrete, 2.0, 0.0125, 23.95);

    // línea blanca discontinua en el medio
    for (let z = STREET_Z + 8; z < GATE_Z - 2; z += 6) box(0.12, 0.01, 2.6, paint, AX, 0.032, z);
    for (let x = AX + 9; x < 48; x += 6) box(2.6, 0.01, 0.12, paint, x, 0.032, STREET_Z);
    // cordones blancos
    const curbZ0 = STREET_Z + 3.5 + CR;
    box(0.15, 0.12, GATE_Z - curbZ0, curb, AX + ROAD_HW + 0.07, 0.06, (GATE_Z + curbZ0) / 2);
    box(0.15, 0.12, GATE_Z - (STREET_Z - 3.5), curb, AX - ROAD_HW - 0.07, 0.06, (GATE_Z + STREET_Z - 3.5) / 2);
    box(110 - CR, 0.12, 0.15, curb, AX + ROAD_HW + CR + (110 - CR) / 2 - 0.5, 0.06, STREET_Z + 3.57);
    for (const [x0, x1] of [
      [AX - ROAD_HW, -0.5],
      [5, 49],
    ])
      box(x1 - x0, 0.12, 0.15, curb, (x0 + x1) / 2, 0.06, STREET_Z - 3.57);

    // lomos de burro: franjas amarillas y negras
    for (const s of this.bumps) {
      const z = START_Z - s;
      for (let i = 0; i < 8; i++) box(0.9, 0.07, 0.7, i % 2 ? blackStripe : yellow, AX - ROAD_HW + 0.45 + i * 0.9, 0.035, z);
    }

    // ---------- paredón perimetral con concertina ----------
    const wallH = 2.5;
    const wallSeg = (x0: number, x1: number) => {
      b.add(tiledBox(x1 - x0, wallH, 0.35, 2), stone, I, [(x0 + x1) / 2, wallH / 2, GATE_Z + 0.3]);
      box(x1 - x0, 0.12, 0.5, stoneDark, (x0 + x1) / 2, wallH + 0.06, GATE_Z + 0.3);
      // ligustro alto del lado de adentro
      box(x1 - x0, 2.2, 1.2, hedge, (x0 + x1) / 2, 1.1, GATE_Z - 0.8);
      const ring = new THREE.TorusGeometry(0.24, 0.012, 3, 10);
      for (let x = x0 + 0.3; x < x1; x += 0.55) b.add(ring, poleMat, I, [x, wallH + 0.36, GATE_Z + 0.3], [0, Math.PI / 2 + 0.25, 0]);
    };
    wallSeg(-150, AX - ROAD_HW - 2.1);
    wallSeg(AX + ROAD_HW + 1.1, 60);
    // pilares de la entrada
    for (const x of [AX - ROAD_HW - 1.6, AX + ROAD_HW + 0.6]) {
      box(1.0, 3.3, 1.0, stone, x, 1.65, GATE_Z + 0.3);
      box(1.2, 0.15, 1.2, stoneDark, x, 3.37, GATE_Z + 0.3);
    }
    // cartel del country sobre el paredón (de afuera), con las letras iluminadas
    const nameTex = signTexture(1024, 256, (g, W, H) => {
      g.fillStyle = '#2a2620';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#f2e3c2';
      g.textAlign = 'center';
      g.font = '600 120px Georgia, serif';
      g.fillText('LOS ALERCES', W / 2, 150);
      g.font = '400 44px Georgia, serif';
      g.fillText('C O U N T R Y   C L U B', W / 2, 220);
    });
    const nameSign = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 1.75),
      new THREE.MeshStandardMaterial({ map: nameTex, emissiveMap: nameTex, emissive: 0xffe2b8, emissiveIntensity: 0.55, roughness: 0.6 }),
    );
    nameSign.position.set(AX - ROAD_HW - 7, 1.45, GATE_Z + 0.49);
    G.add(nameSign);
    // bañadores de luz al pie del cartel
    for (const dx of [-2.6, 0, 2.6]) {
      box(0.3, 0.12, 0.2, sconce, nameSign.position.x + dx, 0.06, GATE_Z + 0.75);
    }
    pool(nameSign.position.x, GATE_Z + 1.2, 9);

    // ---------- la garita y el techito del acceso ----------
    // techo sobre la avenida, con downlights
    const cz = GATE_Z - 3.5;
    for (const x of [AX - ROAD_HW - 0.6, AX + ROAD_HW + 0.6])
      for (const z of [cz - 3, cz + 3]) box(0.25, 4.6, 0.25, white, x, 2.3, z);
    box(ROAD_HW * 2 + 2.6, 0.35, 7.6, white, AX, 4.75, cz);
    const fasciaTex = signTexture(1024, 96, (g, W, H) => {
      g.fillStyle = '#eceae4';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#2b3a2e';
      g.textAlign = 'center';
      g.font = '600 58px "Segoe UI", sans-serif';
      g.fillText('CONTROL DE ACCESO', W / 2, 68);
    });
    const fascia = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HW * 2 + 2.6, 0.35), std({ map: fasciaTex }));
    fascia.position.set(AX, 4.75, cz + 3.81);
    G.add(fascia);
    const down = new THREE.CircleGeometry(0.16, 16);
    down.rotateX(Math.PI / 2);
    for (const x of [AX - 2, AX + 2]) for (const z of [cz - 2, cz + 2]) b.add(down, lampMat, I, [x, 4.56, z]);
    for (const z of [cz - 1.8, cz + 1.8]) {
      const lamp: Lamp = { pos: HOME.clone().add(new THREE.Vector3(AX, 4.2, z)), on: true, flicker: false, mat: lampMat, power: 0.16, color: 0xf4f7ff };
      this.lamps.push(lamp);
    }
    pool(AX, cz, 11, glowCool);

    // garita: abajo maciza, arriba vidrio, techo plano. Adentro, la luz prendida y nadie.
    const gx = AX - ROAD_HW - 3.0;
    const gz = cz + 0.6;
    const GW = 2.8;
    const GD = 3.2;
    box(GW, 1.0, GD, white, gx, 0.5, gz);
    for (const [x, z] of [
      [gx - GW / 2 + 0.06, gz - GD / 2 + 0.06],
      [gx + GW / 2 - 0.06, gz - GD / 2 + 0.06],
      [gx - GW / 2 + 0.06, gz + GD / 2 - 0.06],
      [gx + GW / 2 - 0.06, gz + GD / 2 - 0.06],
    ])
      box(0.12, 1.4, 0.12, poleMat, x, 1.7, z);
    box(GW + 0.6, 0.25, GD + 0.6, white, gx, 2.52, gz);
    // vidrios
    const gGlass = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), glass);
      m.position.set(x, 1.7, z);
      G.add(m);
    };
    gGlass(0.02, GD, gx + GW / 2, gz);
    gGlass(0.02, GD, gx - GW / 2, gz);
    gGlass(GW, 0.02, gx, gz + GD / 2);
    // del lado de atrás, la puerta abierta
    box(0.9, 2.3, 0.05, white, gx - GW / 2 - 0.42, 1.15, gz - GD / 2 - 0.35, I, 1.1);
    gGlass(GW - 1, 0.02, gx + 0.5, gz - GD / 2);
    // adentro: el piso blanco no se ve, se ve el tubo, el escritorio, el monitor
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.14), std({ color: 0x222222, emissive: 0xeef6ff, emissiveIntensity: 3 }));
    tube.position.set(gx, 2.37, gz);
    G.add(tube);
    this.lamps.push({ pos: HOME.clone().add(new THREE.Vector3(gx, 2.1, gz)), on: true, flicker: false, mat: tube.material as THREE.MeshStandardMaterial, power: 0.08, color: 0xe6f2ff });
    box(0.6, 0.05, 2.2, wood, gx + GW / 2 - 0.4, 1.0, gz);
    // monitor con las cámaras
    const camTex = signTexture(512, 320, (g, W, H) => {
      g.fillStyle = '#050607';
      g.fillRect(0, 0, W, H);
      const feeds = ['CAM 1  ACCESO', 'CAM 2  PERIMETRO N', 'CAM 3  LOS AROMOS', 'CAM 4  PERIMETRO S'];
      for (let i = 0; i < 4; i++) {
        const x = (i % 2) * (W / 2) + 4;
        const y = Math.floor(i / 2) * (H / 2) + 4;
        const fw = W / 2 - 8;
        const fh = H / 2 - 8;
        if (i === 3) {
          g.fillStyle = '#101820';
          g.fillRect(x, y, fw, fh);
          g.fillStyle = '#7fb0ff';
          g.font = '600 20px monospace';
          g.fillText('SIN SEÑAL', x + 70, y + fh / 2 + 6);
        } else {
          const grd = g.createLinearGradient(0, y, 0, y + fh);
          grd.addColorStop(0, '#1b1e1f');
          grd.addColorStop(1, '#3a3d3c');
          g.fillStyle = grd;
          g.fillRect(x, y, fw, fh);
          for (let k = 0; k < 900; k++) {
            const v = 40 + Math.random() * 60;
            g.fillStyle = `rgba(${v},${v},${v},0.5)`;
            g.fillRect(x + Math.random() * fw, y + Math.random() * fh, 2, 2);
          }
          // una calle vacía, en perspectiva
          g.strokeStyle = 'rgba(200,200,190,0.35)';
          g.beginPath();
          g.moveTo(x + fw * 0.2, y + fh);
          g.lineTo(x + fw * 0.48, y + fh * 0.4);
          g.moveTo(x + fw * 0.8, y + fh);
          g.lineTo(x + fw * 0.52, y + fh * 0.4);
          g.stroke();
        }
        g.fillStyle = '#e8e8e8';
        g.font = '14px monospace';
        g.fillText(feeds[i], x + 8, y + 18);
        g.fillText('00:44:12', x + fw - 80, y + fh - 10);
      }
    });
    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.36, 0.55),
      [std({ color: 0x111111 }), new THREE.MeshBasicMaterial({ map: camTex }), std({ color: 0x111111 }), std({ color: 0x111111 }), std({ color: 0x111111 }), std({ color: 0x111111 })],
    );
    monitor.position.set(gx + GW / 2 - 0.5, 1.25, gz + 0.5);
    monitor.rotation.y = Math.PI;
    G.add(monitor);
    // el mate y el termo, abandonados
    const mate = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 10), std({ color: 0x5a3a22 }));
    mate.position.set(gx + GW / 2 - 0.35, 1.07, gz - 0.5);
    G.add(mate);
    const termo = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 10), std({ color: 0x8a8d90, metalness: 0.7, roughness: 0.3 }));
    termo.position.set(gx + GW / 2 - 0.42, 1.18, gz - 0.7);
    G.add(termo);
    // la silla: girando despacito, como si alguien se acabara de levantar
    const fabric = std({ color: 0x15171a, roughness: 0.9 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.48), fabric);
    seat.position.y = 0.5;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, 0.06), fabric);
    back.position.set(0, 0.84, 0.22);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), poleMat);
    leg.position.y = 0.25;
    this.chair.add(seat, back, leg);
    this.chair.position.set(gx + 0.1, 0, gz + 0.2);
    this.chair.rotation.y = -1.2;
    G.add(this.chair);

    // la barrera: arriba
    box(0.42, 1.1, 0.42, yellow, AX - ROAD_HW - 0.45, 0.55, GATE_Z + 1.8);
    box(0.12, 0.7, 0.12, yellow, AX + ROAD_HW - 0.2, 0.35, GATE_Z + 1.8);
    this.barrier.position.set(AX - ROAD_HW - 0.45, 1.05, GATE_Z + 1.8);
    G.add(this.barrier);
    const stripes = signTexture(512, 16, (g, W, H) => {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? '#c81e1e' : '#f2f2f2';
        g.fillRect((i * W) / 16, 0, W / 16, H);
      }
    });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.1, 0.08), std({ map: stripes, roughness: 0.5 }));
    arm.position.x = 3.45 + 0.1;
    this.barrier.add(arm);
    this.barrierPos = HOME.clone().add(this.barrier.position);
    this.barrier.rotation.z = this.barrierAngle;

    // carteles
    const sign = (tex: THREE.Texture, w: number, h: number, x: number, z: number, ry: number, hgt = 1.9) => {
      b.add(new THREE.CylinderGeometry(0.035, 0.035, hgt, 6), poleMat, I, [x, hgt / 2, z]);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, color: 0x7a7a7a, roughness: 0.7 }));
      m.position.set(x, hgt + h / 2 - 0.1, z + 0.04 * Math.cos(ry));
      m.rotation.y = ry;
      G.add(m);
    };
    const stopTex = signTexture(256, 256, (g, W, H) => {
      g.fillStyle = '#f4f1e8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#b81d1d';
      g.fillRect(10, 10, W - 20, 90);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = '700 70px "Segoe UI", sans-serif';
      g.fillText('PARE', W / 2, 82);
      g.fillStyle = '#222';
      g.font = '600 26px "Segoe UI", sans-serif';
      g.fillText('IDENTIFÍQUESE', W / 2, 150);
      g.fillText('EN LA GARITA', W / 2, 186);
      g.font = '400 20px "Segoe UI", sans-serif';
      g.fillText('apague las luces altas', W / 2, 228);
    });
    sign(stopTex, 0.75, 0.75, AX + ROAD_HW + 0.9, GATE_Z + 6, 0);
    const slowTex = signTexture(256, 256, (g, W, H) => {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(W / 2, H / 2, 124, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#c81e1e';
      g.beginPath();
      g.arc(W / 2, H / 2, 124, 0, Math.PI * 2);
      g.arc(W / 2, H / 2, 98, 0, Math.PI * 2, true);
      g.fill();
      g.fillStyle = '#111';
      g.textAlign = 'center';
      g.font = '700 110px "Segoe UI", sans-serif';
      g.fillText('20', W / 2, H / 2 + 38);
    });
    sign(slowTex, 0.6, 0.6, AX + ROAD_HW + 0.9, GATE_Z - 12, 0);
    const bumpTex = signTexture(256, 256, (g, W, H) => {
      g.fillStyle = '#f0b400';
      g.translate(W / 2, H / 2);
      g.rotate(Math.PI / 4);
      g.fillRect(-88, -88, 176, 176);
      g.rotate(-Math.PI / 4);
      g.fillStyle = '#111';
      g.textAlign = 'center';
      g.font = '700 28px "Segoe UI", sans-serif';
      g.fillText('LOMO', 0, -6);
      g.fillText('DE BURRO', 0, 26);
    });
    for (const s of this.bumps) sign(bumpTex, 0.7, 0.7, AX + ROAD_HW + 0.9, START_Z - s + 14, 0);

    // ---------- faroles: blancos, todos prendidos ----------
    const addLamp = (x: number, z: number, dirX: number, dirZ: number) => {
      const yaw = Math.atan2(dirX, dirZ);
      const M = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1));
      b.add(new THREE.CylinderGeometry(0.06, 0.09, 5.2, 8), poleMat, M, [0, 2.6, 0]);
      b.add(new THREE.BoxGeometry(0.07, 0.07, 1.3), poleMat, M, [0, 5.15, 0.6]);
      b.add(new THREE.BoxGeometry(0.34, 0.1, 0.6), poleMat, M, [0, 5.12, 1.25]);
      b.add(new THREE.BoxGeometry(0.28, 0.02, 0.5), lampMat, M, [0, 5.06, 1.25]);
      const head = new THREE.Vector3(0, 4.95, 1.25).applyMatrix4(M);
      this.lamps.push({ pos: head.clone().add(HOME), on: true, flicker: false, mat: lampMat, power: 0.55, color: 0xffe9cc });
      pool(head.x, head.z, 11);
    };
    for (let z = GATE_Z - 9; z > STREET_Z + 8; z -= 12) addLamp(AX - ROAD_HW - 0.5, z, 1, 0);
    for (let z = GATE_Z - 15; z > STREET_Z + 8; z -= 12) addLamp(AX + ROAD_HW + 0.5, z, -1, 0);
    // balizas bajas en el pasto, a lo largo de las veredas: un camino de puntitos de luz
    const bollard = (x: number, z: number) => {
      b.add(new THREE.CylinderGeometry(0.07, 0.08, 0.55, 8), poleMat, I, [x, 0.27, z]);
      b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 8), sconce, I, [x, 0.5, z]);
      pool(x, z, 2.6, glowSoft);
    };
    for (let z = GATE_Z - 5; z > STREET_Z + 6; z -= 6) {
      bollard(AX - ROAD_HW - 1.3, z);
      bollard(AX + ROAD_HW + 1.3, z - 3);
    }
    for (let x = AX + ROAD_HW + 8; x < 48; x += 6) bollard(x, STREET_Z + 3.5 + 1.3);
    for (let x = AX - ROAD_HW + 3; x < 48; x += 6) if (x < -3 || x > 7) bollard(x, STREET_Z - 3.5 - 1.3);
    // la casa de Diego, iluminada como las demás: bañadores en la fachada, luces bajo el alero
    // y reflectores al pie de los árboles del jardín (los árboles y la casa están en home.ts)
    const wash = new THREE.PlaneGeometry(1.6, 3.2);
    const glowWash = glow.clone();
    glowWash.opacity = 0.4;
    for (const x of [-3.6, -0.1, 4.45]) {
      b.add(wash, glowWash, I, [x, 1.5, 0.03]);
      b.add(new THREE.BoxGeometry(0.2, 0.08, 0.12), sconce, I, [x, 0.04, 0.35]);
    }
    for (const x of [-3.5, -1.5, 0.5, 2.3, 4.1]) b.add(down, lampMat, I, [x, 2.99, 0.6]);
    for (const [x, z] of [
      [-9, 6],
      [9.5, 3],
      [-11, -5],
      [11, 17],
    ]) {
      b.add(new THREE.BoxGeometry(0.16, 0.1, 0.16), sconce, I, [x + 0.5, 0.05, z + 0.5]);
      pool(x, z, 4, glowSoft);
    }

    // la entrada del auto de casa, marcada con balizas
    for (let z = 4; z < 24; z += 4.5) {
      bollard(-0.15, z);
      bollard(4.15, z);
    }
    for (let x = AX + 8; x < 50; x += 14) addLamp(x, STREET_Z + 4, 0, -1);
    for (const x of [AX + 15, -30, -8, 11, 24, 42]) addLamp(x, STREET_Z - 4, 0, 1);

    // ---------- casas ----------
    const house = (x: number, z: number, ry: number, k: number) => {
      const M = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
      const W = range(r, 11, 14);
      const D = range(r, 8, 10);
      const wallA = pick(r, [white, white, gray]);
      const wallB = pick(r, [wood, gray, white]);
      // planta baja
      b.add(tiledBox(W, 3.2, D, 2), wallA, M, [0, 1.6, -D / 2]);
      b.add(new THREE.BoxGeometry(W + 0.8, 0.25, D + 0.8), roof, M, [0, 3.3, -D / 2]);
      // planta alta, corrida
      const uw = W * 0.55;
      const ux = (k % 2 ? 1 : -1) * (W - uw) * 0.4;
      b.add(tiledBox(uw, 2.9, D - 1.5, 2), wallB, M, [ux, 4.85, -D / 2 - 0.6]);
      b.add(new THREE.BoxGeometry(uw + 1, 0.25, D - 0.6), roof, M, [ux, 6.4, -D / 2 - 0.6]);
      // ventanas: ventanal abajo, dos arriba; casi todas prendidas
      const win = () => (r() < 0.8 ? (r() < 0.75 ? winWarm : winCool) : glassDark);
      b.add(new THREE.PlaneGeometry(W * 0.36, 2.1), win(), M, [-ux * 0.6, 1.45, 0.02]);
      b.add(new THREE.PlaneGeometry(uw * 0.34, 1.4), win(), M, [ux - uw * 0.22, 4.9, -0.58]);
      b.add(new THREE.PlaneGeometry(uw * 0.34, 1.4), win(), M, [ux + uw * 0.22, 4.9, -0.58]);
      // puerta, garage, apliques
      const doorX = ux * 0.3 + (k % 2 ? -1 : 1) * 0.5;
      b.add(new THREE.PlaneGeometry(1.1, 2.3), wood, M, [doorX, 1.15, 0.02]);
      b.add(new THREE.BoxGeometry(0.12, 0.25, 0.1), sconce, M, [doorX - 0.85, 2.2, 0.06]);
      b.add(new THREE.BoxGeometry(0.12, 0.25, 0.1), sconce, M, [doorX + 0.85, 2.2, 0.06]);
      const gX = (k % 2 ? -1 : 1) * (W / 2 - 1.8);
      b.add(new THREE.PlaneGeometry(2.8, 2.4), garage, M, [gX, 1.2, 0.02]);
      // entrada del auto, cerco bajo, faroles de jardín y un árbol
      const front = 11;
      b.add(new THREE.BoxGeometry(3.2, 0.03, front), concrete, M, [gX, 0.015, front / 2]);
      const hx0 = -W / 2 - 1;
      b.add(new THREE.BoxGeometry(gX - 1.7 - hx0, 0.8, 0.6), hedge, M, [(hx0 + gX - 1.7) / 2, 0.4, front - 1.2]);
      b.add(new THREE.BoxGeometry(W / 2 + 1 - (gX + 1.7), 0.8, 0.6), hedge, M, [(W / 2 + 1 + gX + 1.7) / 2, 0.4, front - 1.2]);
      for (let i = 0; i < 3; i++) {
        const p = new THREE.Vector3(doorX - 0.9, 0, 1.6 + i * 2.6);
        b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8), sconce, M, [p.x, 0.25, p.z]);
        p.applyMatrix4(M);
        pool(p.x, p.z, 2.4, glowSoft);
      }
      const tp = new THREE.Vector3(-gX * 0.9, 0, 5).applyMatrix4(M);
      tree(tp.x, tp.z, range(r, 0.9, 1.3));
      // pileta iluminada en el jardín (algunas)
      if (k % 3 === 0) {
        const pp = new THREE.Vector3(-gX * 0.5, 0, 5.6);
        b.add(new THREE.BoxGeometry(5, 0.04, 2.6), poolMat, M, [pp.x, 0.025, pp.z]);
        b.add(new THREE.BoxGeometry(5.6, 0.06, 3.2), white, M, [pp.x, 0.012, pp.z]);
        pp.applyMatrix4(M);
        b.add(flat(9, 9, 9), glowPool, I, [pp.x, 0.05, pp.z]);
      }
      // luz que sale por la ventana al pasto
      const wp = new THREE.Vector3(-ux * 0.6, 0, 1.8).applyMatrix4(M);
      pool(wp.x, wp.z, 6);
    };
    const tree = (x: number, z: number, s: number) => {
      b.add(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 3 * s, 7), trunk, I, [x, 1.5 * s, z]);
      b.add(new THREE.IcosahedronGeometry(1.7 * s, 1), leaves, I, [x, 3.6 * s, z]);
      b.add(new THREE.IcosahedronGeometry(1.2 * s, 1), leaves, I, [x + 0.7 * s, 4.4 * s, z - 0.3 * s]);
      // reflector al pie del árbol, apuntando para arriba
      b.add(new THREE.BoxGeometry(0.16, 0.1, 0.16), sconce, I, [x + 0.5, 0.05, z + 0.5]);
      pool(x, z, 3.5, glowSoft);
    };
    let k = 0;
    // sobre la avenida, a los dos lados
    for (const z of [82, 56]) house(AX - ROAD_HW - 11, z, Math.PI / 2, k++);
    for (const z of [84, 62]) house(AX + ROAD_HW + 11, z, -Math.PI / 2, k++);
    // enfrente de casa
    for (const x of [-28, -2, 24, 48]) house(x, STREET_Z + 14.5, Math.PI, k++);
    // del lado de casa (los vecinos)
    house(-34, STREET_Z - 14.5, 0, k++);
    house(32, STREET_Z - 14.5, 0, k++);
    // árboles sueltos en la avenida
    for (let z = GATE_Z - 20; z > STREET_Z + 12; z -= 14) {
      tree(AX - ROAD_HW - 3.5, z + 4, range(r, 0.8, 1.2));
      tree(AX + ROAD_HW + 3.5, z - 3, range(r, 0.8, 1.2));
    }

    // ---------- afuera: el conurbano sigue ----------
    // un poste de madera con un farol de sodio que apenas anda
    const sodium = std({ color: 0x332211, emissive: 0xffa04a, emissiveIntensity: 3.5 });
    b.add(new THREE.CylinderGeometry(0.1, 0.13, 7, 7), trunk, I, [AX + ROAD_HW + 1.6, 3.5, GATE_Z + 48]);
    b.add(new THREE.BoxGeometry(1.6, 0.06, 0.06), poleMat, I, [AX + ROAD_HW + 0.9, 6.6, GATE_Z + 48]);
    b.add(new THREE.BoxGeometry(0.5, 0.12, 0.28), sodium, I, [AX + ROAD_HW + 0.2, 6.55, GATE_Z + 48]);
    this.lamps.push({ pos: HOME.clone().add(new THREE.Vector3(AX + ROAD_HW + 0.2, 6.4, GATE_Z + 48)), on: true, flicker: true, mat: sodium });
    // bolsas y una cubierta tirada contra el paredón
    for (let i = 0; i < 5; i++) b.add(new THREE.SphereGeometry(0.3, 7, 5), std({ color: 0x0b0d0b, roughness: 0.35 }), I, [AX + ROAD_HW + 3 + range(r, 0, 9), 0.2, GATE_Z + 1 + range(r, 0, 1.2)]);

    b.build(G);
  }

  show() {
    this.group.visible = true;
  }

  /** la barrera baja sola (cuando ya pasaste) */
  lowerBarrier() {
    this.barrierTarget = 0;
  }

  /**
   * `viewer` = dónde está la cámara (mundo). Adentro del country hay menos niebla,
   * más luz y silencio.
   */
  update(dt: number, viewer: THREE.Vector3, carS: number) {
    this.t += dt;
    const z = viewer.z - HOME.z;
    const x = viewer.x - HOME.x;
    const inZone = x > -170 && x < 80 && z < 260;
    const k = inZone ? THREE.MathUtils.smoothstep(GATE_Z + 14 - z, 0, 16) : 0;
    this.inside = k;
    // barrera
    if (Math.abs(this.barrierAngle - this.barrierTarget) > 0.001) {
      const sp = 0.62;
      this.barrierAngle += Math.sign(this.barrierTarget - this.barrierAngle) * Math.min(Math.abs(this.barrierTarget - this.barrierAngle), sp * dt);
      this.barrier.rotation.z = this.barrierAngle;
    }
    // la silla gira un poco cuando te acercás… y se queda quieta
    if (carS > this.gateS - 30 && carS < this.gateS + 10) this.chairSpin = Math.min(1, this.chairSpin + dt * 0.5);
    else this.chairSpin = Math.max(0, this.chairSpin - dt * 0.2);
    if (this.chairSpin > 0) this.chair.rotation.y += dt * 0.35 * this.chairSpin;
  }
}
