// Three.js adapter for MATTER scenes. Browser only.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MatterScene } from '../engine/families/matter.ts';
import { mix } from '../engine/palettes.ts';

export interface MatterRendererOptions { canvas?: HTMLCanvasElement; pixelRatio?: number; shadows?: boolean }

export class MatterRenderer {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  mesh: THREE.Mesh | null = null;
  pivot = new THREE.Group();
  key: THREE.DirectionalLight;
  floor: THREE.Mesh;
  envTex!: THREE.Texture;
  current: MatterScene | null = null;
  contextLost = false;

  private buildEnvironment() {
    this.envTex?.dispose();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.envTex;
  }

  constructor(opts: MatterRendererOptions = {}) {
    const canvas = opts.canvas ?? document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(opts.pixelRatio ?? Math.min(2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = opts.shadows !== false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = true; });
    // The PMREM environment is a GPU render target, so it is rebuilt after a context restore.
    canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.buildEnvironment(); if (this.current) this.setScene(this.current); });
    this.buildEnvironment();
    this.scene.environmentIntensity = 0.55;

    this.key = new THREE.DirectionalLight(0xffffff, 2.4);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.camera.left = -3; this.key.shadow.camera.right = 3;
    this.key.shadow.camera.top = 3; this.key.shadow.camera.bottom = -3;
    this.key.shadow.radius = 6;
    this.key.shadow.bias = -0.0004;
    this.scene.add(this.key);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.35));
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.22 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    this.scene.add(this.pivot);
  }

  setScene(s: MatterScene) {
    this.current = s;
    if (this.mesh) {
      this.pivot.remove(this.mesh);
      this.mesh.geometry.dispose();
      (this.mesh.material as THREE.Material).dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(s.positions, 3));
    g.setIndex(new THREE.BufferAttribute(s.indices, 1));
    g.computeVertexNormals();
    // Vertex colour: base glaze mixed toward the pooled (darker) glaze in hollows
    const base = new THREE.Color(s.material.color), deep = new THREE.Color(s.material.pool);
    const col = new Float32Array(s.pool.length * 3);
    const c = new THREE.Color();
    for (let k = 0; k < s.pool.length; k++) {
      c.copy(base).lerp(deep, Math.min(1, s.pool[k] * 0.9));
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.MeshPhysicalMaterial({
      vertexColors: true, color: 0xffffff,
      roughness: s.material.roughness, metalness: s.material.metalness,
      clearcoat: s.material.clearcoat, clearcoatRoughness: 0.12,
      sheen: s.material.sheen, side: s.form === 'ribbon' ? THREE.DoubleSide : THREE.FrontSide, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.pivot.add(this.mesh);
    this.pivot.rotation.set(0, s.view.yaw, 0);
    this.mesh.position.y = -s.bounds.minY; // rest on the floor
    this.floor.position.y = 0;
    (this.floor.material as THREE.ShadowMaterial).opacity = s.dark ? 0.5 : 0.2;
    this.scene.background = new THREE.Color(s.ground);
    this.renderer.toneMappingExposure = s.dark ? 1.1 : 0.95;
    this.scene.environmentIntensity = s.material.metalness > 0.5 ? 0.9 : 0.5;
    const az = s.view.lightAz, el = s.view.lightEl;
    this.key.position.set(Math.cos(el) * Math.sin(az) * 6, Math.sin(el) * 6, Math.cos(el) * Math.cos(az) * 6);
    this.key.color = new THREE.Color(mix('#ffffff', s.dark ? '#ffd9a8' : '#fff4e6', 0.6));
  }

  /** Frame the object for an aspect ratio (w/h). */
  frame(aspect: number) {
    const s = this.current;
    if (!s) return;
    const height = s.bounds.maxY - s.bounds.minY;
    const cy = height * 0.5;
    const radius = Math.max(height * 0.5, s.bounds.maxR) * 1.05;
    this.camera.aspect = aspect;
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const fitH = (height * 0.5 * 1.12) / Math.tan(vfov / 2);
    const fitW = (s.bounds.maxR * 1.18) / (Math.tan(vfov / 2) * aspect);
    const dist = Math.max(fitH, fitW, radius * 1.6);
    const pitch = s.view.pitch;
    this.camera.position.set(0, cy + Math.sin(pitch) * dist, Math.cos(pitch) * dist);
    this.camera.lookAt(0, cy * 1.0, 0);
    this.camera.updateProjectionMatrix();
  }

  render(width: number, height: number, rotation = 0) {
    this.renderer.setSize(width, height, false);
    this.frame(width / height);
    this.pivot.rotation.y = (this.current?.view.yaw ?? 0) + rotation;
    this.renderer.render(this.scene, this.camera);
  }

  /** High-resolution output by tiling the view (works past the GPU's max canvas size). */
  renderTiled(width: number, height: number, tile = 1024): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = width; out.height = height;
    const ctx = out.getContext('2d')!;
    const pr = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(1);
    this.frame(width / height);
    for (let y = 0; y < height; y += tile) for (let x = 0; x < width; x += tile) {
      const tw = Math.min(tile, width - x), th = Math.min(tile, height - y);
      this.renderer.setSize(tw, th, false);
      this.camera.setViewOffset(width, height, x, y, tw, th);
      this.renderer.render(this.scene, this.camera);
      ctx.drawImage(this.renderer.domElement, x, y);
    }
    this.camera.clearViewOffset();
    this.renderer.setPixelRatio(pr);
    return out;
  }

  dispose() {
    if (this.mesh) { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
    this.floor.geometry.dispose(); (this.floor.material as THREE.Material).dispose();
    this.envTex.dispose();
    this.renderer.dispose();
  }
}
