import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import * as THREE from 'three';

const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { Car } = await server.ssrLoadModule('/src/game/car.ts');

for (const [name, position, yaw] of [
  ['origen', [0, 0, 0], 0],
  ['trasladado', [42, 0, -37], 0],
  ['girado', [-14, 0, 85], 1.2],
]) {
  test(`la tapa conserva la posición del modelo con el auto ${name}`, () => {
    const car = Object.create(Car.prototype);
    car.group = new THREE.Group();
    car.group.position.fromArray(position);
    car.group.rotation.y = yaw;
    car.trunkLids = [];
    car.trunkAngle = 0;
    car.trunkTarget = 0;
    car.trunkSplit = { value: 0 };
    car.trunkPivot = new THREE.Group();
    car.trunkPivot.position.set(0.4, 0.98, 1.77);
    car.trunkPivot.userData.fallback = { visible: true };
    car.group.add(car.trunkPivot);

    const model = new THREE.Group();
    model.position.set(0.42, 0, 0.22);
    car.group.add(model);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    body.name = 'visut_primary_0';
    body.position.set(-0.02, 0.83, -0.2);
    body.rotation.x = -Math.PI / 2;
    model.add(body);
    car.group.updateMatrixWorld(true);

    car.addModelTrunk(model);
    car.group.updateMatrixWorld(true);
    const lid = car.trunkPivot.children[0];
    assert.ok(lid, 'debe existir una copia para la tapa');
    const samples = [new THREE.Vector3(), new THREE.Vector3(0.2, -0.3, 0.4)];
    for (const point of samples) {
      const difference = point.clone().applyMatrix4(body.matrixWorld).distanceTo(point.clone().applyMatrix4(lid.matrixWorld));
      assert.ok(difference < 1e-6, `tapa desalineada por ${difference} metros`);
    }
    assert.equal(lid.visible, false, 'no debe dibujarse una segunda tapa con el baúl cerrado');
    const before = lid.getWorldPosition(new THREE.Vector3());
    car.trunkTarget = 1;
    car.updateTrunk(1);
    assert.equal(lid.visible, true);
    assert.equal(car.trunkSplit.value, 1);
    car.group.updateMatrixWorld(true);
    assert.ok(before.distanceTo(lid.getWorldPosition(new THREE.Vector3())) > 0.1, 'la tapa debe girar alrededor de la bisagra');
    car.trunkTarget = 0;
    car.updateTrunk(2);
    assert.equal(lid.visible, false);
    assert.equal(car.trunkSplit.value, 0);
  });
}
