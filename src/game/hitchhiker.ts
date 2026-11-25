import * as THREE from 'three';

/**
 * El tipo que hace dedo. Modelo provisorio hecho con primitivas:
 * se reemplaza por el de Tripo (ver plan/02-assets-3d.md). La cabeza va aparte
 * para que pueda seguirte con la mirada.
 */
const mats = () => ({
  hoodie: new THREE.MeshStandardMaterial({ color: 0x22232a, roughness: 0.95 }),
  jeans: new THREE.MeshStandardMaterial({ color: 0x1d2430, roughness: 0.9 }),
  skin: new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.7 }),
  shoe: new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.6 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 1 }),
});

function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

function makeHead(m: ReturnType<typeof mats>) {
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), m.skin);
  skull.scale.set(0.95, 1.1, 1);
  head.add(skull);
  // capucha: deja la cara en sombra
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), m.hoodie);
  hood.rotation.x = -0.45;
  hood.position.set(0, 0.02, -0.025);
  head.add(hood);
  // la cara apenas se ve: dos huecos oscuros
  for (const x of [-0.035, 0.035]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), m.dark);
    eye.position.set(x, 0.015, 0.093);
    head.add(eye);
  }
  head.traverse((o) => (o.castShadow = true));
  return head;
}

export class Hitchhiker {
  /** parado al costado de la calle, haciendo dedo */
  standing = new THREE.Group();
  /** sentado en el asiento del acompañante */
  seated = new THREE.Group();
  private headStanding: THREE.Group;
  private headSeated: THREE.Group;
  private lamp: THREE.PointLight;
  private seatedLook = 0;

  constructor(scene: THREE.Scene, pos: THREE.Vector3, faceYaw: number, seat: THREE.Object3D) {
    const m = mats();

    // --- parado ---
    const s = this.standing;
    s.add(box(0.13, 0.84, 0.15, m.jeans, -0.1, 0.42, 0), box(0.13, 0.84, 0.15, m.jeans, 0.1, 0.42, 0));
    s.add(box(0.14, 0.08, 0.26, m.shoe, -0.1, 0.04, 0.04), box(0.14, 0.08, 0.26, m.shoe, 0.1, 0.04, 0.04));
    s.add(box(0.44, 0.64, 0.25, m.hoodie, 0, 1.16, 0));
    // brazo izquierdo colgando
    s.add(box(0.1, 0.62, 0.11, m.hoodie, -0.28, 1.12, 0));
    // brazo derecho estirado hacia la calle, con el pulgar arriba
    const arm = new THREE.Group();
    arm.position.set(0.27, 1.42, 0);
    arm.rotation.set(-1.35, 0, 0.35);
    arm.add(box(0.1, 0.6, 0.11, m.hoodie, 0, -0.3, 0));
    arm.add(box(0.09, 0.09, 0.09, m.skin, 0, -0.64, 0));
    const thumb = box(0.025, 0.07, 0.03, m.skin, 0, -0.64, 0.06);
    thumb.rotation.x = Math.PI / 2;
    arm.add(thumb);
    s.add(arm);
    this.headStanding = makeHead(m);
    this.headStanding.position.y = 1.62;
    s.add(this.headStanding);
    s.traverse((o) => (o.castShadow = true));
    s.position.copy(pos);
    s.rotation.y = faceYaw;
    // al principio solo se ve en el espejo (capa 1)
    this.setMirrorOnly(true);
    s.visible = false;
    scene.add(s);

    // farol propio: el tipo siempre está bajo una luz
    this.lamp = new THREE.PointLight(0xffa860, 45, 13, 1.6);
    this.lamp.position.copy(pos).add(new THREE.Vector3(0, 4.2, 0));
    scene.add(this.lamp);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.6, 8), new THREE.MeshStandardMaterial({ color: 0x5a564e, roughness: 0.9 }));
    const back = new THREE.Vector3(Math.sin(faceYaw), 0, Math.cos(faceYaw)).multiplyScalar(-0.9);
    pole.position.copy(pos).add(back).setY(2.3);
    scene.add(pole);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.4), new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffa04a, emissiveIntensity: 3 }));
    bulb.position.copy(pos).add(back.multiplyScalar(0.3)).setY(4.5);
    scene.add(bulb);

    // --- sentado ---
    const q = this.seated;
    q.add(box(0.42, 0.6, 0.24, m.hoodie, 0, 0.82, 0.12));
    q.add(box(0.14, 0.14, 0.45, m.jeans, -0.1, 0.55, -0.12), box(0.14, 0.14, 0.45, m.jeans, 0.1, 0.55, -0.12));
    q.add(box(0.13, 0.45, 0.14, m.jeans, -0.1, 0.3, -0.34), box(0.13, 0.45, 0.14, m.jeans, 0.1, 0.3, -0.34));
    q.add(box(0.1, 0.4, 0.11, m.hoodie, -0.26, 0.85, 0.02), box(0.1, 0.4, 0.11, m.hoodie, 0.26, 0.85, 0.02));
    q.add(box(0.1, 0.1, 0.3, m.hoodie, -0.22, 0.66, -0.12), box(0.1, 0.1, 0.3, m.hoodie, 0.22, 0.66, -0.12));
    this.headSeated = makeHead(m);
    this.headSeated.position.set(0, 1.25, 0.1);
    this.headSeated.rotation.y = Math.PI; // la cara mira hacia adelante del auto (-Z)
    q.add(this.headSeated);
    q.visible = false;
    seat.add(q);
  }

  setMirrorOnly(only: boolean) {
    this.standing.traverse((o) => {
      if (only) o.layers.set(1);
      else o.layers.enable(0);
    });
  }

  /** la cabeza del que está parado sigue al auto */
  update(dt: number, carPos: THREE.Vector3, driverLookYaw: number, t: number) {
    if (this.standing.visible) {
      const local = this.standing.worldToLocal(carPos.clone());
      const target = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -1.3, 1.3);
      this.headStanding.rotation.y += (target - this.headStanding.rotation.y) * Math.min(1, dt * 3);
    }
    if (this.seated.visible) {
      // si lo mirás, de a poco te mira. Si no, mira la calle.
      const looking = driverLookYaw < -0.55; // girar a la derecha da yaw negativo
      const target = looking ? 1.1 : Math.sin(t * 0.3) * 0.08;
      this.seatedLook += (target - this.seatedLook) * Math.min(1, dt * (looking ? 0.9 : 2));
      this.headSeated.rotation.y = Math.PI + this.seatedLook;
    }
  }

  isLookedAt() {
    return Math.abs(this.seatedLook) > 0.8;
  }

  board() {
    this.standing.visible = false;
    this.lamp.intensity = 4;
    this.seated.visible = true;
  }
}
