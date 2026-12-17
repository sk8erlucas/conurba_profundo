import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoadPath } from './path';
import { StreetFire, Nandu, nanduYard } from './props';
import { mulberry32, range, pick, chance, type RNG } from './rng';
import {
  brickTex,
  blockTex,
  plasterTex,
  chapaTex,
  metalDoorTex,
  photoMat,
  roadMarksTex,
  dirtTracksTex,
  sidewalkTex,
  graffitiTex,
  tiledBox,
} from './textures';

/** Junta geometrías por material para tener pocas draw calls. */
export class Batcher {
  private groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  add(geom: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Matrix4, pos: number[], rot: number[] = [0, 0, 0], scale = 1) {
    this.e.set(rot[0], rot[1], rot[2]);
    this.q.setFromEuler(this.e);
    this.m.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), this.q, new THREE.Vector3(scale, scale, scale));
    const g = (geom.index ? geom.toNonIndexed() : geom.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(parent, this.m));
    let arr = this.groups.get(mat);
    if (!arr) this.groups.set(mat, (arr = []));
    arr.push(g);
  }

  build(scene: THREE.Object3D, shadows = true) {
    for (const [mat, geoms] of this.groups) {
      const merged = mergeGeometries(geoms, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    }
    this.groups.clear();
  }
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o });
/** capa transparente que va encima de una textura de foto (marcas, huellas) */
const overlay = (map: THREE.Texture) =>
  new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, roughness: 0.9 });

export interface Lamp {
  pos: THREE.Vector3;
  on: boolean;
  flicker: boolean;
  mat: THREE.MeshStandardMaterial;
  /** multiplica la luz real (1 = farol de calle) */
  power?: number;
  /** color de la luz real (por defecto, sodio) */
  color?: number;
  /** si es un fuego: la luz tiembla con la llama */
  fire?: StreetFire;
}

/** fuegos en la calle: [metros sobre el camino, lado (1 = derecha), distancia al centro, tamaño] */
const FIRES: [number, number, number, number][] = [
  // en la recta del tipo haciendo dedo (se ve en cada vuelta del bucle)
  [150, -1, 5.6, 1],
  // a lo lejos, en un baldío
  [262, 1, 11, 1.3],
  // detrás del auto varado (escena 3): la figura aparece contra el fuego
  [-34, 1, 4.9, 1.1],
];
/** el patio del ñandú: [metros sobre el camino, lado] */
const NANDU_AT: [number, number] = [236, 1];

export type LightState = 'red' | 'yellow' | 'green';

export class TrafficLight {
  state: LightState = 'red';
  private lens: Record<LightState, THREE.MeshStandardMaterial>;
  private glows: THREE.PointLight[] = [];
  private colors: Record<LightState, number> = { red: 0xff2a1a, yellow: 0xffa020, green: 0x30ff80 };

  constructor(scene: THREE.Scene, heads: { pos: THREE.Vector3; yaw: number }[]) {
    this.lens = {
      red: std({ color: 0x220000, emissive: this.colors.red, emissiveIntensity: 0 }),
      yellow: std({ color: 0x221100, emissive: this.colors.yellow, emissiveIntensity: 0 }),
      green: std({ color: 0x002210, emissive: this.colors.green, emissiveIntensity: 0 }),
    };
    const housing = std({ color: 0x1a1a1a, roughness: 0.6 });
    const pole = std({ color: 0x2c2f2c, roughness: 0.7, metalness: 0.4 });
    for (const h of heads) {
      const g = new THREE.Group();
      g.position.copy(h.pos);
      g.rotation.y = h.yaw;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, h.pos.y + 0.4, 8), pole);
      p.position.set(0, -(h.pos.y + 0.4) / 2 + 0.4, -0.15);
      g.add(p);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 0.22), housing);
      g.add(box);
      (['red', 'yellow', 'green'] as LightState[]).forEach((c, i) => {
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), this.lens[c]);
        lens.position.set(0, 0.3 - i * 0.3, 0.112);
        g.add(lens);
        const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 16, 1, true, -Math.PI / 2, Math.PI), housing);
        visor.rotation.x = Math.PI / 2;
        visor.rotation.y = Math.PI;
        visor.position.set(0, 0.3 - i * 0.3 + 0.01, 0.18);
        g.add(visor);
      });
      g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      scene.add(g);
    }
    // una sola luz de color para los dos cabezales (está entre los dos)
    const glow = new THREE.PointLight(this.colors.red, 6, 16, 1.8);
    glow.position.copy(heads[0].pos).lerp(heads[heads.length - 1].pos, 0.5).add(new THREE.Vector3(0, -0.4, 0));
    scene.add(glow);
    this.glows.push(glow);
    this.set('red');
  }

  set(state: LightState) {
    this.state = state;
    for (const k of Object.keys(this.lens) as LightState[]) this.lens[k].emissiveIntensity = k === state ? 6 : 0.04;
    for (const g of this.glows) g.color.setHex(this.colors[state]);
  }

  setBrightness(f: number) {
    this.lens[this.state].emissiveIntensity = 6 * f;
    for (const g of this.glows) g.intensity = 4 * f;
  }
}

export class World {
  lamps: Lamp[] = [];
  trafficLight: TrafficLight;
  /** el poste de la esquina del semáforo (el del evento raro) */
  cornerLamp!: Lamp;
  /** silueta que aparece abajo del semáforo */
  figure: THREE.Group;
  hums: THREE.Vector3[] = [];
  /** fuegos en la calle (y dónde suenan) */
  fires: StreetFire[] = [];
  nandu: Nandu | null = null;
  /** las pocas luces reales, que se reparten entre los faroles más cercanos */
  pool: THREE.PointLight[] = [];
  private poolTimer = 0;
  private tvMats: THREE.MeshStandardMaterial[] = [];
  private tvNext = [0, 0];
  private antennaMat: THREE.MeshBasicMaterial;
  private sky: THREE.Mesh;
  /** materiales que cambian con la lluvia: [material, rugosidad seca, color seco] */
  private wetMats: [THREE.MeshStandardMaterial, number, THREE.Color][] = [];
  private wetNow = -1;

  constructor(
    private scene: THREE.Scene,
    private path: RoadPath,
  ) {
    const r = mulberry32(1987);
    const b = new Batcher();

    const mats = {
      brick: std({ map: brickTex() }),
      block: std({ map: blockTex() }),
      plaster: ['#b58f8a', '#7f9fae', '#c2b07a', '#9fae8c', '#c7c1b3', '#a07e9a'].map((c) => std({ map: plasterTex(c) })),
      chapa: std({ map: chapaTex(0.6), metalness: 0.35, roughness: 0.6 }),
      chapaRust: std({ map: chapaTex(1.4), metalness: 0.2, roughness: 0.75 }),
      doors: ['#2f4a35', '#4a2f22', '#1d2633', '#55524a'].map((c) => std({ map: metalDoorTex(c), metalness: 0.3, roughness: 0.6 })),
      iron: std({ color: 0x141414, metalness: 0.6, roughness: 0.5 }),
      concrete: std({ map: blockTex(), color: 0x9a9a9a }),
      glassDark: std({ color: 0x07080a, roughness: 0.15, metalness: 0.6 }),
      glassWarm: std({ color: 0x1a1008, emissive: 0xff9a40, emissiveIntensity: 0.35 }),
      tank: std({ color: 0x111111, roughness: 0.5 }),
      tire: std({ color: 0x0c0c0c, roughness: 0.95 }),
      bag: std({ color: 0x0b0d0b, roughness: 0.35 }),
      rust: std({ map: chapaTex(2), color: 0x9a7060, roughness: 0.85, metalness: 0.2 }),
      pole: std({ color: 0x77736a, map: blockTex() }),
      lampOff: std({ color: 0x2a2a2a, roughness: 0.4 }),
      sidewalk: std({ map: sidewalkTex() }),
      curb: std({ color: 0x8a867c, map: blockTex() }),
    };
    this.tvMats = [0, 1].map(() => std({ color: 0x05070a, emissive: 0x6c8cff, emissiveIntensity: 0.4 }));
    const graffiti = Array.from({ length: 10 }, (_, i) =>
      std({ map: graffitiTex(i), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );

    // ---------- suelo y calles ----------
    // texturas de foto (Poly Haven, CC0) con una capa encima para las marcas
    // pastizal: un mosaico cada ~3 m
    const groundMat = photoMat('grass', 300, 300, { color: 0x707066 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(50, -0.02, -270);
    ground.receiveShadow = true;
    scene.add(ground);

    // asfalto: 7,2 m de ancho, un mosaico de ~3 m (v da una vuelta cada 8 m)
    const asphalt = photoMat('asphalt', 2.4, 8 / 3, { color: 0x68686a });
    const marks = overlay(roadMarksTex());
    // tierra: 7 m de ancho, un mosaico de ~2,5 m (v da una vuelta cada 6 m)
    const dirt = photoMat('mud', 2.8, 2.4, { color: 0x655d52, normalScale: new THREE.Vector2(0.65, 0.65) });
    const tracks = overlay(dirtTracksTex());
    this.addRibbon(0, path.asphaltEnd + 6, 7.2, 0, [asphalt, marks], 8, r);
    for (const m of [asphalt, dirt, groundMat, mats.sidewalk]) this.wetMats.push([m, m.roughness, m.color.clone()]);
    this.addRibbon(path.asphaltEnd, path.length, 7, 1.6, [dirt, tracks], 6, r);

    // calle transversal del semáforo
    const cross = new THREE.Mesh(
      new THREE.PlaneGeometry(path.crossWidth, 140),
      photoMat('asphalt', path.crossWidth / 3, 140 / 3, { color: 0x68686a }),
    );
    this.wetMats.push([cross.material, 1, cross.material.color.clone()]);
    cross.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    cross.position.set(0, 0.006, path.intersectionZ);
    cross.receiveShadow = true;
    scene.add(cross);
    const crossMarksTex = roadMarksTex().clone();
    crossMarksTex.repeat.set(1, 140 / 8);
    crossMarksTex.needsUpdate = true;
    const crossMarks = new THREE.Mesh(cross.geometry, overlay(crossMarksTex));
    crossMarks.rotation.copy(cross.rotation);
    crossMarks.position.copy(cross.position).setY(0.008);
    crossMarks.receiveShadow = true;
    scene.add(crossMarks);

    // línea de frenado
    const stop = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.35), std({ color: 0x8c887a, transparent: true, opacity: 0.45 }));
    stop.rotation.x = -Math.PI / 2;
    stop.position.set(1.8, 0.016, path.intersectionZ + path.crossWidth / 2 + 0.6);
    scene.add(stop);

    // veredas y cordón del tramo asfaltado (recto sobre x=0)
    const I = new THREE.Matrix4();
    const zA = 8;
    const zB = -(path.asphaltEnd - 8);
    const zCross0 = path.intersectionZ + path.crossWidth / 2 + 0.2;
    const zCross1 = path.intersectionZ - path.crossWidth / 2 - 0.2;
    for (const [z0, z1] of [
      [zA, zCross0],
      [zCross1, zB],
    ]) {
      const len = Math.abs(z1 - z0);
      const zc = (z0 + z1) / 2;
      for (const side of [-1, 1]) {
        b.add(tiledBox(0.18, 0.18, len), mats.curb, I, [side * 3.7, 0.09, zc]);
        b.add(tiledBox(2.2, 0.12, len, 2), mats.sidewalk, I, [side * 4.9, 0.06, zc]);
      }
    }
    for (const side of [-1, 1])
      for (const [x0, x1] of [
        [-70, -3.6],
        [3.6, 70],
      ]) {
        const len = x1 - x0;
        b.add(tiledBox(len, 0.18, 0.18), mats.curb, I, [(x0 + x1) / 2, 0.09, path.intersectionZ + side * 3.7]);
      }

    // ---------- casas ----------
    const serviceAnchors: THREE.Vector3[] = [];
    for (const side of [-1, 1]) {
      let s = 2;
      while (s < path.length + 10) {
        const w = range(r, 5, 8.5);
        const gap = range(r, 0.3, 2.5);
        const sMid = s + w / 2;
        const p = path.pointAt(sMid);
        const right = path.rightAt(sMid);
        const onAsphalt = sMid < path.asphaltEnd;
        const setback = onAsphalt ? range(r, 6.1, 6.6) : range(r, 6.5, 9.5);
        const origin = p.clone().addScaledVector(right, side * setback);
        const face = right.clone().multiplyScalar(-side);
        const yaw = Math.atan2(face.x, face.z);
        const M = new THREE.Matrix4().compose(origin, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1));
        const d = range(r, 6, 9);
        const nanduLot = !this.nandu && side === NANDU_AT[1] && Math.abs(sMid - NANDU_AT[0]) < w / 2 + gap;
        if (nanduLot) {
          // la casa del ñandú: más atrás, con patio, alambrado y cartel
          const M2 = new THREE.Matrix4().compose(
            p.clone().addScaledVector(right, side * 9.2),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
            new THREE.Vector3(1, 1, 1),
          );
          serviceAnchors.push(this.house(b, M2, w, d, gap, 0, r, mats, graffiti));
          nanduYard(scene, M2, w + gap, 3.6);
          const at = new THREE.Vector3(0.6, 0, 2.3).applyMatrix4(M2);
          this.nandu = new Nandu(scene, at, yaw);
          // lamparita pelada colgando de un palo del alambrado: ilumina el cartel y al ñandú
          const bulbMat = std({ color: 0x332211, emissive: 0xffc070, emissiveIntensity: 3.5 });
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bulbMat);
          b.add(new THREE.BoxGeometry(0.07, 2.3, 0.07), mats.pole, M2, [0.9, 1.15, 3.75]);
          b.add(new THREE.BoxGeometry(0.03, 0.03, 0.5), mats.iron, M2, [0.9, 2.25, 3.95]);
          bulb.position.copy(new THREE.Vector3(0.9, 2.1, 4.15).applyMatrix4(M2));
          scene.add(bulb);
          this.lamps.push({ pos: bulb.position.clone(), on: true, flicker: false, mat: bulbMat, power: 0.22, color: 0xffc080 });
        } else if (this.footprintClear(M, w + gap, d, 4.4)) {
          if (chance(r, 0.1)) this.emptyLot(b, M, w + gap, r, mats);
          else serviceAnchors.push(this.house(b, M, w, d, gap, onAsphalt ? 0 : range(r, 1, 2.5), r, mats, graffiti));
          // segunda fila: siluetas al fondo
          if (chance(r, 0.75)) {
            const back = new THREE.Matrix4().multiplyMatrices(M, new THREE.Matrix4().makeTranslation(range(r, -1, 1), 0, -d - range(r, 1.5, 4)));
            const bw = range(r, 5, 8);
            const bd = range(r, 5, 8);
            const bh = range(r, 2.6, 5.8);
            b.add(tiledBox(bw, bh, bd), pick(r, [mats.brick, mats.brick, mats.block, ...mats.plaster]), back, [0, bh / 2, -bd / 2]);
            b.add(tiledBox(bw + 0.5, 0.06, bd + 0.5), mats.chapaRust, back, [0, bh + 0.1, -bd / 2], [0.05, 0, 0]);
            if (chance(r, 0.25)) {
              const win = new THREE.PlaneGeometry(0.9, 0.8);
              b.add(win, chance(r, 0.5) ? mats.glassWarm : this.tvMats[1], back, [range(r, -bw / 3, bw / 3), bh - 1.2, 0.02]);
            }
          }
        }
        s += w + gap;
      }
    }

    // ---------- postes de luz y cables ----------
    const poles: THREE.Vector3[] = [];
    const addPole = (base: THREE.Vector3, toward: THREE.Vector3, working: boolean, flicker = false) => {
      const yaw = Math.atan2(toward.x, toward.z);
      const M = new THREE.Matrix4().compose(base, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1));
      b.add(new THREE.CylinderGeometry(0.08, 0.12, 7.2, 8), mats.pole, M, [0, 3.6, 0]);
      b.add(new THREE.BoxGeometry(0.06, 0.06, 1.7), mats.iron, M, [0, 6.6, 0.8], [-0.12, 0, 0]);
      const headPos = new THREE.Vector3(0, 6.75, 1.65).applyMatrix4(M);
      const mat = working ? std({ color: 0x332211, emissive: 0xffa04a, emissiveIntensity: 3.5 }) : mats.lampOff;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.55), mat);
      head.position.copy(headPos);
      head.rotation.y = yaw;
      scene.add(head);
      poles.push(new THREE.Vector3(0, 6.9, 0).applyMatrix4(M));
      if (working) {
        const lamp: Lamp = { pos: headPos.clone().setY(6.55), on: true, flicker, mat: mat as THREE.MeshStandardMaterial };
        this.lamps.push(lamp);
        this.hums.push(lamp.pos);
        return lamp;
      }
      return null;
    };

    // poste de la esquina del semáforo: este siempre anda (y es el que parpadea en el evento raro)
    this.cornerLamp = addPole(new THREE.Vector3(-4.9, 0, path.intersectionZ + 4.4), new THREE.Vector3(1, 0, 0), true)!;
    let side = 1;
    for (let s = 34; s < path.length - 10; s += range(r, 30, 46)) {
      const p = path.pointAt(s);
      const right = path.rightAt(s);
      const base = p.clone().addScaledVector(right, side * 4.7);
      if (path.distToRoad(base) > 4) {
        const working = chance(r, s < path.asphaltEnd ? 0.6 : 0.4);
        addPole(base, right.clone().multiplyScalar(-side), working, working && chance(r, 0.3));
      }
      side *= -1;
    }

    // cables entre postes (con panza)
    const wire: number[] = [];
    const sag = (a: THREE.Vector3, c: THREE.Vector3, amount: number) => {
      const N = 12;
      for (let i = 0; i < N; i++) {
        for (const k of [i, i + 1]) {
          const t = k / N;
          const x = a.x + (c.x - a.x) * t;
          const z = a.z + (c.z - a.z) * t;
          const y = a.y + (c.y - a.y) * t - Math.sin(Math.PI * t) * amount;
          wire.push(x, y, z);
        }
      }
    };
    for (let i = 0; i < poles.length - 1; i++) {
      const a = poles[i];
      const c = poles[i + 1];
      if (a.distanceTo(c) > 60) continue;
      sag(a, c, 0.7);
      sag(a.clone().setY(a.y - 0.35), c.clone().setY(c.y - 0.35), 0.9);
    }
    // Las acometidas terminan en aisladores de fachadas existentes.
    for (const p of poles) {
      const nearby = serviceAnchors
        .map((anchor) => ({ anchor, distance: p.distanceToSquared(anchor) }))
        .filter(({ distance }) => distance < 17 ** 2)
        .sort((a, b) => a.distance - b.distance);
      for (const { anchor } of nearby.slice(0, 2)) {
        serviceAnchors.splice(serviceAnchors.indexOf(anchor), 1);
        b.add(new THREE.BoxGeometry(0.10, 0.10, 0.10), mats.iron, I, anchor.toArray());
        sag(p.clone().add(new THREE.Vector3(0, -0.5, 0)), anchor, 0.4);
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x050505 })));

    // ---------- props sueltos ----------
    for (let s = 20; s < path.length; s += range(r, 18, 40)) {
      const p = path.pointAt(s);
      const right = path.rightAt(s);
      const sd = chance(r, 0.5) ? 1 : -1;
      const base = p.clone().addScaledVector(right, sd * range(r, 4.2, 5.5));
      if (path.distToRoad(base) < 4) continue;
      const M = new THREE.Matrix4().compose(base, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(1, 1, 1));
      const kind = r();
      if (kind < 0.35) {
        // bolsas de basura
        for (let i = 0; i < 3 + r() * 4; i++)
          b.add(new THREE.SphereGeometry(0.32, 8, 6), mats.bag, M, [range(r, -0.8, 0.8), 0.22, range(r, -0.6, 0.6)], [0, r() * 3, 0], range(r, 0.8, 1.3));
      } else if (kind < 0.6) {
        // pila de cubiertas
        const n = 1 + Math.floor(r() * 4);
        for (let i = 0; i < n; i++) b.add(new THREE.TorusGeometry(0.3, 0.12, 8, 14), mats.tire, M, [range(r, -0.05, 0.05), 0.12 + i * 0.24, 0], [Math.PI / 2, 0, 0]);
      } else if (kind < 0.75 && s > path.asphaltEnd) {
        // auto abandonado sobre ladrillos
        b.add(tiledBox(4, 0.7, 1.7), mats.rust, M, [0, 0.62, 0]);
        b.add(tiledBox(2.1, 0.55, 1.5), mats.rust, M, [-0.2, 1.24, 0]);
        b.add(new THREE.PlaneGeometry(1.4, 0.45), mats.glassDark, M, [-0.2, 1.24, 0.76]);
        for (const [x, z] of [
          [-1.4, -0.7],
          [1.4, -0.7],
          [-1.4, 0.7],
          [1.4, 0.7],
        ])
          b.add(tiledBox(0.3, 0.27, 0.2), mats.brick, M, [x, 0.135, z]);
      } else {
        // charco en la tierra (refleja las luces)
        const puddle = new THREE.Mesh(new THREE.CircleGeometry(range(r, 0.7, 1.6), 20), std({ color: 0x050505, roughness: 0.04, metalness: 0.2 }));
        puddle.rotation.x = -Math.PI / 2;
        puddle.scale.set(1, range(r, 0.5, 1), 1);
        puddle.position.copy(p).addScaledVector(right, sd * range(r, 0.5, 2.5)).setY(0.025);
        scene.add(puddle);
      }
    }

    b.build(scene);

    // ---------- fuegos en la calle ----------
    FIRES.forEach(([s0, sd, off, size], i) => {
      const s = s0 < 0 ? path.punctureS + s0 : s0;
      const pos = path.pointAt(s).addScaledVector(path.rightAt(s), sd * off).setY(0);
      const fire = new StreetFire(scene, pos, size, i + 1);
      this.fires.push(fire);
      this.lamps.push({ pos: fire.lightPos, on: true, flicker: false, mat: fire.coals, power: 0.75 * size, color: 0xff6a1a, fire });
    });

    // ---------- semáforo ----------
    const z0 = path.intersectionZ;
    const hw = path.crossWidth / 2;
    this.trafficLight = new TrafficLight(scene, [
      { pos: new THREE.Vector3(4.3, 3.2, z0 + hw + 0.9), yaw: 0.25 },
      { pos: new THREE.Vector3(4.3, 3.4, z0 - hw - 0.8), yaw: 0.1 },
    ]);

    // silueta (evento raro)
    this.figure = new THREE.Group();
    const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.45, 4, 10), black);
    body.position.y = 1.0;
    const headM = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), black);
    headM.position.y = 2.0;
    this.figure.add(body, headM);
    this.figure.position.set(5.2, 0, z0 - hw - 1.1);
    this.figure.visible = false;
    scene.add(this.figure);

    // antena lejana con luz roja que titila
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.6, 45, 6), std({ color: 0x080808 }));
    antenna.position.set(160, 22.5, -190);
    scene.add(antenna);
    this.antennaMat = new THREE.MeshBasicMaterial({ color: 0xff1010, fog: false });
    const blink = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), this.antennaMat);
    blink.position.set(160, 45.5, -190);
    scene.add(blink);

    // cielo: oscuro arriba, resplandor naranja de las luces de la ciudad abajo
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(380, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying vec3 vP;
          void main(){
            float h = vP.y;
            vec3 top = vec3(0.004,0.005,0.011);
            vec3 hor = vec3(0.075,0.035,0.016);
            vec3 c = mix(hor, top, smoothstep(-0.03, 0.4, h));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
    scene.add(this.sky);

    // pool de luces reales: solo los faroles más cercanos iluminan de verdad
    // (3 en el conurbano; en el country, lleno de faroles, se prenden 2 más: ver setPoolSize)
    for (let i = 0; i < 5; i++) {
      const l = new THREE.PointLight(0xff9440, 0, 30, 1.6);
      l.visible = i < 3;
      scene.add(l);
      this.pool.push(l);
    }
  }

  /** Cinta de calle que sigue el camino. u = ancho, v = largo. */
  private addRibbon(s0: number, s1: number, width: number, jitter: number, mats: THREE.Material[], vScale: number, r: RNG) {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const step = 1;
    let i = 0;
    for (let s = s0; s <= s1 + 0.001; s += step, i++) {
      const p = this.path.pointAt(s);
      const right = this.path.rightAt(s);
      const wl = width / 2 + (r() - 0.5) * jitter;
      const wr = width / 2 + (r() - 0.5) * jitter;
      const y = 0.012;
      pos.push(p.x - right.x * wl, y, p.z - right.z * wl, p.x + right.x * wr, y, p.z + right.z * wr);
      uv.push(0, s / vScale, 1, s / vScale);
      if (i > 0) {
        const a = (i - 1) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // la misma cinta para el material de foto y para la capa de marcas (encima)
    mats.forEach((mat, i) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      mesh.renderOrder = i;
      this.scene.add(mesh);
    });
  }

  private footprintClear(M: THREE.Matrix4, w: number, d: number, minDist: number) {
    const pts = [
      [-w / 2, 0],
      [w / 2, 0],
      [-w / 2, -d],
      [w / 2, -d],
      [0, -d / 2],
      [0, 0],
    ];
    for (const [x, z] of pts) {
      const v = new THREE.Vector3(x, 0, z).applyMatrix4(M);
      if (this.path.distToRoad(v) < minDist) return false;
    }
    return true;
  }

  private house(b: Batcher, M: THREE.Matrix4, w: number, d: number, gap: number, fenceDist: number, r: RNG, mats: any, graffiti: THREE.Material[]) {
    const h = range(r, 2.5, 3.1);
    const roll = r();
    const wall = roll < 0.45 ? mats.brick : roll < 0.65 ? mats.block : pick(r, mats.plaster);
    b.add(tiledBox(w, h, d), wall, M, [0, h / 2, -d / 2]);

    // puerta
    const doorX = range(r, -w / 2 + 0.9, w / 2 - 0.9);
    b.add(new THREE.BoxGeometry(0.95, 2.0, 0.06), pick(r, mats.doors), M, [doorX, 1.0, 0.02]);

    // ventanas con reja
    const nWin = w > 6.5 ? 2 : 1;
    for (let k = 0; k < nWin; k++) {
      let wx = range(r, -w / 2 + 0.9, w / 2 - 0.9);
      if (Math.abs(wx - doorX) < 1.3) wx = doorX + (doorX > 0 ? -1.6 : 1.6);
      if (Math.abs(wx) > w / 2 - 0.6) continue;
      const lit = r();
      const glass = lit < 0.1 ? mats.glassWarm : lit < 0.17 ? this.tvMats[k % 2] : mats.glassDark;
      b.add(new THREE.BoxGeometry(1.1, 1.0, 0.04), glass, M, [wx, 1.55, 0.01]);
      for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(0.02, 1.1, 0.02), mats.iron, M, [wx - 0.5 + i * 0.2, 1.55, 0.09]);
      for (const y of [1.08, 2.02]) b.add(new THREE.BoxGeometry(1.15, 0.03, 0.03), mats.iron, M, [wx, y, 0.09]);
    }

    // pintada
    if (chance(r, 0.3)) b.add(new THREE.PlaneGeometry(Math.min(w * 0.7, 4), Math.min(w * 0.35, 2)), pick(r, graffiti), M, [range(r, -w / 6, w / 6), h * 0.55, 0.03]);

    // techo
    const unfinished = chance(r, 0.22);
    if (unfinished) {
      // losa con columnas y hierros para "el piso de arriba que algún día se termina"
      b.add(tiledBox(w + 0.2, 0.15, d + 0.2), mats.concrete, M, [0, h + 0.07, -d / 2]);
      for (const [x, z] of [
        [-w / 2 + 0.15, -0.15],
        [w / 2 - 0.15, -0.15],
        [-w / 2 + 0.15, -d + 0.15],
        [w / 2 - 0.15, -d + 0.15],
      ]) {
        b.add(tiledBox(0.2, 0.6, 0.2), mats.concrete, M, [x, h + 0.45, z]);
        for (let i = 0; i < 4; i++)
          b.add(new THREE.BoxGeometry(0.012, range(r, 0.4, 0.9), 0.012), mats.iron, M, [x + range(r, -0.06, 0.06), h + 1.0, z + range(r, -0.06, 0.06)], [range(r, -0.15, 0.15), 0, range(r, -0.15, 0.15)]);
      }
      // media pared de ladrillo arriba
      if (chance(r, 0.6)) b.add(tiledBox(w * range(r, 0.3, 0.8), range(r, 0.4, 1.4), 0.18), mats.brick, M, [range(r, -w / 4, w / 4), h + 0.6, -0.2]);
    } else {
      b.add(tiledBox(w + 0.6, 0.05, d + 0.7), chance(r, 0.5) ? mats.chapa : mats.chapaRust, M, [0, h + 0.12, -d / 2 + 0.2], [-0.06, 0, 0]);
      // ladrillos y cubiertas arriba de la chapa para que no se vuele
      for (let i = 0; i < 2 + r() * 5; i++) {
        const isTire = chance(r, 0.3);
        const x = range(r, -w / 2 + 0.3, w / 2 - 0.3);
        const z = range(r, -d + 0.3, 0);
        if (isTire) b.add(new THREE.TorusGeometry(0.28, 0.11, 6, 12), mats.tire, M, [x, h + 0.2 - z * 0.06, z], [Math.PI / 2, 0, 0]);
        else b.add(tiledBox(0.3, 0.18, 0.15), mats.brick, M, [x, h + 0.22 - z * 0.06, z], [0, r() * 3, 0]);
      }
    }
    // tanque de agua negro
    if (chance(r, 0.4)) {
      const tx = range(r, -w / 2 + 0.7, w / 2 - 0.7);
      const tz = range(r, -d + 1, -1);
      b.add(new THREE.CylinderGeometry(0.55, 0.5, 1.0, 14), mats.tank, M, [tx, h + (unfinished ? 0.65 : 0.7), tz]);
    }

    // frente: tapial con reja o chapa
    if (fenceDist > 0) {
      const lotW = w + gap;
      const fx = gap / 2;
      const kind = r();
      if (kind < 0.4) {
        b.add(tiledBox(lotW, 1.9, 0.04), mats.chapaRust, M, [fx, 0.95, fenceDist]);
      } else if (kind < 0.8) {
        b.add(tiledBox(lotW, 0.8, 0.18), chance(r, 0.6) ? mats.brick : pick(r, mats.plaster), M, [fx, 0.4, fenceDist]);
        for (let x = -lotW / 2; x < lotW / 2; x += 0.15) b.add(new THREE.BoxGeometry(0.02, 0.9, 0.02), mats.iron, M, [fx + x, 1.25, fenceDist]);
        b.add(new THREE.BoxGeometry(lotW, 0.03, 0.03), mats.iron, M, [fx, 1.7, fenceDist]);
      }
    }
    return new THREE.Vector3(-w / 2 + 0.32, h - 0.18, 0.045).applyMatrix4(M);
  }

  private emptyLot(b: Batcher, M: THREE.Matrix4, w: number, r: RNG, mats: any) {
    // baldío con alambrado caído y basura
    for (let x = -w / 2; x <= w / 2; x += 2.5) b.add(new THREE.BoxGeometry(0.08, 1.5, 0.08), mats.pole, M, [x, 0.7, 0.5], [range(r, -0.2, 0.2), 0, range(r, -0.2, 0.2)]);
    for (let i = 0; i < 6; i++) b.add(new THREE.SphereGeometry(0.3, 7, 5), mats.bag, M, [range(r, -w / 2, w / 2), 0.2, range(r, -6, 0)], [0, 0, 0], range(r, 0.7, 1.4));
  }

  /**
   * cuántas luces reales hay (3 o 5). Cambiarlo recompila los shaders: hacerlo con la pantalla en negro.
   */
  setPoolSize(n: number) {
    this.pool.forEach((l, i) => (l.visible = i < n));
  }

  /** luces de otro lugar (la casa del final) que también usan el pool de luces reales */
  addLamps(lamps: Lamp[]) {
    this.lamps.push(...lamps);
  }

  /** piso mojado (0..1): más oscuro y brilloso, los faroles se reflejan */
  setWet(w: number) {
    if (Math.abs(w - this.wetNow) < 0.01) return;
    this.wetNow = w;
    for (const [m, rough, color] of this.wetMats) {
      m.roughness = THREE.MathUtils.lerp(rough, 0.28, w);
      m.color.copy(color).multiplyScalar(1 - 0.45 * w);
    }
  }

  update(_dt: number, t: number, carPos: THREE.Vector3) {
    // tele prendida que parpadea
    for (let i = 0; i < this.tvMats.length; i++) {
      if (t > this.tvNext[i]) {
        this.tvNext[i] = t + 0.08 + Math.random() * 0.35;
        this.tvMats[i].emissiveIntensity = 0.15 + Math.random() * 0.55;
        this.tvMats[i].emissive.setHSL(0.6 + Math.random() * 0.08, 0.6, 0.55);
      }
    }
    this.antennaMat.color.setRGB(Math.sin(t * 2.2) > 0.6 ? 1 : 0.08, 0, 0);
    this.sky.position.copy(carPos);

    // faroles: brillo + parpadeo
    for (const f of this.fires) f.update(_dt, t, carPos);
    this.nandu?.update(_dt, t, carPos);
    for (const l of this.lamps) {
      let f = l.on ? 1 : 0;
      if (l.fire) {
        l.fire.setOn(l.on);
        f = l.fire.flick(t);
      } else if (l.on && l.flicker) f = Math.sin(t * 13.7 + l.pos.x) + Math.sin(t * 7.1 + l.pos.z) > 1.6 ? 0.05 : 1;
      l.mat.emissiveIntensity = 3.5 * f;
      (l as any)._f = f;
    }
    // asignar las 4 luces reales a los faroles más cercanos
    this.poolTimer -= _dt;
    if (this.poolTimer <= 0) {
      this.poolTimer = 0.25;
      const sorted = [...this.lamps].sort((a, b) => a.pos.distanceToSquared(carPos) - b.pos.distanceToSquared(carPos));
      this.pool.forEach((pl, i) => {
        const lamp = sorted[i];
        pl.userData.lamp = lamp;
        if (lamp) {
          pl.position.copy(lamp.pos);
          pl.color.setHex(lamp.color ?? 0xff9440);
        }
      });
    }
    for (const pl of this.pool) {
      const lamp = pl.userData.lamp as Lamp | undefined;
      pl.intensity = lamp ? 55 * ((lamp as any)._f ?? 1) * (lamp.power ?? 1) : 0;
    }
  }
}
