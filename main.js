import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';

const eyeHeight = 1.6;
const radius = 0.22;
const walkSpeed = 2.4;
const modelUrl = './public/apartamento.glb';
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9e1e6);
scene.add(new THREE.HemisphereLight(0xfff9f0, 0x9ca6ad, 2));
const daylight = new THREE.DirectionalLight(0xffffff, 1.5);
daylight.position.set(4, 8, 3);
scene.add(daylight);

const camera = new THREE.PerspectiveCamera(65, 1, 0.04, 100);
const panel = document.querySelector('#panel');
const enter = document.querySelector('#enter');
const status = document.querySelector('#status');
const renderer = new THREE.WebGLRenderer({ antialias: true });
document.querySelector('#viewer').append(renderer.domElement);
const controls = new PointerLockControls(camera, renderer.domElement);
const canvas = renderer.domElement;
const look = new THREE.Euler(0, 0, 0, 'YXZ');
const world = new Octree();
const player = new Capsule(new THREE.Vector3(), new THREE.Vector3(), radius);
const spawn = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const movement = new THREE.Vector3();
const correction = new THREE.Vector3();
const keys = new Set();
const movementKeys = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
]);
let verticalSpeed = 0;
let floorHeight;
let dragMode = false;

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

function placePlayer(ground) {
  player.start.copy(ground).y += radius + 0.015;
  player.end.copy(ground).y += eyeHeight;
  camera.position.copy(player.end);
}

function findSpawn(model) {
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const marker = model.getObjectByName('Spawn') ?? model.getObjectByName('Empty');
  const preferred = marker?.getWorldPosition(new THREE.Vector3()) ?? center;
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const candidates = [preferred, center];
  for (let x = bounds.min.x + 0.35; x < bounds.max.x; x += 0.5) {
    for (let z = bounds.min.z + 0.35; z < bounds.max.z; z += 0.5) {
      candidates.push(new THREE.Vector3(x, 0, z));
    }
  }
  for (const point of candidates) {
    ray.origin.set(point.x, bounds.min.y + 0.5, point.z);
    const floor = world.rayIntersect(ray);
    if (!floor) continue;
    placePlayer(floor.position);
    if (!world.capsuleIntersect(player)) return floor.position;
  }

  // El GLB original tiene paredes, pero no una superficie de suelo transitable.
  floorHeight = bounds.min.y + 0.01;
  const hallway = center.clone().add(new THREE.Vector3(0.6, 0, 0));
  for (const point of [hallway, center, ...candidates]) {
    const ground = new THREE.Vector3(point.x, floorHeight, point.z);
    placePlayer(ground);
    if (!world.capsuleIntersect(player)) return ground;
  }
  throw new Error('No se encontró un punto de partida sobre el suelo del modelo.');
}

enter.addEventListener('click', () => controls.lock());
controls.addEventListener('lock', () => {
  panel.hidden = true;
});
controls.addEventListener('unlock', () => {
  keys.clear();
  panel.hidden = false;
  enter.textContent = 'Continuar recorrido';
  enter.focus();
});
document.addEventListener('pointerlockerror', () => {
  if (enter.disabled || panel.hidden) return;
  dragMode = true;
  status.textContent = 'Arrastra el ratón para mirar y usa WASD o las flechas para caminar.';
  enter.textContent = 'Continuar recorrido';
});
canvas.addEventListener('pointermove', (event) => {
  if (!dragMode || event.buttons !== 1) return;
  look.setFromQuaternion(camera.quaternion);
  look.y -= event.movementX * 0.003;
  look.x = THREE.MathUtils.clamp(look.x - event.movementY * 0.003, -1.5, 1.5);
  camera.quaternion.setFromEuler(look);
});
window.addEventListener('blur', () => keys.clear());
window.addEventListener('keydown', (event) => {
  if (dragMode && event.code === 'Escape') {
    dragMode = false;
    keys.clear();
  }
  if ((!controls.isLocked && !dragMode) || !movementKeys.has(event.code)) return;
  event.preventDefault();
  keys.add(event.code);
});
window.addEventListener('keyup', (event) => keys.delete(event.code));

try {
  const { scene: apartment } = await new GLTFLoader().loadAsync(modelUrl);
  scene.add(apartment);
  world.fromGraphNode(apartment);
  spawn.copy(findSpawn(apartment));
  placePlayer(spawn);
  const center = new THREE.Box3().setFromObject(apartment).getCenter(new THREE.Vector3());
  if (floorHeight === undefined) {
    camera.lookAt(center.x, camera.position.y, center.z);
  }
  status.textContent = 'Haz clic para empezar.';
  enter.disabled = false;
} catch (error) {
  console.error(error);
  status.textContent = 'No se pudo preparar el recorrido. ' + error.message;
}

function movePlayer(delta) {
  const z = Number(keys.has('KeyW') || keys.has('ArrowUp'))
    - Number(keys.has('KeyS') || keys.has('ArrowDown'));
  const x = Number(keys.has('KeyD') || keys.has('ArrowRight'))
    - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  right.crossVectors(forward, camera.up).normalize();
  movement.copy(forward).multiplyScalar(z).addScaledVector(right, x);
  movement.normalize().multiplyScalar(walkSpeed * delta);
  verticalSpeed -= 9.81 * delta;
  movement.y = verticalSpeed * delta;
  player.translate(movement);

  const collision = world.capsuleIntersect(player);
  if (collision) {
    player.translate(correction.copy(collision.normal).multiplyScalar(collision.depth));
    if (collision.normal.y > 0.5 && verticalSpeed < 0) verticalSpeed = 0;
  }
  if (floorHeight !== undefined && player.start.y < floorHeight + radius) {
    correction.set(0, floorHeight + radius - player.start.y, 0);
    player.translate(correction);
    if (verticalSpeed < 0) verticalSpeed = 0;
  }
  if (player.start.y < spawn.y - 3) {
    verticalSpeed = 0;
    placePlayer(spawn);
  }
  camera.position.copy(player.end);
}

let previousTime = performance.now();
renderer.setAnimationLoop((time) => {
  const delta = Math.min(0.05, Math.max(0, (time - previousTime) / 1000));
  previousTime = time;
  if (controls.isLocked || dragMode) {
    for (let step = 0; step < 3; step++) movePlayer(delta / 3);
  }
  renderer.render(scene, camera);
});
