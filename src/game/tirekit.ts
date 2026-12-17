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
  private cargo = new THREE.Group();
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

    // Interior alfombrado visible cuando sube la tapa.
    const carpet = std({ color: 0x161519, roughness: 1 });
    const cargoPart = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), carpet);
      m.position.set(x, y, z);
      this.cargo.add(m);
    };
    cargoPart(1.39, 0.04, 0.82, 0.4, 0.68, 2.18);
    for (const x of [-0.29, 1.09]) cargoPart(0.04, 0.23, 0.82, x, 0.79, 2.18);
    for (const z of [1.77, 2.58]) cargoPart(1.4, 0.20, 0.04, 0.4, 0.77, z);

    // Saco extendido, con silueta, mangas, solapas, botones y bolsillo.

    const cloth = std({ color: 0x252931, roughness: 1 });
    const seam = std({ color: 0x14171d, roughness: 1 });
    const cut = new THREE.Shape();
    cut.moveTo(-0.17, -0.23);
    cut.lineTo(-0.19, 0.12);
    cut.lineTo(-0.145, 0.21);
    cut.lineTo(-0.065, 0.24);
    cut.lineTo(0, 0.20);
    cut.lineTo(0.065, 0.24);
    cut.lineTo(0.145, 0.21);
    cut.lineTo(0.19, 0.12);
    cut.lineTo(0.17, -0.23);
    cut.closePath();
    const jacketGeo = new THREE.ExtrudeGeometry(cut, { depth: 0.028, bevelThickness: 0.008, bevelSize: 0.01, bevelSegments: 2 });
    jacketGeo.rotateX(-Math.PI / 2);
    this.jacket = new THREE.Mesh(jacketGeo, cloth);
    this.jacket.position.set(0.21, 0.705, 2.17);
    this.jacket.rotation.y = 0.15;
    for (const side of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.30, 3, 8), cloth);
      sleeve.scale.set(1, 1, 0.42);
      sleeve.rotation.set(Math.PI / 2, 0, 0);
      sleeve.rotation.y = side * 0.21;
      sleeve.position.set(side * 0.194, 0.02, 0.012);
      this.jacket.add(sleeve);
      const lapel = new THREE.Shape();
      lapel.moveTo(side * 0.075, 0.21);
      lapel.lineTo(side * 0.12, 0.12);
      lapel.lineTo(side * 0.085, 0.10);
      lapel.lineTo(0, -0.05);
      lapel.closePath();
      const geo = new THREE.ShapeGeometry(lapel);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, seam);
      mesh.position.y = 0.043;
      this.jacket.add(mesh);
    }
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.008, 0.018), seam);
    pocket.position.set(-0.114, 0.043, -0.05);
    this.jacket.add(pocket);
    for (const z of [0.065, 0.125, 0.185]) {
      const button = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.007, 8), seam);
      button.position.set(0.014, 0.046, z);
      this.jacket.add(button);
    }
    this.cargo.add(this.jacket);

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

    this.group.add(this.cargo, this.spare, this.wrench, this.jack);
    this.jack.visible = false;
    this.group.visible = false;

    // la luz del baúl abierto
    this.trunkLight = new THREE.PointLight(0xffd9a0, 0, 2.2, 2);
    this.trunkLight.position.set(0.4, 0.95, 2.45);
    car.add(this.trunkLight);
  }

  /** se abre el baúl: luz chiquita y las herramientas aparecen al lado de la rueda */
  openTrunk() {
    this.trunkLight.intensity = 2.2;
    this.group.visible = true;
    this.cargo.visible = true;
    this.spare.position.set(0.79, 0.76, 2.16);
    this.spare.scale.setScalar(0.76);
    this.wrench.position.set(0.78, 0.88, 2.16);
  }

  takeTools(tire: THREE.Vector3) {
    this.spare.scale.setScalar(1);
    this.spare.position.set(tire.x + 0.55, 0.1, tire.z + 0.92);
    this.wrench.position.set(tire.x + 0.45, 0.02, tire.z - 0.3);
  }

  /** el crique, debajo del auto, junto a la rueda (altura 0..1) */
  placeJack(tire: THREE.Vector3) {
    this.jack.visible = true;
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
    this.spare.visible = false;
  }

  /** se guardó todo (o desapareció) */
  clear() {
    this.group.visible = false;
    this.trunkLight.intensity = 0;
  }
}
