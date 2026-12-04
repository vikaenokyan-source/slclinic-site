import * as THREE from 'three';

/* Reads a colour token from :root and returns a THREE.Color (handles oklch via a canvas round-trip). */
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
export function token(name) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = '#000';
  probe.fillStyle = v;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}

/*
 * A net of moving light: two passes of domain warping over crossed sine fields,
 * whose zero-crossings become thin bright filaments. Each colour channel samples
 * a slightly shifted field, so the brightest seams split into a faint spectrum.
 */
export const causticGLSL = /* glsl */ `
  vec2 warpField(vec2 p, float t) {
    p += 0.55 * vec2(sin(p.y * 1.63 + t * 0.9), cos(p.x * 1.37 - t * 0.7));
    p += 0.28 * vec2(sin(p.y * 3.11 - t * 1.21), cos(p.x * 2.73 + t * 1.07));
    return p;
  }
  float filaments(vec2 p, float t) {
    vec2 q = warpField(p, t);
    q = warpField(q * 1.18 + 3.7, t * 1.13);
    float a = sin(q.x * 2.1) + sin(q.y * 2.3) + 0.8 * sin((q.x - q.y) * 1.45 + t * 0.3);
    float b = sin(q.x * 3.7 + 1.3) * sin(q.y * 3.3 - 0.7);
    float net = exp(-abs(a) * 5.5) + 0.55 * exp(-abs(b) * 9.0);
    return net;
  }
  vec3 causticRGB(vec2 p, float t, float split) {
    float r = filaments(p + vec2(split, 0.0), t);
    float g = filaments(p, t);
    float b = filaments(p - vec2(split, 0.0), t);
    return vec3(r, g, b);
  }
`;

export function causticMaterial({ paper, shade, shade2, light, mode = 'right', mask = null }) {
  return new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    transparent: mode === 'mask',
    uniforms: {
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uPaper: { value: paper },
      uShade: { value: shade },
      uShade2: { value: shade2 },
      uLight: { value: light },
      uFocus: { value: new THREE.Vector2(0.72, 0.5) },
      uMode: { value: mode === 'right' ? 0 : mode === 'top' ? 1 : mode === 'full' ? 2 : 3 },
      uMask: { value: mask },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime; uniform vec2 uRes; uniform vec2 uFocus; uniform int uMode;
      uniform vec3 uPaper, uShade, uShade2, uLight;
      uniform sampler2D uMask;
      ${causticGLSL}
      void main() {
        vec2 uv = vUv;
        float aspect = uRes.x / uRes.y;
        vec2 p = vec2(uv.x * aspect, uv.y) * 3.2;
        float t = uTime * 0.52;               /* a full pattern change in about 12 seconds */
        vec3 net = causticRGB(p, t, 0.035);
        float lum = dot(net, vec3(0.333));

        /* where the light lands: away from the text */
        float lit;
        if (uMode == 0) lit = smoothstep(0.34, 0.66, uv.x);
        else if (uMode == 1) lit = smoothstep(0.42, 0.78, uv.y);
        else lit = 1.0;

        /* soft pool of shade, deeper toward the focus */
        float d = distance(vec2(uv.x * aspect, uv.y), vec2(uFocus.x * aspect, uFocus.y));
        float pool = 1.0 - smoothstep(0.0, 1.25, d);
        vec3 ground = mix(uShade, uShade2, 0.35 * pool);
        vec3 col = ground;
        col = mix(col, uLight, clamp(lum * 1.15, 0.0, 1.0));
        /* spectral fringe on the brightest seams only */
        vec3 fringe = (net - lum) * 0.9;
        col += fringe * smoothstep(0.35, 0.9, lum);
        col = clamp(col, 0.0, 1.0);

        if (uMode == 3) {
          float m = texture2D(uMask, uv).r;
          gl_FragColor = vec4(col * m, m);
        } else {
          gl_FragColor = vec4(mix(uPaper, col, lit), 1.0);
        }
        #include <colorspace_fragment>
      }
    `,
  });
}

/* A standalone light field on a canvas (the booking band, the footer wordmark). */
export function mountCaustics(canvas, { mode = 'full', text = null, reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: mode === 'mask', powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (mode === 'mask') renderer.setClearColor(0x000000, 0);

  let maskTex = null, maskCanvas = null;
  if (mode === 'mask') {
    maskCanvas = document.createElement('canvas');
    maskTex = new THREE.CanvasTexture(maskCanvas);
    maskTex.colorSpace = THREE.NoColorSpace;
  }
  const mat = causticMaterial({
    paper: token('--color-paper'), shade: token('--color-shade'), shade2: token('--color-shade-2'), light: token('--color-light'),
    mode, mask: maskTex,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  const cam = new THREE.Camera();

  function drawMask(w, h) {
    if (!maskCanvas) return;
    const dpr = Math.min(window.devicePixelRatio, 1.5);
    maskCanvas.width = Math.round(w * dpr); maskCanvas.height = Math.round(h * dpr);
    const ctx = maskCanvas.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
    const font = getComputedStyle(document.documentElement).getPropertyValue('--font-display');
    let size = maskCanvas.height * 1.12;
    ctx.font = `300 ${size}px ${font}`;
    const measure = ctx.measureText(text).width;
    const max = maskCanvas.width * 0.96;
    if (measure > max) { size *= max / measure; ctx.font = `300 ${size}px ${font}`; }
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${-0.06 * size}px`;
    ctx.fillText(text, maskCanvas.width / 2, maskCanvas.height * 0.86);
    maskTex.needsUpdate = true;
  }

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    mat.uniforms.uRes.value.set(width, height);
    drawMask(width, height);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  let visible = false, raf = 0, start = performance.now();
  const frame = (now) => {
    mat.uniforms.uTime.value = (now - start) / 1000;
    renderer.render(scene, cam);
    if (visible && !reduced) raf = requestAnimationFrame(frame);
  };
  mat.uniforms.uTime.value = 4.0;
  renderer.render(scene, cam);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible && !reduced) raf = requestAnimationFrame(frame);
  }, { rootMargin: '100px' }).observe(canvas);

  return { renderer, redraw: resize };
}
