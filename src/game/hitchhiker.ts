import * as THREE from 'three';
import { loadModel, litMaterials } from './models';

/**
 * El tipo de traje (person.glb, escaneo de Sketchfab, ver CREDITS.md).
 * Retoques para que dé más miedo: un poco más alto y flaco, más oscuro y desaturado,
 * siempre gira para mirarte y puede "temblar" (twitch) en los sustos.
 */
const H_SCALE = 1.07;
const W_SCALE = 0.93;
/** la cabeza del modelo llega a +0.876 sobre su origen; los pies a -1.032 */
const HEAD_TOP = 0.876;
const FEET = 1.032;

export class Hitchhiker {
  /** parado al costado de la calle */
  standing = new THREE.Group();
  /** sentado atrás (se lo ve por el espejo) */
  seated = new THREE.Group();
  private lamp: THREE.PointLight;
  private uniforms = { uTwitch: { value: 0 }, uTime: { value: 0 } };
  private seatedModel: THREE.Object3D | null = null;
  private mirrorOnly = true;
  /** 'back' = sentado atrás · 'lean' = asomado entre los asientos, al lado tuyo */
  pose: 'back' | 'lean' = 'back';
  /** caminando hacia el auto: punto de llegada (mundo) */
  private walkTo: THREE.Vector3 | null = null;
  private walkDone: (() => void) | null = null;
  private walkPhase = 0;
  /** hacia dónde mira cuando llega (yaw en mundo) */
  private arriveYaw = 0;
  /** se llama con cada paso (para el sonido) */
  onStep: ((pos: THREE.Vector3) => void) | null = null;
  private model: THREE.Object3D | null = null;

  constructor(scene: THREE.Scene, pos: THREE.Vector3, faceYaw: number, seat: THREE.Object3D) {
    this.standing.position.copy(pos);
    this.standing.rotation.y = faceYaw;
    this.standing.visible = false;
    scene.add(this.standing);
    this.seated.visible = false;
    seat.add(this.seated);

    // farol propio: siempre está bajo una luz
    this.lamp = new THREE.PointLight(0xffa860, 45, 13, 1.6);
    this.lamp.position.copy(pos).add(new THREE.Vector3(0, 4.2, 0));
    scene.add(this.lamp);
    const back = new THREE.Vector3(Math.sin(faceYaw), 0, Math.cos(faceYaw)).multiplyScalar(-0.9);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.6, 8), new THREE.MeshStandardMaterial({ color: 0x5a564e, roughness: 0.9 }));
    pole.position.copy(pos).add(back).setY(2.3);
    scene.add(pole);
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.1, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffa04a, emissiveIntensity: 3 }),
    );
    bulb.position.copy(pos).add(back.multiplyScalar(0.3)).setY(4.5);
    scene.add(bulb);

    this.load();
  }

  private async load() {
    let base: THREE.Object3D;
    try {
      base = await loadModel('person');
    } catch {
      // si no carga el modelo: una silueta negra
      base = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.4, 4, 10), new THREE.MeshBasicMaterial({ color: 0 }));
    }
    const make = () => {
      const m = base.clone(true);
      litMaterials(m, { tint: 0xb8b2ac, roughness: 0.7 });
      m.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.uTwitch = this.uniforms.uTwitch;
          sh.uniforms.uTime = this.uniforms.uTime;
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uTwitch; uniform float uTime;')
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
               float band = step(0.7, fract(sin(floor(position.y * 14.0) * 91.7 + floor(uTime * 24.0)) * 43758.5));
               transformed.x += band * uTwitch * 0.06 * sin(uTime * 90.0 + position.y * 30.0);
               transformed += normal * uTwitch * 0.012 * sin(uTime * 60.0 + position.y * 120.0);`,
            );
          // desaturado y más oscuro
          sh.fragmentShader = sh.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
             float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
             diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum), 0.4) * 0.9;`,
          );
        };
      });
      m.scale.set(W_SCALE, H_SCALE, W_SCALE);
      return m;
    };

    const st = make();
    st.position.y = FEET * H_SCALE;
    this.model = st;
    this.standing.add(st);
    this.setMirrorOnly(this.mirrorOnly);

    const se = make();
    this.seatedModel = se;
    this.seated.add(se);
    this.setPose(this.pose);
  }

  /** al principio solo se lo ve por el espejo (capa 1) */
  setMirrorOnly(only: boolean) {
    this.mirrorOnly = only;
    this.standing.traverse((o) => {
      if (only) o.layers.set(1);
      else o.layers.enable(0);
    });
  }

  setPose(p: 'back' | 'lean') {
    this.pose = p;
    const m = this.seatedModel;
    if (!m) return;
    if (p === 'back') {
      // "sentado": el modelo está parado, lo hundimos en el asiento (las piernas quedan ocultas)
      m.position.set(0, 1.4 - HEAD_TOP * H_SCALE, 0);
      m.rotation.set(0, Math.PI, 0); // mira hacia adelante del auto
    } else {
      // asomado entre los dos asientos delanteros, la cara al lado de la tuya
      m.position.set(-0.04, 1.44 - HEAD_TOP * H_SCALE, -0.82);
      m.rotation.set(-0.08, -1.95, 0);
    }
  }

  set twitch(v: number) {
    this.uniforms.uTwitch.value = v;
  }

  /**
   * Camina hasta `to` (mundo) a paso de hombre y al llegar gira hacia `faceYaw`.
   * Es un escaneo sin esqueleto: el andar es un balanceo suave del cuerpo entero
   * (desde el auto la ventanilla le corta las piernas).
   */
  walk(to: THREE.Vector3, faceYaw: number) {
    this.walkTo = to.clone().setY(this.standing.position.y);
    this.arriveYaw = faceYaw;
    return new Promise<void>((res) => (this.walkDone = res));
  }

  update(dt: number, carPos: THREE.Vector3, t: number) {
    this.uniforms.uTime.value = t;
    if (this.walkTo && this.standing.visible) {
      const pos = this.standing.position;
      const d = this.walkTo.clone().sub(pos);
      const dist = d.length();
      const SPEED = 1.15;
      if (dist > 0.04) {
        const step = Math.min(dist, SPEED * dt);
        pos.addScaledVector(d.normalize(), step);
        this.turnTo(Math.atan2(d.x, d.z), dt * 4);
        // un paso cada ~0.55 s: sube y baja apenas y se mece de un lado al otro
        const prev = this.walkPhase;
        this.walkPhase += (step / SPEED) * Math.PI * 2 * 0.9;
        if (this.model) {
          this.model.position.y = FEET * H_SCALE + Math.abs(Math.sin(this.walkPhase)) * 0.025;
          this.model.rotation.z = Math.sin(this.walkPhase) * 0.025;
        }
        if (Math.floor(prev / Math.PI) !== Math.floor(this.walkPhase / Math.PI)) this.onStep?.(pos);
      } else {
        if (this.model) {
          this.model.position.y = FEET * H_SCALE;
          this.model.rotation.z = 0;
        }
        if (this.turnTo(this.arriveYaw, dt * 3)) {
          this.walkTo = null;
          const done = this.walkDone;
          this.walkDone = null;
          done?.();
        }
      }
      return;
    }
    if (this.standing.visible) {
      // gira de a poco, todo el cuerpo, para mirar el auto
      const local = carPos.clone().sub(this.standing.position);
      const target = Math.atan2(local.x, local.z);
      let d = target - this.standing.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.standing.rotation.y += d * Math.min(1, dt * 0.8);
    }
  }

  /** gira el cuerpo hacia `yaw`; devuelve true cuando ya llegó */
  private turnTo(yaw: number, k: number) {
    let d = yaw - this.standing.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.standing.rotation.y += d * Math.min(1, k);
    return Math.abs(d) < 0.05;
  }

  /** aparece parado en `pos` (visible de frente), con una luz pálida encima */
  placeAt(pos: THREE.Vector3, yaw: number, light = 14) {
    this.walkTo = null;
    this.seated.visible = false;
    this.standing.position.copy(pos).setY(0);
    this.standing.rotation.y = yaw;
    this.standing.visible = true;
    this.setMirrorOnly(false);
    this.lamp.position.copy(pos).setY(3.6);
    this.lamp.intensity = light;
  }

  hide() {
    this.standing.visible = false;
    this.seated.visible = false;
    this.lamp.intensity = 0;
    this.twitch = 0;
  }

  board() {
    this.standing.visible = false;
    this.lamp.intensity = 6;
    this.seated.visible = true;
    this.setPose('back');
  }

  vanish() {
    this.seated.visible = false;
    this.twitch = 0;
  }
}
