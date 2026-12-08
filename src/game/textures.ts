import * as THREE from 'three';

export function createRunwayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;

  // Multi-tone weathered asphalt base
  const baseGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  baseGrad.addColorStop(0, '#1f252f');
  baseGrad.addColorStop(0.5, '#272e3a');
  baseGrad.addColorStop(1, '#1f252f');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Fine mineral aggregate grain
  for (let i = 0; i < 20000; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const v = 26 + Math.floor(Math.random() * 32);
    ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 9})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle longitudinal paving seams & transverse expansion joints
  ctx.fillStyle = 'rgba(10, 14, 20, 0.25)';
  for (let x = 64; x < canvas.width; x += 64) {
    ctx.fillRect(x, 0, 1, canvas.height);
  }
  for (let y = 0; y < canvas.height; y += 128) {
    ctx.fillRect(0, y, canvas.width, 2);
  }

  // Realistic dual-gear rubber tire skid marks near both touchdown zones
  const drawSkids = (yStart: number, yEnd: number) => {
    const grad = ctx.createLinearGradient(0, yStart, 0, yEnd);
    grad.addColorStop(0, 'rgba(9, 11, 16, 0)');
    grad.addColorStop(0.25, 'rgba(9, 11, 16, 0.56)');
    grad.addColorStop(0.65, 'rgba(9, 11, 16, 0.42)');
    grad.addColorStop(1, 'rgba(9, 11, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(184, yStart, 46, yEnd - yStart);
    ctx.fillRect(282, yStart, 46, yEnd - yStart);

    // Subtle nosewheel center rubber streak
    ctx.fillStyle = 'rgba(9, 11, 16, 0.22)';
    ctx.fillRect(248, yStart + 60, 16, (yEnd - yStart) * 0.72);
  };
  drawSkids(1320, 1820);
  drawSkids(220, 680);

  // Yellow shoulder chevron warning stripes outside side lines
  ctx.fillStyle = 'rgba(245, 158, 11, 0.75)';
  ctx.fillRect(8, 16, 8, canvas.height - 32);
  ctx.fillRect(canvas.width - 16, 16, 8, canvas.height - 32);

  // Crisp white side stripes
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(24, 24, 14, canvas.height - 48);
  ctx.fillRect(canvas.width - 38, 24, 14, canvas.height - 48);

  // Threshold piano keys
  const drawThreshold = (yPos: number) => {
    ctx.fillStyle = '#f8fafc';
    const bars = 8;
    const totalW = canvas.width - 120;
    const step = totalW / bars;
    for (let i = 0; i < bars; i++) {
      ctx.fillRect(60 + i * step + 6, yPos, step - 12, 92);
    }
  };
  drawThreshold(canvas.height - 135);
  drawThreshold(42);

  // Touchdown zone aiming blocks
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(114, canvas.height - 430, 46, 136);
  ctx.fillRect(canvas.width - 160, canvas.height - 430, 46, 136);
  ctx.fillRect(114, 290, 46, 136);
  ctx.fillRect(canvas.width - 160, 290, 46, 136);

  // Distance-remaining touchdown bars
  for (let i = 0; i < 3; i++) {
    const yy = canvas.height - 590 - i * 165;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.fillRect(142, yy, 18, 64);
    ctx.fillRect(canvas.width - 160, yy, 18, 64);
  }

  // Golden ideal-touchdown target bar
  ctx.fillStyle = 'rgba(245, 158, 11, 0.92)';
  ctx.fillRect(172, canvas.height - 378, 168, 12);

  // Dashed white centerline
  ctx.fillStyle = '#f8fafc';
  for (let y = 190; y < canvas.height - 190; y += 96) {
    ctx.fillRect(canvas.width / 2 - 7, y, 14, 54);
  }

  // Runway designation "01"
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('01', canvas.width / 2, canvas.height - 168);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createWaterNormalTexture(maxAnisotropy: number): THREE.DataTexture {
  const size = 256;
  const heights = new Float32Array(size * size);

  // Seamless periodic multi-octave ocean wave heightfield
  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const h =
        Math.sin(u * 2 + v * 1) * 0.42 +
        Math.cos(u * 3 - v * 2) * 0.31 +
        Math.sin(u * 5 + v * 4 + 1.2) * 0.18 +
        Math.cos(u * 7 - v * 6 + 0.5) * 0.1 +
        Math.sin(u * 11 + v * 9) * 0.06;
      heights[y * size + x] = h;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;

      const dX = (heights[y * size + xNext] - heights[y * size + xPrev]) * strength;
      const dY = (heights[yNext * size + x] - heights[yPrev * size + x]) * strength;

      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(64, 64);
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createTerrainDetailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle organic rock/foliage micro-detail
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 195 + Math.floor(Math.random() * 58);
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 2));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createAircraftPanelBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  // Brushed aluminum grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 512; y += 2) {
    ctx.fillRect(0, y, 512, 1);
  }

  // Recessed panel seam lines
  ctx.strokeStyle = '#525252';
  ctx.lineWidth = 2;
  for (let p = 64; p < 512; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Subtle rivet rows near panel edges
  ctx.fillStyle = '#a3a3a3';
  for (let p = 64; p < 512; p += 64) {
    for (let r = 8; r < 512; r += 16) {
      ctx.fillRect(p + 5, r, 2, 2);
      ctx.fillRect(r, p + 5, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createPropellerBlurTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;

  // Radial swept blade motion blur
  for (let i = 0; i < 2; i++) {
    const baseAngle = i * Math.PI;
    for (let s = 0; s < 16; s++) {
      const a = baseAngle + (s - 8) * 0.05;
      const alpha = (1 - Math.abs(s - 8) / 9) * 0.24;
      ctx.strokeStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 116, cy + Math.sin(a) * 116);
      ctx.stroke();
    }
  }

  // Outer yellow safety tip blur ring
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.38)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(6, 12, 22, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 12, 22, 0.28)');
  grad.addColorStop(1, 'rgba(6, 12, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createParticleSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.65)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
