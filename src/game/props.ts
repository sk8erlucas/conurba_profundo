import * as THREE from 'three';
import { mulberry32, range } from './rng';

/**
 * Cosas del barrio que tienen vida propia:
 * - fuegos en la calle (cubiertas y basura quemándose), con llamas, brasas y humo
 * - el ñandú de un vecino, en su patio, con el cartel "CUIDADO CON EL ÑANDÚ"
 */

// ------------------------------------------------------------------ fuego

const flameVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** llama: ruido que sube, más angosta arriba; amarillo en el centro, rojo en los bordes */
const flameFrag = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uPower;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
  void main() {
    vec2 uv = vUv;
    float t = uTime * 1.6 + uSeed * 10.0;
    float n = fbm(vec2(uv.x * 3.0 + uSeed, uv.y * 2.6 - t));
    float x = (uv.x - 0.5) * 2.0;
    x += (n - 0.5) * 0.9 * uv.y;
    float width = mix(0.85, 0.05, pow(uv.y, 0.8));
    float body = 1.0 - smoothstep(width * 0.55, width, abs(x));
    float top = 1.0 - smoothstep(0.35, 1.0, uv.y + (n - 0.5) * 0.55);
    float a = body * top * smoothstep(0.0, 0.08, uv.y);
    vec3 hot = vec3(1.0, 0.85, 0.45);
    vec3 mid = vec3(1.0, 0.42, 0.08);
    vec3 cool = vec3(0.55, 0.08, 0.02);
    float core = (1.0 - smoothstep(0.0, width * 0.6, abs(x))) * (1.0 - uv.y);
    vec3 col = mix(cool, mid, smoothstep(0.1, 0.6, a));
    col = mix(col, hot, core * 0.9);
    gl_FragColor = vec4(col * 2.4 * uPower, a * uPower);
  }
`;

/** textura de humo: una mancha suave y despareja */
function smokeTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = mulberry32(7);
  for (let i = 0; i < 14; i++) {
    const x = 64 + range(r, -22, 22);
    const y = 64 + range(r, -22, 22);
    const rad = range(r, 18, 40);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.28)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let smokeMap: THREE.Texture | null = null;

/** fogata en la calle: cubiertas viejas y basura quemándose */
export class StreetFire {
  group = new THREE.Group();
  /** de dónde sale la luz (para el pool de luces del mundo) */
  lightPos: THREE.Vector3;
  /** las brasas: brillan con la llama (es el material del "farol") */
  coals: THREE.MeshStandardMaterial;
  private flames: THREE.Mesh[] = [];
  private flameMats: THREE.ShaderMaterial[] = [];
  private smoke: { m: THREE.Mesh; t: number; life: number; drift: THREE.Vector3 }[] = [];
  private embers: THREE.Points;
  private emberVel: number[] = [];
  private power = 1;

  constructor(scene: THREE.Scene, pos: THREE.Vector3, size = 1, seed = 1) {
    const r = mulberry32(seed * 97);
    this.group.position.copy(pos);
    // cubiertas apiladas y algo de madera
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x080706, roughness: 0.95 });
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.32 * size, 0.13 * size, 8, 16), tireMat);
      t.rotation.set(Math.PI / 2 + range(r, -0.3, 0.3), 0, range(r, -0.3, 0.3));
      t.position.set(range(r, -0.2, 0.2) * size, (0.12 + i * 0.2) * size, range(r, -0.2, 0.2) * size);
      this.group.add(t);
    }
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x140c07, roughness: 0.9 });
    for (let i = 0; i < 6; i++) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, range(r, 0.7, 1.2) * size), woodMat);
      w.rotation.set(range(r, -0.5, 0.5), r() * Math.PI, range(r, -0.3, 0.3));
      w.position.set(range(r, -0.3, 0.3) * size, 0.1, range(r, -0.3, 0.3) * size);
      this.group.add(w);
    }
    // brasas: un disco que brilla abajo de todo
    this.coals = new THREE.MeshStandardMaterial({ color: 0x1a0802, emissive: 0xff4a10, emissiveIntensity: 2 });
    const bed = new THREE.Mesh(new THREE.CircleGeometry(0.55 * size, 16), this.coals);
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = 0.03;
    this.group.add(bed);
    // la mancha negra quemada en el piso
    const burn = new THREE.Mesh(
      new THREE.CircleGeometry(1.4 * size, 20),
      new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 1, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    burn.rotation.x = -Math.PI / 2;
    burn.position.y = 0.02;
    this.group.add(burn);

    // llamas: planos que miran a la cámara
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: flameVert,
        fragmentShader: flameFrag,
        uniforms: { uTime: { value: 0 }, uSeed: { value: seed * 3.1 + i * 1.7 }, uPower: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
      const h = (i === 0 ? 1.9 : 1.3) * size;
      const geo = new THREE.PlaneGeometry((i === 0 ? 1.3 : 0.9) * size, h);
      geo.translate(0, h / 2, 0);
      const f = new THREE.Mesh(geo, mat);
      f.position.set((i - 1) * 0.25 * size, 0.15 * size, (i % 2 ? 0.15 : -0.1) * size);
      f.renderOrder = 3;
      this.flames.push(f);
      this.flameMats.push(mat);
      this.group.add(f);
    }

    // humo negro de goma quemada
    smokeMap ??= smokeTex();
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: smokeMap, color: 0x0d0b0a, transparent: true, depthWrite: false, opacity: 0 }),
      );
      m.renderOrder = 2;
      this.group.add(m);
      this.smoke.push({ m, t: i / 9, life: 1, drift: new THREE.Vector3(range(r, -0.3, 0.3), 1, range(r, -0.3, 0.3)) });
    }

    // chispas que suben
    const N = 40;
    const pts = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pts.set([range(r, -0.3, 0.3), range(r, 0, 2.5), range(r, -0.3, 0.3)], i * 3);
      this.emberVel.push(range(r, 0.6, 1.6));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.embers = new THREE.Points(
      g,
      new THREE.PointsMaterial({ color: 0xffa040, size: 0.05, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.group.add(this.embers);

    this.lightPos = pos.clone().setY(1.1 * size);
    scene.add(this.group);
  }

  /** intensidad del parpadeo para la luz (0.6..1.1) */
  flick(t: number) {
    return this.power * (0.78 + Math.sin(t * 11.3) * 0.08 + Math.sin(t * 23.7 + 1.3) * 0.06 + Math.sin(t * 4.1) * 0.08);
  }

  /** se apaga (o vuelve) de golpe, para los apagones */
  setOn(on: boolean) {
    this.power = on ? 1 : 0.06;
  }

  update(dt: number, t: number, cam: THREE.Vector3) {
    const visible = cam.distanceToSquared(this.group.position) < 140 * 140;
    this.group.visible = visible;
    if (!visible) return;
    const yaw = Math.atan2(cam.x - this.group.position.x, cam.z - this.group.position.z);
    this.flames.forEach((f, i) => (f.rotation.y = yaw + (i - 1) * 0.5));
    for (const m of this.flameMats) {
      m.uniforms.uTime.value = t;
      m.uniforms.uPower.value = this.power;
    }
    for (const s of this.smoke) {
      s.t += dt * 0.12;
      if (s.t > 1) s.t -= 1;
      const k = s.t;
      s.m.position.set(s.drift.x * k * 2, 1.2 + k * 5, s.drift.z * k * 2);
      s.m.scale.setScalar(0.8 + k * 3.2);
      s.m.rotation.set(0, yaw, k * 2 + s.drift.x);
      (s.m.material as THREE.MeshBasicMaterial).opacity = Math.sin(Math.PI * k) * 0.55;
    }
    const p = this.embers.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * this.emberVel[i];
      if (y > 3.2) y = 0.3;
      p.setXYZ(i, p.getX(i) + Math.sin(t * 3 + i) * dt * 0.15, y, p.getZ(i));
    }
    p.needsUpdate = true;
    (this.embers.material as THREE.PointsMaterial).opacity = 0.9 * this.power;
  }
}

// ------------------------------------------------------------------ ñandú

/** el cartel pintado a mano, sobre una chapa */
function nanduSignTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  const r = mulberry32(11);
  g.fillStyle = '#b9b4a6';
  g.fillRect(0, 0, 512, 256);
  // óxido y mugre
  for (let i = 0; i < 60; i++) {
    const x = r() * 512;
    const y = r() * 256;
    const rad = range(r, 6, 40);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(${110 + r() * 40},${60 + r() * 20},30,0.5)`);
    gr.addColorStop(1, 'rgba(110,60,30,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.fillStyle = 'rgba(40,30,20,0.35)';
  for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 512, 3);
  // letras pintadas con pincel, chorreadas
  g.textAlign = 'center';
  g.fillStyle = '#7a0d08';
  g.font = '900 64px Impact, "Arial Black", sans-serif';
  g.save();
  g.translate(256, 96);
  g.rotate(-0.03);
  g.fillText('CUIDADO', 0, 0);
  g.restore();
  g.fillStyle = '#121010';
  g.font = '900 50px Impact, "Arial Black", sans-serif';
  g.save();
  g.translate(256, 168);
  g.rotate(0.02);
  g.fillText('CON EL ÑANDÚ', 0, 0);
  g.restore();
  g.font = '700 26px "Segoe UI", sans-serif';
  g.fillStyle = '#3a2a20';
  g.fillText('PICA', 420, 222);
  // chorreaduras de pintura
  g.fillStyle = 'rgba(122,13,8,0.8)';
  for (let i = 0; i < 9; i++) g.fillRect(range(r, 120, 390), range(r, 98, 110), 3, range(r, 10, 40));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * El ñandú del vecino: cuerpo de plumas grises, cuello largo, patas finas.
 * Mira el auto cuando pasa (gira el cuello siguiéndote) y cada tanto picotea el piso.
 */
export class Nandu {
  group = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private legs: THREE.Group[] = [];
  private pecking = 0;
  private nextPeck = 3;
  private walkT = 0;
  private home: THREE.Vector3;
  private homeYaw: number;
  /** ¿ya bramó? (cuando pasás cerca, una vez) */
  boomed = false;

  constructor(parent: THREE.Object3D, pos: THREE.Vector3, yaw: number) {
    const feather = new THREE.MeshStandardMaterial({ color: 0x5f5a52, roughness: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b2824, roughness: 0.95 });
    const skin = new THREE.MeshStandardMaterial({ color: 0x8a7f6c, roughness: 0.8 });
    // cuerpo: un huevo de plumas, con la "pollera" de plumas cayendo
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), feather);
    body.scale.set(0.8, 0.75, 1.15);
    body.position.y = 0.98;
    body.castShadow = true;
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.5, 14, 1, true), feather);
    skirt.position.y = 0.78;
    skirt.scale.set(0.85, 1, 1.15);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 10), dark);
    tail.rotation.x = -2.2;
    tail.position.set(0, 1.0, 0.45);
    this.group.add(body, skirt, tail);
    // patas
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.13, 0.82, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.42, 6), skin);
      thigh.position.y = -0.2;
      thigh.rotation.x = 0.15;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.46, 6), skin);
      shin.position.set(0, -0.6, 0.02);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.18), skin);
      foot.position.set(0, -0.8, -0.06);
      leg.add(thigh, shin, foot);
      this.legs.push(leg);
      this.group.add(leg);
    }
    // cuello: sale de adelante del cuerpo, largo y fino
    this.neck.position.set(0, 1.15, -0.32);
    const n1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.5, 8), feather);
    n1.position.y = 0.22;
    n1.rotation.x = -0.25;
    this.neck.add(n1);
    this.head.position.set(0, 0.5, -0.1);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), dark);
    skull.scale.set(0.9, 0.85, 1.2);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6), skin);
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, -0.015, -0.11);
    // ojos: dos puntitos que reflejan la luz
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffd9a0, emissiveIntensity: 0.6 });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), eyeMat);
      eye.position.set(side * 0.055, 0.015, -0.04);
      this.head.add(eye);
    }
    this.head.add(skull, beak);
    this.neck.add(this.head);
    this.group.add(this.neck);
    this.group.position.copy(pos);
    this.group.rotation.y = yaw;
    this.home = pos.clone();
    this.homeYaw = yaw;
    parent.add(this.group);
  }

  private tmp = new THREE.Vector3();
  update(dt: number, t: number, cam: THREE.Vector3) {
    // camina un poquito de acá para allá, siempre en su patio
    this.walkT += dt;
    const wander = Math.sin(this.walkT * 0.21) * 0.7;
    const step = Math.cos(this.walkT * 0.21);
    this.group.position.copy(this.home).add(this.tmp.set(Math.cos(this.homeYaw), 0, -Math.sin(this.homeYaw)).multiplyScalar(wander));
    const moving = Math.abs(step) > 0.2;
    this.group.rotation.y = this.homeYaw + (step > 0 ? -Math.PI / 2 : Math.PI / 2) * (moving ? 1 : 0.4);
    this.legs.forEach((l, i) => (l.rotation.x = moving ? Math.sin(t * 6 + i * Math.PI) * 0.35 : 0));
    // el cuello te sigue: gira hacia la cámara (en coordenadas del ñandú)
    const local = this.group.worldToLocal(this.tmp.copy(cam));
    const dist = local.length();
    let targetYaw = Math.atan2(-local.x, -local.z);
    const watching = dist < 40;
    if (!watching) targetYaw = Math.sin(t * 0.5) * 0.4;
    targetYaw = THREE.MathUtils.clamp(targetYaw, -1.9, 1.9);
    this.neck.rotation.y += (targetYaw - this.neck.rotation.y) * Math.min(1, dt * (watching ? 2.5 : 1));
    // picotea el piso cada tanto (cuando no te está mirando de cerca)
    this.nextPeck -= dt;
    if (this.nextPeck <= 0 && (!watching || dist > 18)) {
      this.nextPeck = range(Math.random, 3, 7);
      this.pecking = 1;
    }
    if (this.pecking > 0) {
      this.pecking = Math.max(0, this.pecking - dt * 0.8);
      const k = Math.sin(this.pecking * Math.PI);
      this.neck.rotation.x = -k * 1.5;
    } else this.neck.rotation.x += (-0.05 - this.neck.rotation.x) * Math.min(1, dt * 3);
    // un tic de cabeza, como los pájaros
    this.head.rotation.z = Math.sin(t * 9) > 0.97 ? 0.25 : 0;
  }
}

/** el patio del ñandú: alambrado, cartel y una lamparita en la pared */
export function nanduYard(parent: THREE.Object3D, M: THREE.Matrix4, lotW: number, fenceZ: number) {
  const g = new THREE.Group();
  g.applyMatrix4(M);
  parent.add(g);
  const post = new THREE.MeshStandardMaterial({ color: 0x4a3c2c, roughness: 0.95 });
  const wire = new THREE.LineBasicMaterial({ color: 0x1a1a1a });
  const pts: number[] = [];
  for (let x = -lotW / 2; x <= lotW / 2 + 0.01; x += 1.6) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.6, 0.08), post);
    p.position.set(x, 0.8, fenceZ);
    p.rotation.z = (Math.random() - 0.5) * 0.12;
    g.add(p);
  }
  // alambrado romboidal: líneas cruzadas
  for (let x = -lotW / 2; x < lotW / 2; x += 0.25) {
    pts.push(x, 0.05, fenceZ, x + 0.6, 1.5, fenceZ);
    pts.push(x + 0.6, 0.05, fenceZ, x, 1.5, fenceZ);
  }
  for (const y of [0.05, 1.5]) pts.push(-lotW / 2, y, fenceZ, lotW / 2, y, fenceZ);
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(wg, wire));
  // el cartel, atado al alambrado, un poco torcido
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.75),
    new THREE.MeshStandardMaterial({ map: nanduSignTex(), roughness: 0.7, metalness: 0.2, side: THREE.DoubleSide }),
  );
  sign.position.set(-0.7, 1.05, fenceZ + 0.06);
  sign.rotation.z = 0.05;
  g.add(sign);
  return g;
}
