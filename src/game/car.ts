import * as THREE from 'three';
import { RoadPath } from './path';
import { Input } from './input';
import { clamp } from './rng';
import { loadModel } from './models';
import type { Collider } from './walk';

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });

/** Pictogramas discretos, impresos sobre los mandos. */
function controlIcon(symbol: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.strokeStyle = '#c0c6bc';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (symbol === 'lights') {
    ctx.ellipse(25, 32, 12, 17, 0, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    for (const y of [23, 32, 41]) { ctx.moveTo(43, y); ctx.lineTo(55, y + 4); }
  } else if (symbol === 'power') {
    ctx.arc(32, 34, 15, -Math.PI / 4, 5 * Math.PI / 4);
    ctx.moveTo(32, 14);
    ctx.lineTo(32, 31);
  } else {
    ctx.moveTo(10, 46); ctx.lineTo(17, 21); ctx.lineTo(50, 15); ctx.lineTo(54, 46); ctx.closePath();
    ctx.moveTo(25, 34); ctx.lineTo(38, 34);
  }
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.72, depthWrite: false });
}

/**
 * Auto en primera persona "sobre rieles": W avanza, S retrocede, dobla solo.
 * El origen del grupo está en el piso, debajo de la cabeza del conductor.
 * El auto es de volante a la izquierda; el centro del auto queda a +0.4 m en X.
 */
export const WINDOW_LABELS = ['delantera izquierda', 'delantera derecha', 'trasera izquierda', 'trasera derecha'] as const;
type WindowPane = { mesh: THREE.Object3D; top: number };

export class Car {
  group = new THREE.Group();
  head = new THREE.Object3D();
  s: number;
  speed = 0;
  yaw = 0;
  lookYaw = 0;
  lookPitch = -0.05;
  headlightsOn = true;
  throttle = 0;
  /** velocidad máxima (m/s); con el acompañante se maneja más despacio */
  maxSpeed = 9;

  phoneRest = new THREE.Object3D();
  screen: THREE.Mesh;
  headlightKnob: THREE.Mesh;
  radioKnob: THREE.Mesh;
  hornHub: THREE.Mesh;
  /** lugar donde se sienta el acompañante */
  passengerSeat = new THREE.Object3D();
  /** puerta del conductor: gira sobre la bisagra delantera (la del modelo es una pieza aparte) */
  doorPivot = new THREE.Group();
  /** manija interior de la puerta del conductor (para bajarse) */
  doorHandle: THREE.Mesh;
  /** 0 = cerrada, 1 = abierta */
  private doorOpen = 0;
  doorTarget = 0;
  /** rueda trasera derecha reventada: el auto queda inclinado (0..1) */
  flat = 0;
  /** dónde está la rueda trasera derecha (local del auto) */
  readonly flatTireLocal = new THREE.Vector3(1.2, 0.34, 1.77);
  /** levantado con el crique (metros) */
  lift = 0;
  /** se balancea solo (alguien se mueve adentro), decae solo */
  rock = 0;
  /** estacionado fuera del camino (en casa, al final): ignora el recorrido */
  parked: { pos: THREE.Vector3; yaw: number } | null = null;
  /** espejo retrovisor: una segunda cámara mirando para atrás */
  mirrorCam: THREE.PerspectiveCamera;
  private mirrorRT: THREE.WebGLRenderTarget;
  private mirrorMesh: THREE.Mesh;
  private mirrorParts: THREE.Object3D[] = [];
  /** interior hecho con cajas: se esconde cuando carga el modelo real */
  private shell: THREE.Object3D[] = [];
  private screenGlow!: THREE.PointLight;
  private screenGlowBase = 0.35;
  private dashLight!: THREE.PointLight;
  modelLoaded = false;
  trunkTarget = 0;
  private trunkPivot = new THREE.Group();
  private trunkAngle = 0;
  readonly windowSwitches: THREE.Mesh[] = [];
  readonly windowsDown = [false, false, false, false];
  private readonly windowsOpen = [0, 0, 0, 0];
  private readonly windowPanes: WindowPane[] = [];
  get windowOpen() {
    return Math.max(...this.windowsOpen);
  }

  private wheel = new THREE.Group();
  private needle: THREE.Mesh;
  private lights: THREE.SpotLight[] = [];
  private lurchX = 0;
  private lurchV = 0;
  private steer = 0;
  private prevYaw = 0;
  private bumpT = 0;
  private tail: THREE.SpotLight;
  private passLight: THREE.PointLight;

  constructor(
    camera: THREE.PerspectiveCamera,
    private path: RoadPath,
  ) {
    this.s = path.startS;
    this.group.rotation.order = 'YXZ';
    this.head.rotation.order = 'YXZ';
    this.head.position.set(0, 1.18, 0);
    this.group.add(this.head);
    this.head.add(camera);

    const plastic = std({ color: 0x141414, roughness: 0.9 });
    const plastic2 = std({ color: 0x1d1c1a, roughness: 0.75 });
    const paint = std({ color: 0x3a2618, roughness: 0.45, metalness: 0.3 }); // un auto viejo color marrón
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      this.group.add(m);
      return m;
    };
    const beam = (a: THREE.Vector3, b: THREE.Vector3, t: number, mat: THREE.Material) => {
      const len = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.BoxGeometry(t, len, t), mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      this.group.add(m);
    };

    // tablero
    add(new THREE.BoxGeometry(1.75, 0.28, 0.5), plastic, 0.4, 0.84, -0.85);
    add(new THREE.BoxGeometry(1.75, 0.04, 0.35), plastic2, 0.4, 0.99, -0.95);
    add(new THREE.BoxGeometry(0.42, 0.07, 0.2), plastic, 0, 1.0, -0.7); // visera de instrumentos
    // capot (se ve un poco por arriba del tablero)
    add(new THREE.BoxGeometry(1.65, 0.05, 1.7), paint, 0.4, 0.95, -1.95, 0.05);
    // parantes y techo
    const L = -0.47;
    const R = 1.27;
    beam(new THREE.Vector3(L, 0.98, -1.12), new THREE.Vector3(L, 1.5, -0.42), 0.07, plastic);
    beam(new THREE.Vector3(R, 0.98, -1.12), new THREE.Vector3(R, 1.5, -0.42), 0.07, plastic);
    beam(new THREE.Vector3(L, 0.5, 0.45), new THREE.Vector3(L, 1.52, 0.45), 0.09, plastic);
    beam(new THREE.Vector3(R, 0.5, 0.45), new THREE.Vector3(R, 1.52, 0.45), 0.09, plastic);
    add(new THREE.BoxGeometry(1.8, 0.04, 1.3), std({ color: 0x2a2620, roughness: 1 }), 0.4, 1.53, 0.2);
    add(new THREE.BoxGeometry(1.8, 0.07, 0.08), plastic, 0.4, 1.5, -0.42);
    // puertas
    add(new THREE.BoxGeometry(0.06, 0.6, 1.6), plastic2, L - 0.01, 0.69, -0.32);
    add(new THREE.BoxGeometry(0.06, 0.6, 1.6), plastic2, R + 0.01, 0.69, -0.32);
    add(new THREE.BoxGeometry(0.08, 0.04, 1.6), plastic, L, 0.99, -0.32);
    add(new THREE.BoxGeometry(0.08, 0.04, 1.6), plastic, R, 0.99, -0.32);
    // piso, consola, asientos
    add(new THREE.BoxGeometry(1.75, 0.05, 1.8), plastic, 0.4, 0.15, -0.3);
    add(new THREE.BoxGeometry(0.26, 0.5, 0.75), plastic2, 0.42, 0.42, -0.25);
    add(new THREE.BoxGeometry(0.52, 0.12, 0.52), std({ color: 0x2b211a }), 0.88, 0.45, 0.15);
    add(new THREE.BoxGeometry(0.52, 0.65, 0.1), std({ color: 0x2b211a }), 0.88, 0.82, 0.44, -0.12);
    // palanca de cambios
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.2), plastic, 0.42, 0.77, -0.02);
    add(new THREE.SphereGeometry(0.03, 10, 8), plastic2, 0.42, 0.88, -0.02);
    // espejo retrovisor (de verdad: renderiza lo que hay detrás)
    this.mirrorRT = new THREE.WebGLRenderTarget(512, 136);
    this.mirrorCam = new THREE.PerspectiveCamera(20, 0.22 / 0.058, 0.4, 220);
    this.mirrorCam.rotation.order = 'YXZ';
    this.mirrorCam.position.set(0.42, 1.36, -0.45);
    this.mirrorCam.rotation.set(-0.075, Math.PI - 0.05, 0);
    this.mirrorCam.layers.enable(1); // la capa 1 solo se ve en el espejo
    this.group.add(this.mirrorCam);
    const mtex = this.mirrorRT.texture;
    mtex.repeat.x = -1; // espejado
    mtex.offset.x = 1;
    const mStart = this.group.children.length;
    this.mirrorMesh = add(new THREE.PlaneGeometry(0.22, 0.058), new THREE.MeshBasicMaterial({ map: mtex, color: new THREE.Color(1.7, 1.7, 1.7) }), 0.42, 1.4, -0.567, 0.15);
    add(new THREE.BoxGeometry(0.24, 0.07, 0.02), std({ color: 0x0a0a0a, roughness: 0.1, metalness: 0.9 }), 0.42, 1.4, -0.58, 0.15);
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.1), plastic, 0.42, 1.47, -0.6);
    // rosario colgando del espejo (detalle de auto de barrio)
    const beadMat = std({ color: 0x6a5a40 });
    for (let i = 0; i < 7; i++) add(new THREE.SphereGeometry(0.007, 6, 4), beadMat, 0.42 + Math.sin(i * 0.9) * 0.012, 1.36 - i * 0.022, -0.58);
    this.mirrorParts = this.group.children.slice(mStart);
    // asiento de atrás, EN EL MEDIO: queda justo en el hueco entre los apoyacabezas, en el espejo
    this.passengerSeat.position.set(0.42, 0, 0.95);
    this.group.add(this.passengerSeat);
    // parabrisas sucio
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.86),
      new THREE.MeshStandardMaterial({ color: 0x8090a0, transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0.5, depthWrite: false }),
    );
    glass.position.set(0.4, 1.24, -0.77);
    glass.rotation.x = -0.9;
    this.group.add(glass);

    // volante
    this.wheel.position.set(0, 0.97, -0.5);
    this.wheel.rotation.x = -0.35;
    this.group.add(this.wheel);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 10, 40), plastic2);
    this.wheel.add(ring);
    for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.012), plastic2);
      spoke.position.set(Math.sin(a) * 0.09, -Math.cos(a) * 0.09, 0);
      spoke.rotation.z = a;
      this.wheel.add(spoke);
    }
    this.hornHub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), plastic);
    this.hornHub.rotation.x = Math.PI / 2;
    this.wheel.add(this.hornHub);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.3), plastic);
    column.position.set(0, -0.06, -0.15);
    column.rotation.x = Math.PI / 2 - 0.35;
    this.wheel.add(column);

    // instrumentos (velocímetro con aguja)
    const gc = document.createElement('canvas');
    gc.width = 512;
    gc.height = 192;
    const g = gc.getContext('2d')!;
    g.fillStyle = '#050505';
    g.fillRect(0, 0, 512, 192);
    for (const [cx, label] of [
      [140, 'km/h'],
      [372, 'x1000 rpm'],
    ] as const) {
      g.strokeStyle = '#8fdcb0';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx, 100, 80, Math.PI * 0.75, Math.PI * 2.25);
      g.stroke();
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * 70, 100 + Math.sin(a) * 70);
        g.lineTo(cx + Math.cos(a) * 80, 100 + Math.sin(a) * 80);
        g.stroke();
      }
      g.fillStyle = '#8fdcb0';
      g.font = '18px monospace';
      g.textAlign = 'center';
      g.fillText(label, cx, 150);
    }
    const gtex = new THREE.CanvasTexture(gc);
    gtex.colorSpace = THREE.SRGBColorSpace;
    const gauges = add(
      new THREE.PlaneGeometry(0.34, 0.13),
      new THREE.MeshStandardMaterial({ map: gtex, emissiveMap: gtex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4 }),
      0,
      0.93,
      -0.585,
      -0.25,
    );
    this.needle = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.045, 0.002), new THREE.MeshBasicMaterial({ color: 0xff5530 }));
    this.needle.geometry.translate(0, 0.022, 0);
    this.needle.position.set(-0.078, 0.003, 0.002);
    gauges.add(this.needle);

    // pantalla táctil (el GPS pone su textura)
    add(new THREE.BoxGeometry(0.27, 0.18, 0.03), plastic, 0.42, 0.9, -0.585, -0.25);
    this.screen = add(new THREE.PlaneGeometry(0.25, 0.156), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0.42, 0.9, -0.567, -0.25);

    // Mandos montados al ras, con aro, estrías y marca de orientación.
    const dial = (radius: number, x: number, y: number, z: number, symbol: string) => {
      const knob = add(new THREE.CylinderGeometry(radius, radius * 1.09, 0.014, 32), plastic, x, y, z, Math.PI / 2 - 0.25);
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.23, radius * 1.23, 0.007, 32), plastic2);
      bezel.position.y = -0.007;
      knob.add(bezel);
      const marker = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.24, radius * 1.24), controlIcon(symbol));
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = 0.0085;
      knob.add(marker);
      const groove = new THREE.BoxGeometry(radius * 0.12, 0.009, 0.002);
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const rib = new THREE.Mesh(groove, plastic2);
        rib.position.set(Math.sin(a) * radius, 0, Math.cos(a) * radius);
        rib.rotation.y = a;
        knob.add(rib);
      }
      return knob;
    };
    this.headlightKnob = dial(0.024, -0.32, 0.88, -0.585, 'lights');
    this.radioKnob = dial(0.021, 0.42, 0.78, -0.585, 'power');

    // el celular descansa en la consola, boca arriba
    this.phoneRest.position.set(0.42, 0.68, -0.3);
    this.phoneRest.rotation.set(-Math.PI / 2, 0, 0.35);
    this.group.add(this.phoneRest);

    // faros
    // un solo foco que reemplaza a los dos faros (mismo resultado, la mitad de costo)
    for (const x of [0.4]) {
      const sp = new THREE.SpotLight(0xfff1d6, 600, 60, 0.6, 0.6, 1.3);
      sp.position.set(x, 0.7, -2.6);
      sp.target.position.set(x + 0.1, 0, -24);
      this.group.add(sp, sp.target);
      this.lights.push(sp);
    }
    this.lights[0].castShadow = true;
    this.lights[0].shadow.mapSize.set(1024, 1024);
    this.lights[0].shadow.camera.near = 0.5;
    this.lights[0].shadow.camera.far = 60;
    this.lights[0].shadow.bias = -0.0005;

    // luces traseras: iluminan de rojo lo que queda atrás (se ve en el espejo)
    // foco hacia atrás, por fuera del auto (así no tiñe de rojo el interior)
    this.tail = new THREE.SpotLight(0xff1808, 3, 18, 1.1, 0.8, 1.4);
    this.tail.position.set(0.4, 0.75, 2.9);
    this.tail.target.position.set(0.4, 0, 12);
    this.group.add(this.tail, this.tail.target);
    // resplandor de la pantalla del GPS sobre el interior (y sobre el acompañante)
    const screenGlow = (this.screenGlow = new THREE.PointLight(0x8fb8ff, 0.35, 1.8, 2));
    this.screenGlowBase = 0.35;
    screenGlow.position.set(0.45, 0.98, -0.45);
    this.group.add(screenGlow);

    // luz de los faroles de la calle que entra por las ventanillas de atrás
    // (con el tipo sentado atrás: aparece y desaparece en el espejo)
    this.passLight = new THREE.PointLight(0xffa860, 0, 2.2, 1.6);
    this.passLight.position.set(0.75, 1.5, 0.7);
    this.group.add(this.passLight);

    // luz tenue del tablero
    const dash = (this.dashLight = new THREE.PointLight(0x60d0a0, 0.06, 1.3, 2));
    dash.position.set(0.15, 1.0, -0.55);
    this.group.add(dash);

    // bisagra de la puerta del conductor (delante, del lado de afuera)
    this.doorPivot.position.set(-0.43, 0, -1.17);
    this.group.add(this.doorPivot);
    // manija interior: palanca cromada sobre una cazoleta oscura (cuelga de la puerta y gira con ella)
    this.doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.12), std({ color: 0x0c0c0c, roughness: 0.6 }));
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.1), std({ color: 0xb8b8b8, roughness: 0.25, metalness: 0.9 }));
    lever.position.set(0.016, 0, 0.004);
    this.doorHandle.add(lever);
    this.doorHandle.position.set(0.1, 0.93, 0.66);
    this.doorPivot.add(this.doorHandle);

    // Apoyabrazos, mando del levantavidrios y rejilla en la puerta del conductor.
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.46), plastic2);
    trim.position.set(0.085, 0.81, 1.04);
    const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.02, 20), plastic);
    grille.rotation.z = Math.PI / 2;
    grille.position.set(0.015, 0.46, 0.39);
    const switchGeo = new THREE.BoxGeometry(0.028, 0.010, 0.035);
    const iconGeo = new THREE.PlaneGeometry(0.018, 0.018);
    const icon = controlIcon('window');
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.089, 0.008, 0.104), plastic);
    bezel.position.set(0.085, 0.848, 0.99);
    this.doorPivot.add(trim, grille, bezel);
    const glassMat = new THREE.MeshBasicMaterial({
      color: 0x344452, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide,
    });
    for (let i = 0; i < WINDOW_LABELS.length; i++) {
      const key = new THREE.Mesh(switchGeo, plastic2);
      key.position.set(0.085 + (i % 2 ? 0.019 : -0.019), 0.855, i < 2 ? 0.967 : 1.013);
      const glyph = new THREE.Mesh(iconGeo, icon);
      glyph.rotation.x = -Math.PI / 2;
      glyph.position.y = 0.006;
      key.add(glyph);
      this.doorPivot.add(key);
      this.windowSwitches.push(key);

      // Paños simples mientras carga el modelo.
      const front = i < 2;
      const left = i % 2 === 0;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(front ? 0.99 : 0.88, 0.42), glassMat);
      pane.rotation.y = Math.PI / 2;
      if (i === 0) {
        pane.position.set(-0.035, 1.23, 0.76);
        this.doorPivot.add(pane);
      } else {
        pane.position.set(left ? -0.465 : 1.26, 1.23, front ? -0.41 : 0.83);
        this.group.add(pane);
      }
      this.windowPanes.push({ mesh: pane, top: pane.position.y });
    }

    this.trunkPivot.position.set(0.4, 0.98, 1.77);
    this.group.add(this.trunkPivot);
    const fallbackLid = new THREE.Mesh(new THREE.BoxGeometry(1.53, 0.045, 0.89), paint);
    fallbackLid.position.set(0, 0, 0.445);
    this.trunkPivot.add(fallbackLid);
    this.trunkPivot.userData.fallback = fallbackLid;

    const keep = new Set<THREE.Object3D>([this.screen, this.headlightKnob, this.radioKnob, ...this.mirrorParts]);
    this.shell = this.group.children.filter((c) => (c as THREE.Mesh).isMesh && !keep.has(c));
    this.place(0);
  }

  /**
   * Interior real (modelo GLB, ver CREDITS.md). Reemplaza las cajas y reubica
   * pantalla, perillas, espejo y el lugar del celular según el modelo.
   */
  async loadInterior() {
    const model = (await loadModel('car')).clone(true);
    // el modelo tiene el asiento del conductor en x=-0.42; los ojos van 0.22 m delante del respaldo
    model.position.set(0.42, 0, 0.22);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = false;
      m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      // de noche el interior gris claro brilla demasiado: plásticos y tapizado más oscuros
      if (/IVIRZIVIR|bump_front_ok\.(1|3)/.test(mat.name) && !mat.userData.darkened) {
        mat.color.multiplyScalar(mat.name.startsWith('IVIRZIVIR') ? 0.42 : 0.5);
        mat.userData.darkened = true;
      }
      // gomas y plásticos negros: mate (las ruedas brillaban con la linterna y no se veía la pinchadura)
      if (!mat.transparent && !mat.userData.matteDark) {
        mat.userData.matteDark = true;
        mat.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace(
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>
            if (dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) < 0.06) {
              roughnessFactor = max(roughnessFactor, 0.93);
              metalnessFactor = 0.0;
            }
            // tapizado del techo (todo lo que mira para abajo): mate. Si no, las lucecitas del tablero
            // y la pantalla del GPS dejaban manchas verdes y azules en el techo
            {
              vec3 wn = inverseTransformDirection(normalize(vNormal), viewMatrix) * (gl_FrontFacing ? 1.0 : -1.0);
              if (wn.y < -0.55) {
                roughnessFactor = 1.0;
                metalnessFactor = 0.0;
              }
            }`,
          );
        };
        mat.customProgramCacheKey = () => 'matteDark';
        mat.needsUpdate = true;
      }
      if (mat.transparent) {
        // vidrios: sin iluminación (si no, se ven brillitos de las luces del tablero)
        // tinte oscuro: con color claro, varias capas de vidrio superpuestas se veían grises desde afuera
        m.material = new THREE.MeshBasicMaterial({ color: 0x252b33, transparent: true, opacity: 0.14, depthWrite: false });
      }
    });
    this.group.add(model);
    // la puerta del conductor (vidrio incluido) pasa a colgar de la bisagra
    this.group.updateMatrixWorld(true);
    const door: THREE.Object3D[] = [];
    model.traverse((o) => {
      if (/door_lf/.test(o.name) && (o as THREE.Mesh).isMesh) door.push(o);
    });
    for (const o of door) {
      this.doorPivot.attach(o);
      if (o.name.includes('_glass_')) {
        this.setWindowPane(0, o);
      }
    }
    const glazing = model.getObjectByName('door_rf_ok_glass_0');
    if (glazing instanceof THREE.Mesh) this.splitSideGlass(glazing);
    this.addModelTrunk(model);
    for (const o of this.shell) o.visible = false;
    this.wheel.visible = false;

    this.head.position.set(0, 1.22, 0);
    // pantalla central del auto = GPS
    this.screen.geometry.dispose();
    this.screen.geometry = new THREE.PlaneGeometry(0.205, 0.118);
    this.screen.position.set(0.402, 0.97, -0.638);
    this.screen.rotation.set(-0.33, 0, 0);
    this.headlightKnob.position.set(-0.269, 0.972, -0.69);
    this.headlightKnob.rotation.set(Math.PI / 2, 0, 0);
    this.radioKnob.position.set(0.402, 0.885, -0.612);
    // bocina: tapa el logo del volante
    this.group.attach(this.hornHub);
    this.hornHub.position.set(0.006, 1.046, -0.452);
    this.hornHub.rotation.set(Math.PI / 2 - 0.21, 0, 0);
    this.hornHub.scale.setScalar(0.9);
    // espejo interior colgado del techo
    const d = new THREE.Vector3(0.41 - 0.42, 1.36 - 1.4, -0.47 + 0.58);
    for (const o of this.mirrorParts) o.position.add(d);
    this.mirrorMesh.scale.setScalar(1.2);
    this.mirrorCam.position.set(0.41, 1.33, -0.38);
    // el celular queda tirado en el asiento del acompañante
    this.phoneRest.position.set(0.84, 0.665, -0.12);
    this.phoneRest.rotation.set(-Math.PI / 2 + 0.12, 0, 0.5);
    this.screenGlow.position.set(0.4, 1.02, -0.5);
    this.screenGlow.intensity = 0.1;
    this.dashLight.position.set(0.0, 1.08, -0.55);
    this.modelLoaded = true;
  }

  private setWindowPane(i: number, mesh: THREE.Object3D) {
    this.windowPanes[i].mesh.removeFromParent();
    this.windowPanes[i] = { mesh, top: mesh.position.y };
  }

  /** El GLB agrupa tres ventanillas laterales con los parabrisas, ópticas y espejos. */
  private splitSideGlass(glazing: THREE.Mesh) {
    const geometry = glazing.geometry;
    const source = geometry.index;
    const positions = geometry.getAttribute('position');
    const local = this.group.matrixWorld.clone().invert().multiply(glazing.matrixWorld);
    const point = new THREE.Vector3();
    const indices: number[][] = [[], [], [], []];
    const classify = (j: number) => {
      point.fromBufferAttribute(positions, j).applyMatrix4(local);
      if (point.y < 1.08 || point.y > 1.59) return 0;
      const right = point.x > 1.05 && point.x < 1.24;
      const left = point.x > -0.45 && point.x < -0.25;
      if (right && point.z > -0.86 && point.z < 0.24) return 1;
      if (point.z > 0.31 && point.z < 1.48) return left ? 2 : right ? 3 : 0;
      return 0;
    };
    for (let i = 0; i < (source?.count ?? positions.count); i += 3) {
      const a = source ? source.getX(i) : i;
      const b = source ? source.getX(i + 1) : i + 1;
      const c = source ? source.getX(i + 2) : i + 2;
      const pane = classify(a);
      indices[pane && pane === classify(b) && pane === classify(c) ? pane : 0].push(a, b, c);
    }
    for (let i = 1; i < indices.length; i++) {
      if (!indices[i].length) continue;
      const pane = glazing.clone(false);
      pane.name = `side_window_${i}`;
      pane.geometry = geometry.clone().setIndex(indices[i]);
      glazing.parent!.add(pane);
      this.group.attach(pane);
      this.setWindowPane(i, pane);
    }
    glazing.geometry = geometry.clone().setIndex(indices[0]);
  }

  private damage = { value: 0 };
  private trunkSplit = { value: 0 };
  private trunkLids: THREE.Mesh[] = [];

  /** La tapa viene soldada al mesh principal: cada copia dibuja su lado del corte. */
  private addModelTrunk(model: THREE.Object3D) {
    const carInverse = this.group.matrixWorld.clone().invert();
    const body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
    model.traverse((o) => {
      if (o instanceof THREE.Mesh && /^(visut_primary|bump_front_ok_bump_front_ok2_|IVIRZIVIR_IVIRZIVIR2_)/.test(o.name)
          && o.material instanceof THREE.MeshStandardMaterial) body.push(o);
    });
    for (const mesh of body) {
      const source = mesh.material;
      const local = carInverse.clone().multiply(mesh.matrixWorld);
      const inverseLocal = local.clone().invert();
      const wheel = mesh.name.startsWith('visut_primary');
      const make = (lid: boolean) => {
        const mat = source.clone();
        mat.onBeforeCompile = (shader, renderer) => {
          source.onBeforeCompile(shader, renderer);
          shader.uniforms.trunkLocal = { value: local };
          shader.uniforms.trunkSplit = this.trunkSplit;
          shader.uniforms.tireDamage = this.damage;
          if (wheel && !lid) shader.uniforms.carToMesh = { value: inverseLocal };
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform mat4 trunkLocal; uniform mat4 carToMesh; uniform float tireDamage; varying vec3 trunkPos;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              trunkPos = (trunkLocal * vec4(position, 1.0)).xyz;
              ${wheel && !lid ? `
                vec2 offset = trunkPos.yz - vec2(0.34, 1.77);
                float side = smoothstep(0.90, 1.04, trunkPos.x);
                float rubber = smoothstep(0.205, 0.28, length(offset)) * (1.0 - smoothstep(0.34, 0.39, length(offset)));
                float lower = 1.0 - smoothstep(0.045, 0.18, trunkPos.y);
                vec3 crushed = trunkPos + tireDamage * side * rubber * lower
                  * vec3(0.045, 0.070, 0.25 * offset.y);
                transformed = (carToMesh * vec4(crushed, 1.0)).xyz;
              ` : ''}
            `);
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 trunkPos; uniform float trunkSplit; uniform float tireDamage;')
            .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
              bool lid = trunkPos.z > 1.77 && trunkPos.y > 0.76 && trunkPos.y < 1.12
                && abs(trunkPos.x - 0.4) < 0.72;
              if (${lid ? '!lid' : 'lid && trunkSplit > 0.5'}) discard;`)
            .replace('#include <map_fragment>', `#include <map_fragment>
              ${wheel && !lid ? `
                vec2 o = trunkPos.yz - vec2(0.34, 1.77);
                float tireRadius = length(o);
                float notch = abs(o.y + 0.18 + (o.x + 0.22) * 0.8 + 0.007 * sin(o.x * 160.0));
                if (trunkPos.x > 1.16 && o.x < -0.09 && tireRadius > 0.255 && tireRadius < 0.333 && notch < 0.025) {
                  float cords = step(0.70, fract((o.x + o.y * 0.18) * 430.0));
                  vec3 exposed = mix(vec3(0.012), vec3(0.32, 0.24, 0.15), cords * smoothstep(0.007, 0.024, notch));
                  diffuseColor.rgb = mix(diffuseColor.rgb, exposed, tireDamage * (1.0 - smoothstep(0.018, 0.025, notch)));
                }
              ` : ''}
            `);
        };
        mat.customProgramCacheKey = () => `trunk-${source.customProgramCacheKey()}-${lid}-${wheel}`;
        return mat;
      };
      const lid = mesh.clone(false);
      lid.material = make(true);
      // Conserva las transformaciones del modelo y del auto al mover la copia a la bisagra.
      mesh.parent!.add(lid);
      this.trunkPivot.attach(lid);
      lid.visible = false;
      this.trunkLids.push(lid);
      mesh.material = make(false);
    }
    if (body.length) this.trunkPivot.userData.fallback.visible = false;
  }

  updateTrunk(dt: number) {
    this.trunkAngle = this.parked ? 0 : THREE.MathUtils.damp(this.trunkAngle, this.trunkTarget, 5.5, dt);
    this.trunkPivot.rotation.x = -1.27 * this.trunkAngle;
    const opening = !this.parked && (this.trunkTarget > 0 || this.trunkAngle > 0.002);
    this.trunkSplit.value = Number(opening);
    for (const lid of this.trunkLids) lid.visible = opening;
  }

  /** 0..1 según qué tan cerca hay un farol prendido */
  setStreetLight(f: number) {
    this.passLight.intensity = 0.16 + f * 0.9;
  }

  mirrorWorld(target: THREE.Vector3) {
    return this.mirrorMesh.getWorldPosition(target);
  }

  renderMirror(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.mirrorMesh.visible = false;
    renderer.setRenderTarget(this.mirrorRT);
    renderer.render(scene, this.mirrorCam);
    renderer.setRenderTarget(null);
    this.mirrorMesh.visible = true;
  }

  /** sacudón (portazo, susto) */
  shake = 0;

  setScreenTexture(tex: THREE.Texture) {
    const m = this.screen.material as THREE.MeshBasicMaterial;
    m.map = tex;
    m.color.setHex(0xb0b0b0);
    m.needsUpdate = true;
  }

  toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    for (const l of this.lights) l.visible = this.headlightsOn;
    return this.headlightsOn;
  }

  /** caja del auto (sin espejos) en coordenadas locales, para no atravesarlo caminando */
  private static readonly BOX_MIN = new THREE.Vector2(-0.48, -2.66);
  private static readonly BOX_MAX = new THREE.Vector2(1.28, 2.68);
  private static readonly DOOR_LEN = 1.38;

  /** obstáculos para caminar alrededor: la carrocería y la puerta abierta */
  colliders(): Collider[] {
    this.group.updateMatrixWorld(true);
    const toLocal = this.group.matrixWorld.clone().invert();
    const out: Collider[] = [{ kind: 'box', toLocal, min: Car.BOX_MIN, max: Car.BOX_MAX }];
    if (this.doorOpen > 0.2) {
      const a = this.doorPivot.getWorldPosition(new THREE.Vector3());
      const b = this.doorPivot.localToWorld(new THREE.Vector3(0, 0, Car.DOOR_LEN));
      out.push({ kind: 'seg', a, b, r: 0.06 });
    }
    return out;
  }

  /** pasa a otro recorrido (llegando al country) */
  setPath(path: RoadPath, s: number) {
    this.path = path;
    this.s = s;
    this.speed = 0;
    this.parked = null;
    this.place(0);
  }

  /** devuelve true si en este frame el auto dio el "tironcito" contra el semáforo */
  update(dt: number, input: Input, blocked: boolean, allowLook = true, drive = true): boolean {
    // mirar con el mouse
    if (allowLook) {
      this.lookYaw = clamp(this.lookYaw - input.mouseDX * 0.0022, -1.9, 1.9);
      this.lookPitch = clamp(this.lookPitch - input.mouseDY * 0.0022, -1.25, 1.0);
    }

    const w = drive && input.forward();
    const back = drive && input.back();
    this.throttle += ((w ? 1 : 0) - this.throttle) * Math.min(1, dt * 6);
    let acc: number;
    if (w) acc = this.speed < 0 ? 8 : 3.0;
    else if (back) acc = this.speed > 0 ? -7 : -2;
    else {
      acc = -Math.sign(this.speed) * 1.8;
      if (Math.abs(this.speed) < 0.15) {
        this.speed = 0;
        acc = 0;
      }
    }
    this.speed = clamp(this.speed + acc * dt, -3, this.maxSpeed);
    let ns = this.s + this.speed * dt;
    let lurched = false;
    const stop = this.path.stopS;
    if (blocked && this.s <= stop + 0.01 && ns > stop) {
      ns = stop;
      this.speed = 0;
    }
    if (blocked && this.s >= stop - 0.08 && this.s <= stop + 0.5 && drive && input.forwardPressed()) {
      this.lurchV = 1.5;
      lurched = true;
    }
    if (ns < 0) {
      ns = 0;
      this.speed = 0;
    }
    if (ns > this.path.length - 2) {
      ns = this.path.length - 2;
      this.speed = 0;
    }
    this.s = ns;
    // frenando o parado: las luces de freno se encienden fuerte
    this.tail.intensity = back || Math.abs(this.speed) < 0.1 ? 14 : 5;

    // resorte del tironcito
    this.lurchV += (-70 * this.lurchX - 9 * this.lurchV) * dt;
    this.lurchX += this.lurchV * dt;

    this.place(dt);
    return lurched;
  }

  private place(dt: number) {
    if (this.parked) {
      this.yaw = this.parked.yaw;
      this.group.position.copy(this.parked.pos);
    } else {
      const p = this.path.pointAt(this.s);
      const t = this.path.tangentAt(this.s);
      const right = this.path.rightAt(this.s);
      this.yaw = Math.atan2(-t.x, -t.z);
      this.group.position.copy(p).addScaledVector(right, 1.35).addScaledVector(t, this.lurchX * 0.35);
    }

    // pozos en la tierra
    const dirt = this.s > this.path.asphaltEnd && !this.parked;
    const sp = Math.min(1, Math.abs(this.speed) / 6);
    this.bumpT += Math.abs(this.speed) * dt;
    const amp = (dirt ? 0.022 : 0.006) * sp;
    const bump = (Math.sin(this.bumpT * 2.3) * 0.6 + Math.sin(this.bumpT * 5.1 + 1.3) * 0.4) * amp;
    const idle = Math.sin(performance.now() * 0.045) * 0.0012; // motor en ralentí
    // con la goma reventada: cae la cola y el lado derecho (el crique lo levanta de ese lado)
    this.group.position.y += this.lift;
    this.rock = Math.max(0, this.rock - dt * 0.4);
    const rock = this.rock * Math.sin(performance.now() * 0.011) * 0.025;
    const tilt = this.flat * (1 - Math.min(1, this.lift / 0.08));
    this.group.rotation.set(-this.lurchX * 0.05 + tilt * 0.012 + rock * 0.3, this.yaw, bump * 0.8 - tilt * 0.055 + this.lift * 0.25 + rock);
    this.damage.value = this.parked ? 0 : this.flat;
    this.group.position.y -= 0.055 * tilt;
    this.windowPanes.forEach(({ mesh, top }, i) => {
      const open = THREE.MathUtils.damp(this.windowsOpen[i], Number(this.windowsDown[i]), 3.5, dt);
      this.windowsOpen[i] = open;
      mesh.position.y = top - 0.46 * open;
      mesh.visible = open < 0.96;
      this.windowSwitches[i].rotation.x = (this.windowsDown[i] ? 1 : -1) * 0.08;
    });
    this.doorOpen += (this.doorTarget - this.doorOpen) * Math.min(1, dt * 5);
    this.doorPivot.rotation.y = -1.1 * this.doorOpen;
    this.head.position.y = (this.modelLoaded ? 1.22 : 1.18) + bump + idle;

    // el volante gira solo con las curvas
    if (dt > 0) {
      let dy = this.yaw - this.prevYaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const target = clamp((dy / dt) * 3.5 * Math.sign(this.speed || 1), -2.6, 2.6);
      this.steer += (target - this.steer) * Math.min(1, dt * 5);
    }
    this.prevYaw = this.yaw;
    this.wheel.rotation.set(-0.35, 0, 0);
    this.wheel.rotateZ(this.steer);

    this.needle.rotation.z = 2.3 - (Math.abs(this.speed) / 10) * 2.6;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const sh = this.shake * this.shake * 0.02;
    this.head.rotation.set(this.lookPitch - this.lurchX * 0.25 + (Math.random() - 0.5) * sh, this.lookYaw + (Math.random() - 0.5) * sh, 0);
  }
}
