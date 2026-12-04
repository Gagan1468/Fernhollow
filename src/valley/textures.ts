import * as THREE from 'three';

function drawPetal(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  innerColor: string,
  outerColor: string,
  veinColor: string,
  notched = false
) {
  const grad = ctx.createRadialGradient(0, length * 0.15, 2, 0, length * 0.55, length);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.55, outerColor);
  grad.addColorStop(1, 'rgba(245, 239, 226, 0.08)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  if (notched) {
    ctx.bezierCurveTo(width * 0.8, length * 0.25, width * 0.95, length * 0.78, width * 0.22, length * 0.96);
    ctx.quadraticCurveTo(0, length * 0.84, -width * 0.22, length * 0.96);
    ctx.bezierCurveTo(-width * 0.95, length * 0.78, -width * 0.8, length * 0.25, 0, 0);
  } else {
    ctx.bezierCurveTo(width * 0.75, length * 0.22, width * 0.92, length * 0.72, 0, length);
    ctx.bezierCurveTo(-width * 0.92, length * 0.72, -width * 0.75, length * 0.22, 0, 0);
  }
  ctx.closePath();
  ctx.fill();

  // Delicate botanical veins
  ctx.strokeStyle = veinColor;
  ctx.lineWidth = 1.1;
  for (let v = -1; v <= 1; v++) {
    ctx.beginPath();
    ctx.moveTo(0, length * 0.08);
    ctx.quadraticCurveTo(v * width * 0.24, length * 0.45, v * width * 0.34, length * 0.78);
    ctx.stroke();
  }
}

function drawGlowingCenter(
  ctx: CanvasRenderingContext2D,
  radius: number,
  coreColor: string,
  haloColor: string,
  stamenCount: number
) {
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 2.4);
  halo.addColorStop(0, haloColor);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 244, 214, 0.75)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < stamenCount; i++) {
    const a = (i / stamenCount) * Math.PI * 2 + 0.17;
    const len = radius * (1.15 + ((i * 7) % 5) * 0.12);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();

    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * len, Math.sin(a) * len, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.6, 0, Math.PI * 2);
  ctx.fill();
}

export function createFlowerAtlasTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const cols = 4;
  const rows = 2;
  const cellSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellSize;
  canvas.height = rows * cellSize;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const speciesConfigs = [
    // 0: Wild Moonflower (cream & warm amber)
    { petals: 5, len: 92, wid: 54, inner: '#fff7e6', outer: 'rgba(245,235,212,0.86)', vein: 'rgba(218,184,126,0.28)', core: '#ffda85', halo: 'rgba(255,218,133,0.65)', notched: false, tilt: 0.92 },
    // 1: Night Hellebore (silvery lavender & ivory)
    { petals: 5, len: 88, wid: 58, inner: '#f3efff', outer: 'rgba(198,208,242,0.82)', vein: 'rgba(145,158,210,0.26)', core: '#e6f5c8', halo: 'rgba(205,230,255,0.58)', notched: false, tilt: 0.85 },
    // 2: Evening Primrose (soft gold & cream, notched)
    { petals: 4, len: 94, wid: 66, inner: '#fff9df', outer: 'rgba(242,216,150,0.84)', vein: 'rgba(212,175,98,0.26)', core: '#ffe999', halo: 'rgba(255,228,138,0.68)', notched: true, tilt: 0.95 },
    // 3: Blush Meadow Anemone (warm rose-cream)
    { petals: 6, len: 86, wid: 44, inner: '#fff3f0', outer: 'rgba(234,186,178,0.84)', vein: 'rgba(196,130,126,0.25)', core: '#ffd19c', halo: 'rgba(255,196,176,0.6)', notched: false, tilt: 0.88 },
    // 4: Starry Campion (8 slender star petals, cool moonlight)
    { petals: 8, len: 96, wid: 28, inner: '#f7fbff', outer: 'rgba(192,218,246,0.82)', vein: 'rgba(160,196,232,0.28)', core: '#fff1c2', halo: 'rgba(186,220,255,0.65)', notched: true, tilt: 1.0 },
    // 5: Woodland Bell (soft sage-cream)
    { petals: 6, len: 84, wid: 48, inner: '#f6faed', outer: 'rgba(206,224,182,0.82)', vein: 'rgba(146,174,122,0.26)', core: '#f6df98', halo: 'rgba(215,238,176,0.6)', notched: false, tilt: 0.82 },
    // 6: Meadow Cosmos (8 broad rounded petals, warm cream)
    { petals: 8, len: 90, wid: 36, inner: '#fffaf0', outer: 'rgba(240,224,198,0.85)', vein: 'rgba(204,178,144,0.25)', core: '#ffcb74', halo: 'rgba(255,212,135,0.68)', notched: false, tilt: 0.9 },
    // 7: Ghost Poppy (layered warm ivory & violet core)
    { petals: 4, len: 96, wid: 74, inner: '#fefcf7', outer: 'rgba(226,220,236,0.8)', vein: 'rgba(176,162,198,0.24)', core: '#f5d293', halo: 'rgba(224,205,255,0.56)', notched: false, tilt: 0.86 },
  ];

  speciesConfigs.forEach((cfg, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = col * cellSize + cellSize * 0.5;
    const cy = row * cellSize + cellSize * 0.5;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, cfg.tilt);

    // Subtle outer luminescence bloom
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 118);
    glow.addColorStop(0, 'rgba(245, 239, 226, 0.22)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.fill();

    for (let p = 0; p < cfg.petals; p++) {
      ctx.save();
      const angle = (p / cfg.petals) * Math.PI * 2 + (idx * 0.41);
      ctx.rotate(angle);
      drawPetal(ctx, cfg.len, cfg.wid, cfg.inner, cfg.outer, cfg.vein, cfg.notched);
      ctx.restore();
    }

    drawGlowingCenter(ctx, 13, cfg.core, cfg.halo, 10);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

export function createLeafAtlasTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const cols = 2;
  const rows = 2;
  const cellSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellSize;
  canvas.height = rows * cellSize;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Cell 0: Silver Fern Frond
  ctx.save();
  ctx.translate(128, 224);
  ctx.strokeStyle = 'rgba(84, 128, 96, 0.78)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(10, -98, -8, -192);
  ctx.stroke();
  for (let i = 0; i < 11; i++) {
    const t = (i + 1) / 12;
    const y = -t * 184;
    const x = Math.sin(t * Math.PI) * 6 - t * 6;
    const span = (1 - t * 0.72) * 56;
    for (const dir of [-1, 1]) {
      const grad = ctx.createLinearGradient(x, y, x + dir * span, y - 14);
      grad.addColorStop(0, 'rgba(40, 74, 54, 0.9)');
      grad.addColorStop(1, 'rgba(116, 158, 126, 0.65)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dir * span * 0.55, y - 18, x + dir * span, y - 6);
      ctx.quadraticCurveTo(x + dir * span * 0.45, y + 6, x, y);
      ctx.fill();
    }
  }
  ctx.restore();

  // Cell 1: Broad Arching Botanical Leaf
  ctx.save();
  ctx.translate(256 + 128, 226);
  const leafGrad = ctx.createLinearGradient(0, 0, 12, -190);
  leafGrad.addColorStop(0, 'rgba(26, 52, 38, 0.92)');
  leafGrad.addColorStop(0.6, 'rgba(66, 108, 82, 0.85)');
  leafGrad.addColorStop(1, 'rgba(148, 184, 152, 0.55)');
  ctx.fillStyle = leafGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(64, -46, 56, -138, 0, -196);
  ctx.bezierCurveTo(-56, -138, -64, -46, 0, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(170, 204, 168, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.quadraticCurveTo(4, -95, 0, -184);
  ctx.stroke();
  ctx.restore();

  // Cell 2: Meadow Grass Blades
  ctx.save();
  ctx.translate(128, 256 + 228);
  const blades = [
    { cx: -26, tipX: -54, tipY: -165, w: 12 },
    { cx: -6, tipX: 8, tipY: -195, w: 14 },
    { cx: 18, tipX: 52, tipY: -158, w: 11 },
  ];
  blades.forEach((b) => {
    const g = ctx.createLinearGradient(0, 0, b.tipX, b.tipY);
    g.addColorStop(0, 'rgba(24, 48, 36, 0.92)');
    g.addColorStop(1, 'rgba(130, 168, 134, 0.55)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-b.w * 0.5, 0);
    ctx.quadraticCurveTo(b.cx, b.tipY * 0.55, b.tipX, b.tipY);
    ctx.quadraticCurveTo(b.cx + b.w * 0.7, b.tipY * 0.5, b.w * 0.5, 0);
    ctx.fill();
  });
  ctx.restore();

  // Cell 3: Wood Sorrel Cluster
  ctx.save();
  ctx.translate(256 + 128, 256 + 132);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i / 3) * Math.PI * 2 - 0.3);
    const cg = ctx.createRadialGradient(0, -34, 4, 0, -48, 66);
    cg.addColorStop(0, 'rgba(110, 152, 118, 0.78)');
    cg.addColorStop(1, 'rgba(36, 66, 48, 0.85)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(44, -22, 54, -80, 0, -68);
    ctx.bezierCurveTo(-54, -80, -44, -22, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

export function createDustTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 250, 236, 1)');
  grad.addColorStop(0.28, 'rgba(245, 239, 226, 0.65)');
  grad.addColorStop(0.65, 'rgba(195, 214, 240, 0.16)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createLightRayTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const vert = ctx.createLinearGradient(0, 0, 0, h);
  vert.addColorStop(0, 'rgba(210, 224, 255, 0)');
  vert.addColorStop(0.28, 'rgba(220, 232, 255, 0.28)');
  vert.addColorStop(0.7, 'rgba(245, 239, 226, 0.12)');
  vert.addColorStop(1, 'rgba(245, 239, 226, 0)');

  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, w, h);

  // Soft horizontal feathering via destination-in mask
  ctx.globalCompositeOperation = 'destination-in';
  const horiz = ctx.createLinearGradient(0, 0, w, 0);
  horiz.addColorStop(0, 'rgba(0,0,0,0)');
  horiz.addColorStop(0.32, 'rgba(0,0,0,0.75)');
  horiz.addColorStop(0.5, 'rgba(0,0,0,1)');
  horiz.addColorStop(0.68, 'rgba(0,0,0,0.75)');
  horiz.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = horiz;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
