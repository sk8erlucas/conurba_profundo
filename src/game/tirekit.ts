import * as THREE from 'three';

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });

/**
 * Escena 3: lo que hace falta para cambiar la rueda.
 * Crique, llave cruz, rueda de auxilio y (entre las herramientas) el saco del tipo, doblado.
 * Todo cuelga del auto (coordenadas locales: +X = lado derecho, +Z = atrás).
 * Las "zonas" son cajas invisibles para apuntar con la mira: el baúl, la rueda y la puerta.
 */
export class TireKit {
  group = new THREE.Group();
  trunkZone: THREE.Mesh;
  tireZone: THREE.Mesh;
  doorZone: THREE.Mesh;
  private jack = new THREE.Group();
  private jackTop: THREE.Mesh;
  private wrench = new THREE.Group();
  private spare = new THREE.Group();
  jacket: THREE.Mesh;
  private trunkLight: THREE.PointLight;

  constructor(car: THREE.Group, tire: THREE.Vector3) {
    car.add(this.group);
    const zone = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
      m.visible = false;
      m.position.set(x, y, z);
      car.add(m);
      return m;
    };
    this.trunkZone = zone(1.5, 0.55, 0.5, 0.4, 0.85, 2.5);
    this.tireZone = zone(0.4, 0.75, 0.8, tire.x + 0.05, 0.38, tire.z);
    this.doorZone = zone(0.25, 0.9, 1.1, -0.55, 0.85, -0.45);

    const steel = std({ color: 0x55585c, roughness: 0.45, metalness: 0.8 });
    const rubber = std({ color: 0x0c0c0c, roughness: 0.97 });
    const rust = std({ color: 0x5a3a22, roughness: 0.9, metalness: 0.3 });

    // rueda de auxilio, acostada en el piso
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.085, 10, 28), rubber);
    t.rotation.x = Math.PI / 2;
    t.scale.z = 1.25;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 20), std({ color: 0x3a3c40, roughness: 0.6, metalness: 0.6 }));
    this.spare.add(t, hub);
    this.spare.position.set(tire.x - 0.15, 0.1, tire.z + 1.35);

    // el saco del tipo: tela negra doblada, arriba del auxilio
    this.jacket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.32), std({ color: 0x141416, roughness: 1 }));
    this.jacket.position.set(0, 0.11, 0);
    this.jacket.rotation.y = 0.4;
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.28), std({ color: 0x08080a, roughness: 0.7 }));
    lapel.position.set(0.12, 0.04, 0);
    lapel.rotation.y = 0.25;
    this.jacket.add(lapel);
    this.spare.add(this.jacket);

    // llave cruz
    for (const ry of [0, Math.PI / 2]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), steel);
      bar.rotation.set(Math.PI / 2, 0, ry);
      this.wrench.add(bar);
    }
    this.wrench.position.set(tire.x + 0.45, 0.015, tire.z - 0.3);
    this.wrench.rotation.y = 0.5;

    // crique tijera
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.3), rust);
    base.position.y = 0.015;
    this.jackTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.12), rust);
    this.jack.add(base, this.jackTop);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.2), rust);
      arm.userData.side = s;
      this.jack.add(arm);
    }
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 6), steel);
    screw.rotation.x = Math.PI / 2;
    screw.userData.screw = true;
    this.jack.add(screw);
    this.jack.position.set(tire.x + 0.5, 0, tire.z + 0.3);
    this.jack.rotation.y = 1.2;
    this.setJack(0);

    this.group.add(this.spare, this.wrench, this.jack);
    this.group.visible = false;

    // la luz del baúl abierto
    this.trunkLight = new THREE.PointLight(0xffd9a0, 0, 2.2, 2);
    this.trunkLight.position.set(0.4, 0.95, 2.45);
    car.add(this.trunkLight);
  }

  /** se abre el baúl: luz chiquita y las herramientas aparecen al lado de la rueda */
  openTrunk() {
    this.trunkLight.intensity = 0.6;
    this.group.visible = true;
  }

  /** el crique, debajo del auto, junto a la rueda (altura 0..1) */
  placeJack(tire: THREE.Vector3) {
    this.jack.position.set(tire.x - 0.15, 0, tire.z - 0.42);
    this.jack.rotation.y = 0;
  }

  setJack(k: number) {
    const h = 0.1 + k * 0.13;
    this.jackTop.position.y = h;
    for (const o of this.jack.children) {
      if (o.userData.side) {
        o.position.set(0, h / 2 + 0.015, 0.06 * o.userData.side);
        o.rotation.x = Math.atan2(h, 0.2) * o.userData.side;
      }
      if (o.userData.screw) o.position.y = h / 2 + 0.015;
    }
  }

  /** puesto el auxilio: desaparece de al lado (ahora está en el auto) */
  spareUsed() {
    this.spare.remove(this.jacket);
    this.spare.visible = false;
    this.group.add(this.jacket);
    this.jacket.position.set(this.spare.position.x, 0.04, this.spare.position.z);
  }

  /** se guardó todo (o desapareció) */
  clear() {
    this.group.visible = false;
    this.trunkLight.intensity = 0;
  }
}
