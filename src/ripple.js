import { Application, Assets, Sprite, Texture, DisplacementFilter } from 'pixi.js';

/* A ring map: concentric soft rings, used as a displacement texture. */
let ringTex = null;
function rings() {
  if (ringTex) return ringTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const dx = x - 128, dy = y - 128, d = Math.hypot(dx, dy) / 128;
      const fade = Math.max(0, 1 - d);
      const w = Math.sin(d * 22) * fade * fade;
      const i = (y * 256 + x) * 4;
      img.data[i] = 128 + (dx / 128) * w * 127;
      img.data[i + 1] = 128 + (dy / 128) * w * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ringTex = Texture.from(c);
  return ringTex;
}

/* Runs one ripple across the photo inside `fig`, from (u, v), then tears the canvas down. */
export async function ripple(fig, u, v) {
  const img = fig.querySelector('img');
  if (!img || !img.complete || !img.naturalWidth) return;
  const { width, height } = fig.getBoundingClientRect();
  const app = new Application();
  await app.init({ width, height, backgroundAlpha: 0, antialias: false, resolution: Math.min(window.devicePixelRatio, 1.5), autoDensity: true, preference: 'webgl' });
  const tex = await Assets.load({ src: img.currentSrc || img.src, loadParser: 'loadTextures' });
  const photo = new Sprite(tex);
  /* cover-fit, matching object-position 50% 30% and the hover zoom */
  const k = Math.max(width / tex.width, height / tex.height) * 1.06;
  photo.scale.set(k);
  photo.x = (width - tex.width * k) * 0.5;
  photo.y = (height - tex.height * k) * 0.3;

  const map = new Sprite(rings());
  map.anchor.set(0.5);
  map.position.set(u * width, v * height);
  map.scale.set(0.2);
  const filter = new DisplacementFilter({ sprite: map, scale: 40 });
  app.stage.addChild(photo, map);
  photo.filters = [filter];
  app.canvas.setAttribute('aria-hidden', 'true');
  fig.appendChild(app.canvas);

  const dur = 1100;
  const t0 = performance.now();
  await new Promise((resolve) => {
    app.ticker.add(() => {
      const p = Math.min(1, (performance.now() - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      map.scale.set(0.2 + e * 3.2);
      filter.scale.x = filter.scale.y = 46 * (1 - e);
      if (p >= 1) resolve();
    });
  });
  app.canvas.remove();
  app.destroy(true, { children: true, texture: false });
}
