import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { causticMaterial, token } from './caustics.js';

/* ---------- Geometry: a molar crown, an abutment and a threaded fixture ---------- */
function crownGeometry() {
  const g = new THREE.SphereGeometry(1, 160, 120);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const cusps = [[0.36, 0.34], [-0.36, 0.34], [0.36, -0.34], [-0.36, -0.34]];
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let { x, y, z } = v;
    if (y > 0) {
      let yy = y * 0.86;
      let bump = 0;
      for (const [cx, cz] of cusps) bump += 0.1 * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / 0.11);
      const top = sstep(0.25, 0.95, y);
      const fissure = -0.06 * (Math.exp(-(x * x) / 0.012) + Math.exp(-(z * z) / 0.014)) * sstep(0.6, 1.0, y);
      yy += (bump + fissure) * top;
      const bulge = 1 - 0.04 * y;
      x *= bulge; z *= bulge;
      y = yy;
    } else {
      const k = 1 - 0.46 * Math.pow(-y, 1.2);
      x *= k; z *= k;
      y *= 0.9;
    }
    p.setXYZ(i, x, y, z * 0.92);
  }
  g.computeVertexNormals();
  return g;
}

function abutmentGeometry() {
  const pts = [
    [0.0, 0.0], [0.27, 0.0], [0.3, 0.03], [0.41, 0.14], [0.42, 0.2], [0.36, 0.26],
    [0.3, 0.3], [0.24, 0.72], [0.21, 0.8], [0.0, 0.82],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, 96);
}

function fixtureGeometries() {
  const len = 1.9;
  const core = new THREE.LatheGeometry([
    [0.0, 0.0], [0.34, 0.0], [0.36, -0.06], [0.355, -0.2], [0.24, -len], [0.16, -len - 0.14], [0.0, -len - 0.18],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 96);
  const turns = 8.5;
  class Helix extends THREE.Curve {
    getPoint(t, target = new THREE.Vector3()) {
      const a = t * turns * Math.PI * 2;
      const y = -0.22 - t * (len - 0.3);
      const r = THREE.MathUtils.lerp(0.34, 0.23, t);
      return target.set(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  const thread = new THREE.TubeGeometry(new Helix(), 900, 0.045, 10, false);
  return { core, thread };
}

/* ---------- The stage ---------- */
export function mountStage(canvas, { reduced }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  /* light on the ground, as a far plane the glass can refract */
  const groundMat = causticMaterial({
    paper: token('--color-paper'), shade: token('--color-shade'), shade2: token('--color-shade-2'), light: token('--color-light'),
    mode: 'right',
  });
  groundMat.toneMapped = false;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), groundMat);
  ground.frustumCulled = false;
  ground.renderOrder = -1;
  scene.add(ground);

  const accent = token('--color-shade-2');
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.06, transmission: 1, thickness: 1.4, ior: 1.52,
    dispersion: 4, iridescence: 0.35, iridescenceIOR: 1.3, clearcoat: 1, clearcoatRoughness: 0.04,
    attenuationColor: token('--color-light'), attenuationDistance: 4, envMapIntensity: 1.1, specularIntensity: 1,
  });
  const fixtureGlass = glass.clone();
  fixtureGlass.attenuationColor = accent;
  fixtureGlass.attenuationDistance = 0.7;
  fixtureGlass.thickness = 0.8;
  const titanium = new THREE.MeshPhysicalMaterial({ color: token('--color-paper-3'), metalness: 1, roughness: 0.16, clearcoat: 0.6, envMapIntensity: 1.25 });

  const implant = new THREE.Group();
  const crown = new THREE.Mesh(crownGeometry(), glass);
  crown.scale.setScalar(0.86);
  const abutment = new THREE.Mesh(abutmentGeometry(), titanium);
  const { core, thread } = fixtureGeometries();
  const fixture = new THREE.Group();
  fixture.add(new THREE.Mesh(core, fixtureGlass), new THREE.Mesh(thread, fixtureGlass));
  implant.add(crown, abutment, fixture);
  /* assembled positions */
  const base = { crown: 0.5 + 0.9 * 0.86 - 0.12, abut: 0, fix: 0 };
  crown.position.y = base.crown;
  const pivot = new THREE.Group();
  pivot.add(implant);
  implant.position.y = 0.25;
  scene.add(pivot);

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-4, 6, 5);
  scene.add(key, new THREE.AmbientLight(0xffffff, 0.35));

  /* scroll-driven state, written by GSAP */
  const state = { explode: 0, crownLift: 0, abutLift: 0, fixDrop: 0, fixSpin: 0, center: 0, intro: reduced ? 1 : 0 };

  let layout = { x: 0, y: 0, scale: 1, mobile: false };
  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    groundMat.uniforms.uRes.value.set(width, height);
    const mobile = width < 992;
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const visW = visH * camera.aspect;
    layout = mobile
      ? { x: 0, y: visH * 0.25, scale: Math.min(0.5, (visH * 0.36) / 4), mobile }
      : { x: visW * 0.24, y: 0, scale: Math.min(1, (visH * 0.66) / 4), mobile };
    groundMat.uniforms.uMode.value = mobile ? 1 : 0;
    groundMat.uniforms.uFocus.value.set(mobile ? 0.5 : 0.74, mobile ? 0.76 : 0.5);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  /* pointer tilt, eased */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!reduced && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    window.addEventListener('pointermove', (e) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  const clock = new THREE.Clock();
  let visible = true, raf = 0;
  function render() {
    const t = clock.getElapsedTime();
    groundMat.uniforms.uTime.value = t;
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;

    const s = state;
    const cx = THREE.MathUtils.lerp(layout.x, layout.mobile ? 0 : layout.x * 0.92, s.center);
    pivot.position.set(cx, layout.y + (1 - s.intro) * -0.6, 0);
    const sc = layout.scale * (1 - 0.3 * s.explode) * (0.9 + 0.1 * s.intro);
    pivot.scale.setScalar(sc);
    pivot.rotation.set(0.18 + pointer.y * 0.18, reduced ? -0.5 : t * 0.32 + pointer.x * 0.5, -0.12 + pointer.x * -0.06);

    crown.position.y = base.crown + s.crownLift * 1.0;
    crown.rotation.y = s.crownLift * 0.6;
    abutment.position.y = base.abut + s.abutLift * 0.55;
    fixture.position.y = base.fix - s.fixDrop * 0.7;
    fixture.rotation.y = s.fixSpin * Math.PI * 4;
    implant.position.y = 0.25 + (s.fixDrop * 0.3 - s.crownLift * 0.35);

    renderer.render(scene, camera);
  }
  function loop() { render(); if (visible && !reduced) raf = requestAnimationFrame(loop); }
  loop();
  if (reduced) { window.addEventListener('resize', () => requestAnimationFrame(render)); }

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible && !reduced) raf = requestAnimationFrame(loop);
  }).observe(canvas);

  return { state, render };
}
