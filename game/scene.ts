import * as THREE from 'three';
import { C } from './palette';

export interface SceneKit {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Keep the shadow-casting sun centred on a point */
  followSun: (p: THREE.Vector3) => void;
  /** Drop to 1× pixel density; false if already there */
  lowerQuality: () => boolean;
  dispose: () => void;
}

export function createScene(canvas: HTMLCanvasElement): SceneKit {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // Phones and tablets: small screens, weaker GPUs. 1.5× density still looks sharp in this flat style.
  const touch = window.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.sky);
  scene.fog = new THREE.Fog(C.sky, 200, 430);

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.3, 1000);

  scene.add(new THREE.HemisphereLight(0xfff6e5, 0x4a7a8c, 1.5));

  const sun = new THREE.DirectionalLight(0xfff0d6, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  const sc = sun.shadow.camera;
  sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60;
  sc.near = 1; sc.far = 230;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const sunOffset = new THREE.Vector3(42, 78, 31);
  function followSun(p: THREE.Vector3) {
    sun.position.copy(p).add(sunOffset);
    sun.target.position.copy(p);
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  /** Drop to 1× pixel density (when frames are slow). Returns false if already there. */
  function lowerQuality(): boolean {
    if (renderer.getPixelRatio() <= 1) return false;
    renderer.setPixelRatio(1);
    renderer.setSize(window.innerWidth, window.innerHeight);
    return true;
  }

  function dispose() {
    window.removeEventListener('resize', onResize);
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    renderer.dispose();
  }

  return { renderer, scene, camera, followSun, lowerQuality, dispose };
}
