import * as THREE from 'three';
import { tiledBox } from './textures';
import type { Collider } from './walk';
import type { Lamp } from './world';
import { Laptop } from './laptop';

/** la casa de Diego, en el country: lejos del recorrido (la niebla esconde todo lo demás) */
export const HOME = new THREE.Vector3(-260, 0, 140);

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });

/** caja en coordenadas locales de la casa (x, z = centro; w, d = medidas) para chocar */
interface Box2 {
  x: number;
  z: number;
  w: number;
  d: number;
}

/**
 * El final: casa moderna de country, de una planta. Se llega en auto, se camina hasta la puerta,
 * adentro está el escritorio con la notebook.
 * Todo procedural; la casa queda escondida hasta el final (no suma draw calls antes).
 */
export class Home {
  group = new THREE.Group();
  /** bisagra de la puerta de entrada */
  doorPivot = new THREE.Group();
  door: THREE.Mesh;
  /** escritorio + notebook + silla: lo que se clickea para sentarse */
  desk = new THREE.Group();
  laptop = new Laptop();
  lamps: Lamp[] = [];
  doorTarget = 0;
  private doorOpen = 0;
  private walls: Box2[] = [];
  private doorBox: Box2 = { x: -1.5, z: -0.1, w: 1.0, d: 0.2 };
  private screenMat: THREE.MeshBasicMaterial;
  /** dónde queda estacionado el auto (mundo) */
  readonly park = { pos: HOME.clone().add(new THREE.Vector3(1.6, 0, 9.2)), yaw: 0 };
  /** sentado frente a la notebook (mundo) */
  readonly seat = { pos: HOME.clone().add(new THREE.Vector3(-2.5, 0, -6.1)), yaw: 0, pitch: -0.44, eye: 1.12 };
  /** caja seca para la lluvia (local de la casa, incluye el alero) */
  readonly dryMin = new THREE.Vector3(-5.5, -1, -7.6);
  readonly dryMax = new THREE.Vector3(5.5, 3.6, 1.35);

  constructor(scene: THREE.Scene) {
    const G = this.group;
    G.position.copy(HOME);
    G.visible = false;
    scene.add(G);

    // paredes lisas (el revoque con manchas del conurbano acá no va)
    const wallMat = std({ color: 0xcfc8b8, roughness: 0.85 });
    const roofMat = std({ color: 0x2a2b2e, roughness: 0.8 });
    const wood = std({ color: 0x5a3b22, roughness: 0.6 });
    const woodDark = std({ color: 0x2e1d12, roughness: 0.5 });
    const floor = std({ color: 0x6b4a2c, roughness: 0.45 });
    const fabric = std({ color: 0x343a44, roughness: 1 });
    const black = std({ color: 0x0b0b0c, roughness: 0.4 });
    const metal = std({ color: 0x9a9ca0, roughness: 0.35, metalness: 0.8 });
    const lawn = std({ color: 0x18230f, roughness: 1 });
    const concrete = std({ color: 0x77736c, roughness: 0.75 });
    const hedge = std({ color: 0x0f1a0b, roughness: 1 });
    const glass = new THREE.MeshBasicMaterial({ color: 0x1a2028, transparent: true, opacity: 0.22, depthWrite: false });

    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = G, tiled = false) => {
      const m = new THREE.Mesh(tiled ? tiledBox(w, h, d, 2) : new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = false;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const wall = (w: number, h: number, d: number, x: number, y: number, z: number, solid = true) => {
      box(w, h, d, wallMat, x, y, z, G, true);
      if (solid) this.walls.push({ x, z, w, d });
    };

    // ---------- afuera ----------
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), lawn);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0.004, 6);
    ground.receiveShadow = true;
    G.add(ground);
    // camino de entrada para el auto y senda de lajas hasta la puerta
    box(3.6, 0.03, 26, concrete, 2.0, 0.015, 13);
    for (let i = 0; i < 6; i++) box(0.7, 0.03, 0.5, concrete, 0.6 - i * 0.38, 0.016, 5.2 - i * 0.95);
    // calle del country
    box(70, 0.02, 7, std({ color: 0x222224, roughness: 0.6 }), 0, 0.012, 29.5);
    // cercos de ligustro
    for (const x of [-15, 15]) box(1, 1.6, 34, hedge, x, 0.8, 8);
    box(31, 1.6, 1, hedge, 0, 0.8, -9);
    // árboles
    for (const [x, z, s] of [
      [-9, 6, 1.2],
      [9.5, 3, 1],
      [-11, -5, 1.4],
      [11, 17, 1.1],
    ]) {
      box(0.3, 3 * s, 0.3, woodDark, x, 1.5 * s, z);
      const top = new THREE.Mesh(new THREE.SphereGeometry(1.8 * s, 10, 8), hedge);
      top.position.set(x, 3.6 * s, z);
      G.add(top);
    }
    // casas vecinas: casi no se ven, una ventana prendida
    for (const [x, z] of [
      [-26, -2],
      [27, 1],
    ]) {
      box(11, 3, 8, std({ color: 0x8a867e }), x, 1.5, z);
      box(1.6, 1.1, 0.05, std({ color: 0x1a1008, emissive: 0xffb060, emissiveIntensity: 0.6 }), x + 2, 1.6, z + 4.03);
    }
    // buzón
    box(0.08, 1.0, 0.08, black, 4.6, 0.5, 21);
    box(0.4, 0.3, 0.5, black, 4.6, 1.1, 21);

    // ---------- la casa (10 x 7 m, techo plano con alero) ----------
    const H = 3.0;
    wall(10.2, H, 0.2, 0, H / 2, -6.9); // fondo
    wall(0.2, H, 7, 4.9, H / 2, -3.5); // derecha
    // izquierda, con ventana
    wall(0.2, H, 2.4, -4.9, H / 2, -5.8);
    wall(0.2, H, 2.5, -4.9, H / 2, -1.25);
    wall(0.2, 1.0, 2.1, -4.9, 0.5, -3.55);
    wall(0.2, 0.8, 2.1, -4.9, 2.6, -3.55, false);
    box(0.04, 1.2, 2.1, glass, -4.9, 1.6, -3.55);
    // frente: puerta (x -2..-1) y ventanal (x 0.8..3.8)
    wall(3.0, H, 0.2, -3.5, H / 2, -0.1);
    wall(1.0, 0.8, 0.2, -1.5, 2.6, -0.1, false);
    wall(1.8, H, 0.2, -0.1, H / 2, -0.1);
    wall(3.0, 0.9, 0.2, 2.3, 0.45, -0.1);
    wall(3.0, 0.7, 0.2, 2.3, 2.65, -0.1, false);
    wall(1.2, H, 0.2, 4.4, H / 2, -0.1);
    box(3.0, 1.4, 0.04, glass, 2.3, 1.6, -0.1);
    // marco del ventanal
    box(3.0, 0.06, 0.24, black, 2.3, 0.9, -0.1);
    box(3.0, 0.06, 0.24, black, 2.3, 2.3, -0.1);
    box(0.05, 1.4, 0.24, black, 2.3, 1.6, -0.1);
    // techo y piso
    box(11.6, 0.3, 9, roofMat, 0, H + 0.15, -3.3);
    box(9.6, 0.02, 6.6, floor, 0, 0.01, -3.5);
    box(1.2, 0.02, 0.7, std({ color: 0x3a2a1c }), -1.5, 0.012, 0.6); // felpudo
    // puerta
    this.doorPivot.position.set(-2.0, 0, -0.1);
    G.add(this.doorPivot);
    this.door = box(1.0, 2.2, 0.06, woodDark, 0.5, 1.1, 0, this.doorPivot);
    box(0.04, 0.04, 0.12, metal, 0.88, 1.05, 0, this.doorPivot);
    // aplique al lado de la puerta
    const porchMat = std({ color: 0x221a10, emissive: 0xffd9a0, emissiveIntensity: 3.5 });
    box(0.16, 0.24, 0.1, porchMat, -2.45, 2.3, 0.05);
    this.lamps.push({ pos: HOME.clone().add(new THREE.Vector3(-2.45, 2.25, 0.45)), on: true, flicker: false, mat: porchMat, power: 0.06, color: 0xffd2a0 });

    // ---------- adentro ----------
    // escritorio contra la pared del fondo
    const D = this.desk;
    G.add(D);
    box(1.5, 0.05, 0.7, wood, -2.5, 0.74, -6.4, D);
    for (const [x, z] of [
      [-3.2, -6.7],
      [-1.8, -6.7],
      [-3.2, -6.1],
      [-1.8, -6.1],
    ])
      box(0.05, 0.72, 0.05, black, x, 0.36, z, D);
    this.walls.push({ x: -2.5, z: -6.4, w: 1.5, d: 0.7 });
    // notebook: base + pantalla inclinada hacia atrás
    box(0.36, 0.018, 0.25, std({ color: 0x1b1c1f, roughness: 0.5, metalness: 0.4 }), -2.5, 0.774, -6.4, D);
    const hinge = new THREE.Group();
    hinge.position.set(-2.5, 0.783, -6.52);
    hinge.rotation.x = -0.2;
    D.add(hinge);
    box(0.36, 0.235, 0.012, std({ color: 0x1b1c1f, roughness: 0.5, metalness: 0.4 }), 0, 0.1175, -0.007, hinge);
    this.screenMat = new THREE.MeshBasicMaterial({ map: this.laptop.texture, toneMapped: false, color: new THREE.Color(0.85, 0.85, 0.85) });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2125), this.screenMat);
    screen.position.set(0, 0.1175, 0.0005);
    hinge.add(screen);
    // mouse, taza, pila de pruebas para corregir
    box(0.06, 0.025, 0.1, black, -2.12, 0.775, -6.3, D);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 12), std({ color: 0xb03a2e }));
    mug.position.set(-3.0, 0.815, -6.5);
    D.add(mug);
    box(0.22, 0.04, 0.3, std({ color: 0xe8e4d8 }), -3.0, 0.785, -6.25, D);
    // lámpara de escritorio (luz cálida, baja)
    const deskLampMat = std({ color: 0x221a10, emissive: 0xffc070, emissiveIntensity: 3.5 });
    box(0.03, 0.4, 0.03, black, -3.15, 0.96, -6.6, D);
    box(0.14, 0.08, 0.14, deskLampMat, -3.1, 1.16, -6.55, D);
    this.lamps.push({ pos: HOME.clone().add(new THREE.Vector3(-3.05, 1.05, -6.4)), on: true, flicker: false, mat: deskLampMat, power: 0.01, color: 0xffb870 });
    // silla
    box(0.5, 0.07, 0.5, fabric, -2.5, 0.47, -5.55, D);
    box(0.5, 0.6, 0.06, fabric, -2.5, 0.85, -5.3, D);
    box(0.05, 0.45, 0.05, metal, -2.5, 0.22, -5.55, D);
    this.walls.push({ x: -2.5, z: -5.45, w: 0.55, d: 0.55 });
    // living: sillón, mesa ratona, tele, biblioteca, alfombra
    box(2.1, 0.45, 0.9, fabric, 2.4, 0.22, -3.3);
    box(2.1, 0.5, 0.2, fabric, 2.4, 0.65, -2.9);
    this.walls.push({ x: 2.4, z: -3.2, w: 2.1, d: 0.95 });
    box(1.0, 0.35, 0.55, wood, 2.4, 0.18, -4.6);
    this.walls.push({ x: 2.4, z: -4.6, w: 1.0, d: 0.55 });
    box(1.8, 0.5, 0.4, woodDark, 2.4, 0.25, -6.55);
    box(1.4, 0.8, 0.05, black, 2.4, 1.0, -6.6);
    this.walls.push({ x: 2.4, z: -6.55, w: 1.8, d: 0.4 });
    box(2.6, 0.01, 1.8, std({ color: 0x5a2e2a, roughness: 1 }), 2.4, 0.022, -4.4);
    box(0.35, 2.0, 1.4, wood, -4.6, 1.0, -1.4);
    this.walls.push({ x: -4.6, z: -1.4, w: 0.35, d: 1.4 });
    for (let i = 0; i < 4; i++) box(0.25, 0.28, 1.2, std({ color: [0x6a2b1f, 0x1f3a5a, 0x5a5a2a, 0x2a2a2a][i] }), -4.55, 0.35 + i * 0.45, -1.4);
    // lámpara de pie del living
    const floorLampMat = std({ color: 0x221a10, emissive: 0xffd090, emissiveIntensity: 3.5 });
    box(0.03, 1.6, 0.03, black, 4.3, 0.8, -1.2);
    box(0.32, 0.3, 0.32, floorLampMat, 4.3, 1.7, -1.2);
    this.lamps.push({ pos: HOME.clone().add(new THREE.Vector3(4.0, 1.7, -1.6)), on: true, flicker: false, mat: floorLampMat, power: 0.03, color: 0xffc888 });
  }

  /** muestra la casa (al llegar) */
  show() {
    this.group.visible = true;
  }

  /** obstáculos para caminar (mundo): paredes, muebles y la puerta si está cerrada */
  colliders(): Collider[] {
    const list = this.doorOpen < 0.5 ? [...this.walls, this.doorBox] : this.walls;
    return list.map((b) => ({
      kind: 'box' as const,
      toLocal: new THREE.Matrix4().makeTranslation(-(HOME.x + b.x), 0, -(HOME.z + b.z)),
      min: new THREE.Vector2(-b.w / 2, -b.d / 2),
      max: new THREE.Vector2(b.w / 2, b.d / 2),
    }));
  }

  /** ¿está adentro de la casa? */
  inside(p: THREE.Vector3) {
    const x = p.x - HOME.x;
    const z = p.z - HOME.z;
    return x > -4.8 && x < 4.8 && z > -6.8 && z < -0.25;
  }

  /** no salir del terreno */
  bounds(p: THREE.Vector3): THREE.Vector3 | null {
    const x = THREE.MathUtils.clamp(p.x - HOME.x, -13.5, 13.5);
    const z = THREE.MathUtils.clamp(p.z - HOME.z, -8, 24);
    if (x === p.x - HOME.x && z === p.z - HOME.z) return null;
    return new THREE.Vector3(HOME.x + x, 0, HOME.z + z);
  }

  /** puerta abierta (0..1) */
  get open() {
    return this.doorOpen;
  }

  update(dt: number) {
    this.doorOpen += (this.doorTarget - this.doorOpen) * Math.min(1, dt * 2.2);
    this.doorPivot.rotation.y = 1.45 * this.doorOpen;
    this.laptop.update(dt);
  }
}
