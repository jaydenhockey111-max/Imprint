// Three.js adapter for MATTER scenes. Browser only.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MatterScene } from '../engine/families/matter.ts';
import { mix } from '../engine/palettes.ts';

export interface MatterRendererOptions { canvas?: HTMLCanvasElement; pixelRatio?: number; shadows?: boolean; /** Leave the background transparent; the caller paints the backdrop (tiled exports). */ transparent?: boolean }

export class MatterRenderer {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  mesh: THREE.Mesh | null = null;
  pivot = new THREE.Group();
  key: THREE.DirectionalLight;
  rim!: THREE.DirectionalLight;
  sphere = new THREE.Sphere();
  backdrop: THREE.CanvasTexture | null = null;
  floor: THREE.Mesh;
  envTex!: THREE.Texture;
  current: MatterScene | null = null;
  contextLost = false;
  transparent = false;

  private buildEnvironment() {
    this.envTex?.dispose();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.envTex;
  }

  constructor(opts: MatterRendererOptions = {}) {
    const canvas = opts.canvas ?? document.createElement('canvas');
    this.transparent = !!opts.transparent;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: this.transparent, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (this.transparent) this.renderer.setClearColor(0x000000, 0);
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
    this.key.shadow.radius = 14;
    this.key.shadow.blurSamples = 24;
    this.key.shadow.bias = -0.0004;
    this.scene.add(this.key);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.35));
    // rim light from behind: separates the silhouette from the backdrop
    this.rim = new THREE.DirectionalLight(0xffffff, 1.4);
    this.scene.add(this.rim);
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
    // centre the object over the floor origin so framing is symmetric under any rotation
    g.computeBoundingSphere();
    const bs = g.boundingSphere!;
    this.mesh.position.set(-bs.center.x, -s.bounds.minY, -bs.center.z);
    this.sphere.set(new THREE.Vector3(0, bs.center.y - s.bounds.minY, 0), Math.hypot(bs.radius, 0));
    this.floor.position.y = 0;
    (this.floor.material as THREE.ShadowMaterial).opacity = s.dark ? 0.5 : 0.2;
    // studio sweep: the ground colour with a soft pool of light behind the object
    this.backdrop?.dispose();
    const bc = document.createElement('canvas'); bc.width = 512; bc.height = 512;
    const bx = bc.getContext('2d')!;
    const gr = bx.createRadialGradient(256, 210, 10, 256, 260, 380);
    gr.addColorStop(0, mix(s.ground, s.dark ? '#ffffff' : '#ffffff', s.dark ? 0.1 : 0.35));
    gr.addColorStop(0.55, s.ground);
    gr.addColorStop(1, mix(s.ground, '#000000', s.dark ? 0.35 : 0.1));
    bx.fillStyle = gr; bx.fillRect(0, 0, 512, 512);
    this.backdrop = new THREE.CanvasTexture(bc);
    this.backdrop.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = this.transparent ? null : this.backdrop;
    this.renderer.toneMappingExposure = s.dark ? 1.1 : 0.95;
    this.scene.environmentIntensity = s.material.metalness > 0.5 ? 0.9 : 0.5;
    const az = s.view.lightAz, el = s.view.lightEl;
    this.key.position.set(Math.cos(el) * Math.sin(az) * 6, Math.sin(el) * 6, Math.cos(el) * Math.cos(az) * 6);
    this.key.color = new THREE.Color(mix('#ffffff', s.dark ? '#ffd9a8' : '#fff4e6', 0.6));
    this.rim.position.set(-Math.sin(az) * 5, 2.5, -Math.cos(az) * 5);
    this.rim.color = new THREE.Color(s.dark ? '#b8c8ff' : '#ffffff');
    this.rim.intensity = s.dark ? 2.2 : 1.1;
    (this.floor.material as THREE.ShadowMaterial).opacity = s.dark ? 0.45 : 0.14;
  }

  /** Frame the object for an aspect ratio (w/h). */
  frame(aspect: number) {
    const s = this.current;
    if (!s) return;
    // fit the bounding sphere into the narrower field of view, with a gallery margin
    const cy = this.sphere.center.y;
    const r = this.sphere.radius;
    this.camera.aspect = aspect;
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const dist = (r * 0.92) / Math.sin(Math.min(vfov, hfov) / 2);
    const pitch = s.view.pitch;
    this.camera.position.set(0, cy + Math.sin(pitch) * dist, Math.cos(pitch) * dist);
    this.camera.lookAt(0, cy * 0.92, 0);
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
