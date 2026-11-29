import * as THREE from 'three';
import { Input } from './input';
import { clamp } from './rng';

/** un obstáculo para caminar: caja orientada (en el plano XZ) o segmento con grosor */
export type Collider =
  | { kind: 'box'; toLocal: THREE.Matrix4; min: THREE.Vector2; max: THREE.Vector2 }
  | { kind: 'seg'; a: THREE.Vector3; b: THREE.Vector3; r: number };

const EYE = 1.64;
const RADIUS = 0.3;
const SPEED = 1.6;
const RUN = 2.6;

/**
 * Caminar en primera persona afuera del auto: WASD + mouse, pasos con sonido,
 * colisión simple (cajas y segmentos) y una zona de la que no te podés alejar.
 */
export class Walker {
  body = new THREE.Object3D();
  head = new THREE.Object3D();
  yaw = 0;
  pitch = 0;
  /** linterna del celular (F) */
  flashlight: THREE.SpotLight;
  flashOn = false;
  colliders: Collider[] = [];
  /** límite: devuelve el punto corregido si te fuiste muy lejos (o null si está bien) */
  bounds: ((p: THREE.Vector3) => THREE.Vector3 | null) | null = null;
  onStep: (() => void) | null = null;
  moving = false;
  /** sacudón de cámara (susto), decae solo */
  shake = 0;

  private bobT = 0;
  private vel = new THREE.Vector3();
  private v = new THREE.Vector3();
  private f = new THREE.Vector3();
  private r = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.body.rotation.order = 'YXZ';
    this.head.rotation.order = 'YXZ';
    this.head.position.y = EYE;
    this.body.add(this.head);
    this.body.visible = false;
    scene.add(this.body);
    // la luz del celular: blanca, fría, con poco alcance
    this.flashlight = new THREE.SpotLight(0xe8f0ff, 0, 16, 0.42, 0.55, 1.6);
    // sale de donde está el celular en la mano (abajo a la derecha de la vista)
    this.flashlight.position.set(0.15, -0.2, -0.34);
    this.flashlight.target.position.set(0.05, -0.75, -4);
    this.head.add(this.flashlight, this.flashlight.target);
    this.flashlight.visible = false;
  }

  /** pone al jugador en `pos` mirando hacia `yaw` y le pasa la cámara */
  enter(camera: THREE.Camera, pos: THREE.Vector3, yaw: number, pitch = -0.1) {
    this.body.position.copy(pos).setY(0);
    this.yaw = yaw;
    this.pitch = pitch;
    this.body.visible = true;
    // se agrega una sola vez (sumar una luz recompila los shaders: mejor durante el fundido)
    this.flashlight.visible = true;
    this.head.add(camera);
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    this.place();
  }

  /** vuelve al auto: suelta la cámara (el que la reciba la agrega) */
  leave() {
    this.body.visible = false;
    if (this.flashOn) this.toggleFlashlight();
    this.vel.set(0, 0, 0);
  }

  /** sentado: cuerpo quieto en `pos`, la cabeza a `eye` metros del piso */
  sit(pos: THREE.Vector3, yaw: number, pitch: number, eye: number) {
    this.body.position.copy(pos).setY(0);
    this.yaw = yaw;
    this.pitch = pitch;
    this.vel.set(0, 0, 0);
    this.body.rotation.set(0, yaw, 0);
    this.head.position.set(0, eye, 0);
    this.head.rotation.set(pitch, 0, 0);
  }

  toggleFlashlight() {
    this.flashOn = !this.flashOn;
    this.flashlight.intensity = this.flashOn ? 9 : 0;
    return this.flashOn;
  }

  update(dt: number, input: Input, allowLook = true) {
    if (allowLook) {
      this.yaw -= input.mouseDX * 0.0022;
      this.pitch = clamp(this.pitch - input.mouseDY * 0.0022, -1.3, 1.2);
    }
    const k = input.keys;
    const fw = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const st = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    this.f.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const want = this.v.set(0, 0, 0).addScaledVector(this.f, fw).addScaledVector(this.r, st);
    if (want.lengthSq() > 1) want.normalize();
    want.multiplyScalar(k.has('ShiftLeft') || k.has('ShiftRight') ? RUN : SPEED);
    this.vel.lerp(want, Math.min(1, dt * 9));
    const p = this.body.position;
    p.addScaledVector(this.vel, dt);
    this.collide(p);
    const fixed = this.bounds?.(p);
    if (fixed) p.copy(fixed).setY(0);

    const sp = this.vel.length();
    this.moving = sp > 0.3;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    if (this.moving) {
      const prev = this.bobT;
      this.bobT += dt * sp * 3.6;
      // un paso cada medio ciclo del balanceo
      if (Math.floor(prev / Math.PI) !== Math.floor(this.bobT / Math.PI)) this.onStep?.();
    } else this.bobT += (Math.round(this.bobT / Math.PI) * Math.PI - this.bobT) * Math.min(1, dt * 6);
    this.place();
  }

  private place() {
    this.body.rotation.set(0, this.yaw, 0);
    const bob = Math.abs(Math.sin(this.bobT));
    this.head.position.set(Math.cos(this.bobT) * 0.012, EYE - 0.035 + bob * 0.035, 0);
    const sh = this.shake * this.shake * 0.05;
    this.head.rotation.set(this.pitch + (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, Math.cos(this.bobT) * 0.006);
  }

  private tmp = new THREE.Vector3();
  private collide(p: THREE.Vector3) {
    for (const c of this.colliders) {
      if (c.kind === 'box') {
        // pasar a coordenadas de la caja, empujar hacia el borde más cercano y volver
        const l = this.tmp.copy(p).applyMatrix4(c.toLocal);
        const x0 = c.min.x - RADIUS;
        const x1 = c.max.x + RADIUS;
        const z0 = c.min.y - RADIUS;
        const z1 = c.max.y + RADIUS;
        if (l.x <= x0 || l.x >= x1 || l.z <= z0 || l.z >= z1) continue;
        const dx0 = l.x - x0;
        const dx1 = x1 - l.x;
        const dz0 = l.z - z0;
        const dz1 = z1 - l.z;
        const m = Math.min(dx0, dx1, dz0, dz1);
        if (m === dx0) l.x = x0;
        else if (m === dx1) l.x = x1;
        else if (m === dz0) l.z = z0;
        else l.z = z1;
        const inv = c.toLocal.clone().invert();
        p.copy(l.applyMatrix4(inv)).setY(0);
      } else {
        const ab = this.tmp.copy(c.b).sub(c.a).setY(0);
        const t = clamp(((p.x - c.a.x) * ab.x + (p.z - c.a.z) * ab.z) / Math.max(1e-6, ab.lengthSq()), 0, 1);
        const qx = c.a.x + ab.x * t;
        const qz = c.a.z + ab.z * t;
        const dx = p.x - qx;
        const dz = p.z - qz;
        const d = Math.hypot(dx, dz);
        const min = c.r + RADIUS;
        if (d < min && d > 1e-5) {
          p.x = qx + (dx / d) * min;
          p.z = qz + (dz / d) * min;
        }
      }
    }
  }
}
