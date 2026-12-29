import * as THREE from 'three';
import { ObstacleObject, Vec3D, WeatherCondition } from '../types/simulation';
import { cloneAssetOrFallback, extractInstancedParts, getCachedAssetTemplate } from './AssetPipeline';

// Deterministic PRNG so forests, grass tufts, boulders, and lamps never jump on GLB/PROC toggle
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast tileable 64x64 noise grain pattern (replaces 48,000-iteration fillRect main-thread stalls)
function createGrainPattern(
  ctx: CanvasRenderingContext2D,
  baseR: number,
  baseG: number,
  baseB: number,
  variance: number,
  seed: number,
): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 64;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const img = tctx.createImageData(64, 64);
  const rand = mulberry32(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const delta = (rand() - 0.5) * variance;
    img.data[i] = Math.max(0, Math.min(255, Math.round(baseR + delta)));
    img.data[i + 1] = Math.max(0, Math.min(255, Math.round(baseG + delta)));
    img.data[i + 2] = Math.max(0, Math.min(255, Math.round(baseB + delta)));
    img.data[i + 3] = 255;
  }
  tctx.putImageData(img, 0, 0);
  return ctx.createPattern(tile, 'repeat');
}

function finalizeCanvasTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  clamp = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

// Fast, anti-aliased procedural terrain textures (1024x1024 max, zero main-thread stutter, smooth grass)
function createProceduralTerrainTexture(type: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');

  if (type === 'mountain' || type === 'VAL-B9') {
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const grain = createGrainPattern(ctx, 40, 52, 43, 24, 901);
    ctx.fillStyle = grain || '#28342b';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(110, 165, 130, 0.22)';
    ctx.lineWidth = 1.4;
    for (let r = 45; r <= 245; r += 34) {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    return finalizeCanvasTexture(canvas, 8, 8, true, false);
  }

  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const toPx = (wc: number) => 512 + wc * (1024 / 1600);
  const toSpan = (w: number) => w * (1024 / 1600);

  if (type === 'industrial' || type === 'IND-TF3') {
    const grain = createGrainPattern(ctx, 28, 35, 46, 16, 303);
    ctx.fillStyle = grain || '#1c232e';
    ctx.fillRect(0, 0, 1024, 1024);

    const concretePads = [
      { x: 160, z: -140, w: 320, d: 230 },
      { x: -180, z: -120, w: 180, d: 180 },
      { x: -30, z: 100, w: 380, d: 180 },
      { x: 0, z: 20, w: 100, d: 80 },
      { x: -60, z: -20, w: 70, d: 65 },
    ];
    concretePads.forEach((pad) => {
      const px = toPx(pad.x - pad.w / 2);
      const pz = toPx(pad.z - pad.d / 2);
      const pw = toSpan(pad.w);
      const pd = toSpan(pad.d);
      ctx.fillStyle = '#253042';
      ctx.fillRect(px, pz, pw, pd);
      ctx.strokeStyle = '#33435b';
      ctx.lineWidth = 1;
      for (let ix = px; ix <= px + pw; ix += 24) {
        ctx.beginPath(); ctx.moveTo(ix, pz); ctx.lineTo(ix, pz + pd); ctx.stroke();
      }
      for (let iz = pz; iz <= pz + pd; iz += 24) {
        ctx.beginPath(); ctx.moveTo(px, iz); ctx.lineTo(px + pw, iz); ctx.stroke();
      }
      ctx.strokeStyle = '#526580';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px, pz, pw, pd);
    });

    const roads = [
      { x1: 0, z1: -720, x2: 0, z2: 720, width: 28 },
      { x1: -340, z1: -140, x2: 340, z2: -140, width: 22 },
      { x1: -340, z1: 50, x2: 340, z2: 50, width: 22 },
      { x1: -340, z1: 200, x2: 340, z2: 200, width: 22 },
      { x1: 160, z1: -255, x2: 160, z2: -25, width: 18 },
      { x1: 320, z1: -255, x2: 320, z2: -25, width: 18 },
    ];
    roads.forEach((r) => {
      ctx.fillStyle = '#18202c';
      if (r.x1 === r.x2) {
        const rx = toPx(r.x1) - toSpan(r.width) / 2;
        const rz1 = toPx(Math.min(r.z1, r.z2));
        const rlen = toSpan(Math.abs(r.z2 - r.z1));
        ctx.fillRect(rx, rz1, toSpan(r.width), rlen);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([7, 9]);
        ctx.beginPath();
        ctx.moveTo(toPx(r.x1), rz1); ctx.lineTo(toPx(r.x1), rz1 + rlen);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const rz = toPx(r.z1) - toSpan(r.width) / 2;
        const rx1 = toPx(Math.min(r.x1, r.x2));
        const rlen = toSpan(Math.abs(r.x2 - r.x1));
        ctx.fillRect(rx1, rz, rlen, toSpan(r.width));
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([7, 9]);
        ctx.beginPath();
        ctx.moveTo(rx1, toPx(r.z1)); ctx.lineTo(rx1 + rlen, toPx(r.z1));
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });

    // Chevron hazard strips are rendered as crisp tiled 3D decals in buildEnvironment so they stay sharp up close
    return finalizeCanvasTexture(canvas, 1, 1, true, true);
  }

  if (type === 'marine' || type === 'MAR-16') {
    const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
    grad.addColorStop(0, '#071d33');
    grad.addColorStop(0.5, '#0c3154');
    grad.addColorStop(1, '#06192b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);

    ctx.strokeStyle = 'rgba(103, 202, 255, 0.16)';
    ctx.lineWidth = 1.2;
    for (let y = 0; y < 1024; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 24) {
        const wave = Math.sin((x + y * 1.4) * 0.05) * 4 + Math.cos((x * 0.9 - y) * 0.03) * 2.5;
        ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(34, 197, 94, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(toPx(70), toPx(-750)); ctx.lineTo(toPx(70), toPx(-180)); ctx.lineTo(toPx(45), toPx(-45));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.beginPath();
    ctx.moveTo(toPx(-70), toPx(-750)); ctx.lineTo(toPx(-70), toPx(-180)); ctx.lineTo(toPx(-45), toPx(-45));
    ctx.stroke();
    ctx.setLineDash([]);

    const rigPx = toPx(0);
    const rigPz = toPx(0);
    const splashGrad = ctx.createRadialGradient(rigPx, rigPz, 10, rigPx, rigPz, 46);
    splashGrad.addColorStop(0, 'rgba(255,255,255,0.42)');
    splashGrad.addColorStop(0.5, 'rgba(186,230,253,0.22)');
    splashGrad.addColorStop(1, 'rgba(12,49,84,0)');
    ctx.fillStyle = splashGrad;
    ctx.beginPath(); ctx.arc(rigPx, rigPz, 46, 0, Math.PI * 2); ctx.fill();

    const vPx = toPx(130);
    const vPz = toPx(-60);
    const wakeGrad = ctx.createLinearGradient(vPx, vPz, vPx, vPz + 78);
    wakeGrad.addColorStop(0, 'rgba(255,255,255,0.5)');
    wakeGrad.addColorStop(1, 'rgba(12,49,84,0)');
    ctx.fillStyle = wakeGrad;
    ctx.beginPath();
    ctx.moveTo(vPx - 6, vPz); ctx.lineTo(vPx - 18, vPz + 78); ctx.lineTo(vPx + 18, vPz + 78); ctx.lineTo(vPx + 6, vPz);
    ctx.closePath(); ctx.fill();

    ctx.strokeStyle = 'rgba(90, 198, 255, 0.25)';
    ctx.lineWidth = 1;
    [60, 120, 190].forEach((r) => {
      ctx.beginPath(); ctx.arc(rigPx, rigPz, r, 0, Math.PI * 2); ctx.stroke();
    });

    return finalizeCanvasTexture(canvas, 1, 1, true, true);
  }

  if (type === 'tactical' || type === 'BENCH-01') {
    const grain = createGrainPattern(ctx, 27, 34, 44, 14, 505);
    ctx.fillStyle = grain || '#1b222c';
    ctx.fillRect(0, 0, 1024, 1024);

    const rwyX = toPx(-600);
    const rwyZ = toPx(-26);
    const rwyW = toSpan(1200);
    const rwyH = toSpan(52);
    ctx.fillStyle = '#202836';
    ctx.fillRect(rwyX, rwyZ, rwyW, rwyH);

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rwyX, rwyZ + 2); ctx.lineTo(rwyX + rwyW, rwyZ + 2);
    ctx.moveTo(rwyX, rwyZ + rwyH - 2); ctx.lineTo(rwyX + rwyW, rwyZ + rwyH - 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    const keyLen = toSpan(30);
    for (let k = 0; k < 12; k++) {
      const ky = rwyZ + 4 + k * ((rwyH - 8) / 12);
      ctx.fillRect(rwyX + toSpan(14), ky, keyLen, 1.5);
      ctx.fillRect(rwyX + rwyW - toSpan(14) - keyLen, ky, keyLen, 1.5);
    }

    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('09', rwyX + toSpan(75), toPx(0));
    ctx.fillText('27', rwyX + rwyW - toSpan(75), toPx(0));

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(rwyX + toSpan(100), toPx(0)); ctx.lineTo(rwyX + rwyW - toSpan(100), toPx(0));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#f8fafc';
    const aimW = toSpan(42);
    const aimH = toSpan(8);
    ctx.fillRect(toPx(-420), toPx(-12), aimW, aimH);
    ctx.fillRect(toPx(-420), toPx(4), aimW, aimH);
    ctx.fillRect(toPx(420) - aimW, toPx(-12), aimW, aimH);
    ctx.fillRect(toPx(420) - aimW, toPx(4), aimW, aimH);

    // Taxiway & turnoffs
    ctx.fillStyle = '#1d2432';
    ctx.fillRect(toPx(-550), toPx(-93), toSpan(1100), toSpan(26));
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(toPx(-550), toPx(-80)); ctx.lineTo(toPx(550), toPx(-80)); ctx.stroke();

    [-220, 0, 220].forEach((tx) => {
      ctx.fillStyle = '#1d2432';
      ctx.fillRect(toPx(tx - 12), toPx(-80), toSpan(24), toSpan(54));
      ctx.strokeStyle = '#eab308';
      ctx.beginPath(); ctx.moveTo(toPx(tx), toPx(-80)); ctx.lineTo(toPx(tx), toPx(-26)); ctx.stroke();
    });

    ctx.fillStyle = '#232c3d';
    ctx.fillRect(toPx(-220), toPx(-220), toSpan(140), toSpan(140));

    [-90, -30, 30, 90].forEach((px, idx) => {
      const cx = toPx(px);
      const cy = toPx(75);
      const r = toSpan(16);
      ctx.fillStyle = '#263042';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const ang = (Math.PI / 3) * s;
        const hx = cx + r * Math.cos(ang);
        const hy = cy + r * Math.sin(ang);
        if (s === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.fillText(`PAD 0${idx + 1}`, cx, cy);
    });

    ctx.strokeStyle = 'rgba(81, 222, 163, 0.28)';
    ctx.lineWidth = 1;
    [100, 250, 450].forEach((rng) => {
      ctx.beginPath(); ctx.arc(toPx(0), toPx(0), toSpan(rng), 0, Math.PI * 2); ctx.stroke();
    });

    return finalizeCanvasTexture(canvas, 1, 1, true, true);
  }

  // GRID-07 (Urban City): Crisp roads, concrete sidewalks, smooth mowed Central Park lawn (zero pixelated squares!)
  const grain = createGrainPattern(ctx, 26, 35, 48, 14, 707);
  ctx.fillStyle = grain || '#1a2330';
  ctx.fillRect(0, 0, 1024, 1024);

  const streetWidthPx = 28 * (1024 / 1600);
  const sidewalkWidthPx = 6 * (1024 / 1600);
  const avenues = [-380, -200, -50, 130, 310, 470];
  const streets = [-390, -220, -60, 110, 270, 420];

  // Sidewalks
  ctx.fillStyle = '#334254';
  avenues.forEach((ax) => {
    const px = toPx(ax);
    ctx.fillRect(px - streetWidthPx / 2 - sidewalkWidthPx, 0, streetWidthPx + sidewalkWidthPx * 2, 1024);
  });
  streets.forEach((sz) => {
    const pz = toPx(sz);
    ctx.fillRect(0, pz - streetWidthPx / 2 - sidewalkWidthPx, 1024, streetWidthPx + sidewalkWidthPx * 2);
  });

  // Asphalt roadways
  ctx.fillStyle = '#1b2431';
  avenues.forEach((ax) => {
    const px = toPx(ax);
    ctx.fillRect(px - streetWidthPx / 2, 0, streetWidthPx, 1024);
  });
  streets.forEach((sz) => {
    const pz = toPx(sz);
    ctx.fillRect(0, pz - streetWidthPx / 2, 1024, streetWidthPx);
  });

  // Double yellow centerlines
  ctx.strokeStyle = '#e5a93c';
  ctx.lineWidth = 1.0;
  avenues.forEach((ax) => {
    const px = toPx(ax);
    ctx.beginPath();
    ctx.moveTo(px - 1, 0); ctx.lineTo(px - 1, 1024);
    ctx.moveTo(px + 1, 0); ctx.lineTo(px + 1, 1024);
    ctx.stroke();
  });
  streets.forEach((sz) => {
    const pz = toPx(sz);
    ctx.beginPath();
    ctx.moveTo(0, pz - 1); ctx.lineTo(1024, pz - 1);
    ctx.moveTo(0, pz + 1); ctx.lineTo(1024, pz + 1);
    ctx.stroke();
  });

  // Subtle dashed lane dividers
  ctx.strokeStyle = 'rgba(234, 241, 248, 0.42)';
  ctx.lineWidth = 0.85;
  ctx.setLineDash([5, 7]);
  avenues.forEach((ax) => {
    const px = toPx(ax);
    ctx.beginPath();
    ctx.moveTo(px - streetWidthPx / 4, 0); ctx.lineTo(px - streetWidthPx / 4, 1024);
    ctx.moveTo(px + streetWidthPx / 4, 0); ctx.lineTo(px + streetWidthPx / 4, 1024);
    ctx.stroke();
  });
  streets.forEach((sz) => {
    const pz = toPx(sz);
    ctx.beginPath();
    ctx.moveTo(0, pz - streetWidthPx / 4); ctx.lineTo(1024, pz - streetWidthPx / 4);
    ctx.moveTo(0, pz + streetWidthPx / 4); ctx.lineTo(1024, pz + streetWidthPx / 4);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Clean crosswalks
  ctx.fillStyle = '#dce6f2';
  avenues.forEach((ax) => {
    const px = toPx(ax);
    streets.forEach((sz) => {
      const pz = toPx(sz);
      const dist = streetWidthPx / 2 + sidewalkWidthPx / 2;
      for (let sx = px - streetWidthPx / 2 + 2; sx < px + streetWidthPx / 2 - 2; sx += 4) {
        ctx.fillRect(sx, pz - dist - 1.5, 2, 3.5);
        ctx.fillRect(sx, pz + dist - 2, 2, 3.5);
      }
      for (let szOff = pz - streetWidthPx / 2 + 2; szOff < pz + streetWidthPx / 2 - 2; szOff += 4) {
        ctx.fillRect(px - dist - 1.5, szOff, 3.5, 2);
        ctx.fillRect(px + dist - 2, szOff, 3.5, 2);
      }
    });
  });

  // Central Park (X: -25..105, Z: -35..85) — smooth layered emerald turf + mowed lawn stripes!
  const parkMinX = toPx(-25);
  const parkMaxX = toPx(105);
  const parkMinZ = toPx(-35);
  const parkMaxZ = toPx(85);
  const parkW = parkMaxX - parkMinX;
  const parkH = parkMaxZ - parkMinZ;
  const parkCX = (parkMinX + parkMaxX) / 2;
  const parkCZ = (parkMinZ + parkMaxZ) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(parkMinX, parkMinZ, parkW, parkH);
  ctx.clip();

  const lawnGrad = ctx.createLinearGradient(parkMinX, parkMinZ, parkMaxX, parkMaxZ);
  lawnGrad.addColorStop(0, '#1f5431');
  lawnGrad.addColorStop(0.5, '#296b3d');
  lawnGrad.addColorStop(1, '#1c4d2d');
  ctx.fillStyle = lawnGrad;
  ctx.fillRect(parkMinX, parkMinZ, parkW, parkH);

  // Diagonal soft mowed lawn stripes (zero pixel-shimmer!)
  ctx.save();
  ctx.translate(parkCX, parkCZ);
  ctx.rotate(Math.PI / 4);
  for (let s = -parkW; s < parkW; s += 8) {
    ctx.fillStyle = Math.floor(s / 8) % 2 === 0 ? 'rgba(120, 210, 145, 0.08)' : 'rgba(10, 35, 18, 0.09)';
    ctx.fillRect(s, -parkH, 4, parkH * 2);
  }
  ctx.restore();

  // Organic radial turf shading
  const turfGlow = ctx.createRadialGradient(parkCX, parkCZ, 8, parkCX, parkCZ, parkW * 0.55);
  turfGlow.addColorStop(0, 'rgba(92, 185, 118, 0.18)');
  turfGlow.addColorStop(1, 'rgba(14, 42, 24, 0.18)');
  ctx.fillStyle = turfGlow;
  ctx.fillRect(parkMinX, parkMinZ, parkW, parkH);

  // Crisp park perimeter border & diagonal walkways
  ctx.strokeStyle = '#6f7e90';
  ctx.lineWidth = 3;
  ctx.strokeRect(parkMinX + 2, parkMinZ + 2, parkW - 4, parkH - 4);
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(parkMinX + 2, parkMinZ + 2); ctx.lineTo(parkMaxX - 2, parkMaxZ - 2);
  ctx.moveTo(parkMinX + 2, parkMaxZ - 2); ctx.lineTo(parkMaxX - 2, parkMinZ + 2);
  ctx.stroke();

  // Clean stone plaza apron under 3D fountain
  ctx.fillStyle = '#536172';
  ctx.beginPath();
  ctx.arc(parkCX, parkCZ, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8b99ab';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.restore();

  return finalizeCanvasTexture(canvas, 1, 1, true, true);
}

function createProceduralTerrainRoughnessMap(type: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const toPx = (wc: number) => 256 + wc * (512 / 1600);
  const toSpan = (w: number) => w * (512 / 1600);

  if (type === 'mountain' || type === 'VAL-B9') {
    ctx.fillStyle = '#c4c4c4';
    ctx.fillRect(0, 0, 512, 512);
    return finalizeCanvasTexture(canvas, 8, 8, false, false);
  }
  if (type === 'marine' || type === 'MAR-16') {
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#8a8a8a';
    ctx.beginPath(); ctx.arc(toPx(0), toPx(0), 22, 0, Math.PI * 2); ctx.fill();
    return finalizeCanvasTexture(canvas, 1, 1, false, true);
  }
  if (type === 'industrial' || type === 'IND-TF3') {
    ctx.fillStyle = '#b4b4b4';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#484848';
    ctx.fillRect(toPx(-14), toPx(-720), toSpan(28), toSpan(1440));
    ctx.fillRect(toPx(-340), toPx(-151), toSpan(680), toSpan(22));
    ctx.fillRect(toPx(-340), toPx(39), toSpan(680), toSpan(22));
    ctx.fillRect(toPx(-340), toPx(189), toSpan(680), toSpan(22));
    return finalizeCanvasTexture(canvas, 1, 1, false, true);
  }
  if (type === 'tactical' || type === 'BENCH-01') {
    ctx.fillStyle = '#b0b0b0';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#444444';
    ctx.fillRect(toPx(-600), toPx(-26), toSpan(1200), toSpan(52));
    ctx.fillStyle = '#555555';
    ctx.fillRect(toPx(-550), toPx(-93), toSpan(1100), toSpan(26));
    return finalizeCanvasTexture(canvas, 1, 1, false, true);
  }

  // GRID-07
  ctx.fillStyle = '#9c9c9c';
  ctx.fillRect(0, 0, 512, 512);
  const streetW = 28 * (512 / 1600);
  const sidewalkW = 6 * (512 / 1600);
  const avenues = [-380, -200, -50, 130, 310, 470];
  const streets = [-390, -220, -60, 110, 270, 420];
  ctx.fillStyle = '#bcbcbc';
  avenues.forEach((ax) => ctx.fillRect(toPx(ax) - streetW / 2 - sidewalkW, 0, streetW + sidewalkW * 2, 512));
  streets.forEach((sz) => ctx.fillRect(0, toPx(sz) - streetW / 2 - sidewalkW, 512, streetW + sidewalkW * 2));
  ctx.fillStyle = '#525252';
  avenues.forEach((ax) => ctx.fillRect(toPx(ax) - streetW / 2, 0, streetW, 512));
  streets.forEach((sz) => ctx.fillRect(0, toPx(sz) - streetW / 2, 512, streetW));
  ctx.fillStyle = '#e5e5e5';
  ctx.fillRect(toPx(-25), toPx(-35), toSpan(130), toSpan(120));
  return finalizeCanvasTexture(canvas, 1, 1, false, true);
}

// Architectural Facade Texture — readable dusk glass towers & warm limestone Art Deco!
function createBuildingFacadeTexture(style: 'standard' | 'deco'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (style === 'deco') {
    // Warm architectural limestone with subtle ashlar bands and bronze recessed windows
    ctx.fillStyle = '#9aa1aa';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle stone course horizontal bands
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? 'rgba(255, 250, 240, 0.14)' : 'rgba(30, 34, 42, 0.12)';
      ctx.fillRect(0, y, 512, 4);
    }

    // Vertical pilasters
    const cols = 12;
    const rows = 14;
    const cellW = 512 / cols;
    const cellH = 512 / rows;
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = 'rgba(220, 214, 200, 0.22)';
      ctx.fillRect(c * cellW, 0, 4, 512);
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const rx = c * cellW + 9;
        const ry = r * cellH + 7;
        const rw = cellW - 18;
        const rh = cellH - 12;
        const seed = Math.sin(c * 19.3 + r * 27.7);

        // Window recess frame
        ctx.fillStyle = '#3b3d44';
        ctx.fillRect(rx - 1.5, ry - 1.5, rw + 3, rh + 3);

        if (seed > 0.42) {
          ctx.fillStyle = '#f8dea3';
        } else if (seed > 0.08) {
          ctx.fillStyle = '#738da3';
        } else {
          ctx.fillStyle = '#253140';
        }
        ctx.fillRect(rx, ry, rw, rh);
      }
    }
    return finalizeCanvasTexture(canvas, 2, 3, true, false);
  }

  // Modern glass skyscraper curtain wall
  ctx.fillStyle = '#273a4e';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 16;
  const rows = 16;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    // Subtle spandrel band
    ctx.fillStyle = '#1e2f42';
    ctx.fillRect(0, r * cellH, 512, 5);

    for (let c = 0; c < cols; c++) {
      const rx = c * cellW + 3;
      const ry = r * cellH + 6;
      const rw = cellW - 6;
      const rh = cellH - 9;
      const seed = Math.sin(c * 17.1 + r * 31.4);

      if (seed > 0.48) {
        ctx.fillStyle = '#fff0c2';
      } else if (seed > 0.14) {
        ctx.fillStyle = '#7dd3fc';
      } else if (seed > -0.22) {
        ctx.fillStyle = '#3e6282';
      } else {
        ctx.fillStyle = '#1d3247';
      }
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  return finalizeCanvasTexture(canvas, 2, 4, true, false);
}

function createBuildingRoughnessMap(style: 'standard' | 'deco'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = style === 'deco' ? '#d4d4d4' : '#b8b8b8';
  ctx.fillRect(0, 0, 256, 256);

  const cols = style === 'deco' ? 12 : 16;
  const rows = style === 'deco' ? 14 : 16;
  const cellW = 256 / cols;
  const cellH = 256 / rows;
  ctx.fillStyle = '#2d2d2d';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillRect(c * cellW + 3, r * cellH + 3, cellW - 6, cellH - 6);
    }
  }
  return finalizeCanvasTexture(canvas, 2, style === 'deco' ? 3 : 4, false, false);
}

export function getTerrainElevation(x: number, z: number, terrainType: string): number {
  if (
    terrainType === 'tactical' ||
    terrainType === 'marine' ||
    terrainType === 'urban' ||
    terrainType === 'GRID-07' ||
    terrainType === 'IND-TF3' ||
    terrainType === 'MAR-16' ||
    terrainType === 'BENCH-01'
  ) {
    return 0;
  }
  if (terrainType === 'mountain' || terrainType === 'VAL-B9') {
    const d1 = Math.sin(x * 0.005) * Math.cos(z * 0.005) * 45.0;
    const d2 = Math.cos(x * 0.012 + z * 0.008) * 22.0;
    const d3 = Math.sin(x * 0.02) * 10.0;
    const r = Math.sqrt(x * x + z * z);
    const valleyFactor = Math.min(1.0, Math.max(0.05, (r - 40) / 200));
    return Math.max(0, (d1 + d2 + d3 + 35) * valleyFactor);
  }
  return 0;
}

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  rotY?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

interface FallbackPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  localMatrix?: THREE.Matrix4;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export interface Environment3DSystem {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  terrainMat: THREE.MeshStandardMaterial;
  obstacleMeshes: THREE.Group;
  linksMesh: THREE.LineSegments;
  trailsGroup: THREE.Group;
  updateLinks(drones: Array<{ id: number; position: Vec3D; isFaulted: boolean }>, showLinks: boolean): void;
  updateTrails(drones: Array<{ id: number; trail: Vec3D[]; isFaulted: boolean }>, showTrails: boolean): void;
  rebuildEnvironment(scenarioId: string, obstacles: ObstacleObject[]): void;
  updateGlbAssets(useGlb: boolean): void;
  dispose(): void;
}

// Reusable scratch math objects (zero allocations per prop/instance)
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _targetMat = new THREE.Matrix4();
const _finalMat = new THREE.Matrix4();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();

function collectAndDisposeProcedural(
  geometries: Set<THREE.BufferGeometry>,
  materials: Set<THREE.Material>,
  textures: Set<THREE.Texture>,
): void {
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
  geometries.forEach((g) => g.dispose());
  textures.clear();
  materials.clear();
  geometries.clear();
}

export function createEnvironmentSystem(
  scenarioId: string,
  initialObstacles: ObstacleObject[],
): Environment3DSystem {
  const group = new THREE.Group();
  group.name = 'environment_system';
  group.userData.scenarioId = scenarioId;

  let currentScenarioId = scenarioId;
  let currentObstacles: ObstacleObject[] = initialObstacles;
  let useGlbEnabled = false;

  // Resource trackers for environment-owned procedural assets (NEVER track AssetPipeline cache!)
  const propGeos = new Set<THREE.BufferGeometry>();
  const propMats = new Set<THREE.Material>();
  const propTexs = new Set<THREE.Texture>();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    propGeos.add(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    propMats.add(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    propTexs.add(t);
    return t;
  };

  // 1. Terrain Mesh with polygonOffset so props/markings above y=0 cleanly win depth test
  const terrainGeo = new THREE.PlaneGeometry(1600, 1600, 80, 80);
  terrainGeo.rotateX(-Math.PI / 2);

  const applyHeightmap = (geo: THREE.PlaneGeometry, scId: string) => {
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      posAttr.setY(i, getTerrainElevation(vx, vz, scId));
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  };

  applyHeightmap(terrainGeo, scenarioId);

  const terrainMat = new THREE.MeshStandardMaterial({
    map: createProceduralTerrainTexture(scenarioId),
    roughnessMap: createProceduralTerrainRoughnessMap(scenarioId),
    roughness: 0.85,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Seamless 2-triangle horizon skirt matching scenario ground border color so terrain edge never cuts off
  const getSkirtColorHex = (scId: string): number => {
    if (scId === 'IND-TF3') return 0x1c232e;
    if (scId === 'MAR-16') return 0x0f2538;
    if (scId === 'VAL-B9') return 0x26323f;
    if (scId === 'BENCH-01') return 0x202b38;
    return 0x1a2533;
  };
  const horizonSkirtGeo = new THREE.PlaneGeometry(4800, 4800);
  horizonSkirtGeo.rotateX(-Math.PI / 2);
  const horizonSkirtMat = new THREE.MeshStandardMaterial({
    color: getSkirtColorHex(scenarioId),
    roughness: 0.92,
    metalness: 0.06,
    fog: true,
  });
  const horizonSkirtMesh = new THREE.Mesh(horizonSkirtGeo, horizonSkirtMat);
  horizonSkirtMesh.position.y = scenarioId === 'VAL-B9' ? -2.0 : -0.35;
  horizonSkirtMesh.receiveShadow = false;
  horizonSkirtMesh.castShadow = false;
  horizonSkirtMesh.name = 'horizon_skirt';
  group.add(horizonSkirtMesh);

  // 2. Obstacles & Props groups
  const obstacleMeshes = new THREE.Group();
  obstacleMeshes.name = 'obstacle_meshes';
  group.add(obstacleMeshes);

  const propsGroup = new THREE.Group();
  propsGroup.name = 'props_group';
  group.add(propsGroup);

  // Helper: render repeated asset via THREE.InstancedMesh using GLB template parts or procedural fallback parts
  function addInstancedAsset(
    parent: THREE.Group,
    assetId: string,
    transforms: InstanceTransform[],
    fallbackParts: FallbackPart[],
    castShadow = false,
    receiveShadow = false,
  ): boolean {
    if (transforms.length === 0) return false;
    const glbParts = useGlbEnabled ? extractInstancedParts(assetId) : null;

    if (glbParts && glbParts.length > 0) {
      for (let p = 0; p < glbParts.length; p++) {
        const part = glbParts[p];
        const inst = new THREE.InstancedMesh(part.geometry, part.material, transforms.length);
        inst.castShadow = castShadow;
        inst.receiveShadow = receiveShadow;
        inst.frustumCulled = false;
        inst.name = `inst_${assetId}_${p}`;

        for (let i = 0; i < transforms.length; i++) {
          const tr = transforms[i];
          _pos.set(tr.x, tr.y, tr.z);
          _quat.setFromAxisAngle(_yAxis, tr.rotY || 0);
          _scale.set(tr.sx ?? 1, tr.sy ?? tr.sx ?? 1, tr.sz ?? tr.sx ?? 1);
          _targetMat.compose(_pos, _quat, _scale);
          _finalMat.multiplyMatrices(_targetMat, part.localMatrix);
          inst.setMatrixAt(i, _finalMat);
        }
        inst.instanceMatrix.needsUpdate = true;
        parent.add(inst);
      }
      return true;
    }

    // Procedural instanced fallback (still ultra-low draw calls!)
    for (let p = 0; p < fallbackParts.length; p++) {
      const part = fallbackParts[p];
      const inst = new THREE.InstancedMesh(part.geometry, part.material, transforms.length);
      inst.castShadow = part.castShadow ?? castShadow;
      inst.receiveShadow = part.receiveShadow ?? receiveShadow;
      inst.frustumCulled = false;
      inst.name = `inst_proc_${assetId}_${p}`;

      for (let i = 0; i < transforms.length; i++) {
        const tr = transforms[i];
        _pos.set(tr.x, tr.y, tr.z);
        _quat.setFromAxisAngle(_yAxis, tr.rotY || 0);
        _scale.set(tr.sx ?? 1, tr.sy ?? tr.sx ?? 1, tr.sz ?? tr.sx ?? 1);
        _targetMat.compose(_pos, _quat, _scale);
        if (part.localMatrix) {
          _finalMat.multiplyMatrices(_targetMat, part.localMatrix);
          inst.setMatrixAt(i, _finalMat);
        } else {
          inst.setMatrixAt(i, _targetMat);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      parent.add(inst);
    }
    return false;
  }

  // Helper: clone a cached GLB building/landmark and scale it accurately to match collision bounds (w, h, d)
  function tryCloneFittedGlb(
    assetId: string,
    w: number,
    h: number,
    d: number,
    uniform = false,
    matchLongAxis = false,
  ): THREE.Group | null {
    if (!useGlbEnabled || !getCachedAssetTemplate(assetId)) return null;
    const clone = cloneAssetOrFallback(assetId, () => new THREE.Group(), { useGlb: true });
    if (clone.userData?.assetSource !== 'glb') return null;

    clone.updateMatrixWorld(true);
    _box.setFromObject(clone);
    if (_box.isEmpty()) return null;
    _box.getSize(_size);

    let targetW = w;
    let targetD = d;
    if (matchLongAxis && Math.abs(_size.x - _size.z) > 0.1 && Math.abs(w - d) > 0.1) {
      const assetLongX = _size.x > _size.z;
      const targetLongX = w > d;
      if (assetLongX !== targetLongX) {
        clone.rotation.y = Math.PI / 2;
        targetW = d;
        targetD = w;
      }
    }

    if (uniform) {
      const s = _size.y > 0.01 ? h / _size.y : 1;
      clone.scale.set(s, s, s);
    } else {
      const sx = _size.x > 0.01 ? targetW / _size.x : 1;
      const sy = _size.y > 0.01 ? h / _size.y : 1;
      const sz = _size.z > 0.01 ? targetD / _size.z : 1;
      clone.scale.set(sx, sy, sz);
    }

    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    return clone;
  }

  function disposeInstancedMeshes(root: THREE.Object3D) {
    root.traverse((obj) => {
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        (obj as THREE.InstancedMesh).dispose();
      }
    });
  }

  function clearObstaclesAndProps() {
    disposeInstancedMeshes(obstacleMeshes);
    disposeInstancedMeshes(propsGroup);
    while (obstacleMeshes.children.length > 0) {
      obstacleMeshes.remove(obstacleMeshes.children[0]);
    }
    while (propsGroup.children.length > 0) {
      propsGroup.remove(propsGroup.children[0]);
    }
    collectAndDisposeProcedural(propGeos, propMats, propTexs);
  }

  function buildObstaclesAndProps(scId: string, obstacles: ObstacleObject[]) {
    clearObstaclesAndProps();

    // Shared tracked architectural textures & materials for this scenario build
    const facadeTex = trackTex(createBuildingFacadeTexture('standard'));
    const facadeRoughness = trackTex(createBuildingRoughnessMap('standard'));
    const decoTex = trackTex(createBuildingFacadeTexture('deco'));
    const decoRoughness = trackTex(createBuildingRoughnessMap('deco'));

    const buildingMat = trackMat(new THREE.MeshStandardMaterial({
      map: facadeTex,
      roughnessMap: facadeRoughness,
      emissive: 0x0b1c2e,
      emissiveMap: facadeTex,
      emissiveIntensity: 0.35,
      color: 0xdbe7f3,
      metalness: 0.45,
      roughness: 0.42,
    }));

    const glassTowerMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x6285a8,
      metalness: 0.62,
      roughness: 0.22,
      map: facadeTex,
      roughnessMap: facadeRoughness,
      emissive: 0x0d2136,
      emissiveMap: facadeTex,
      emissiveIntensity: 0.42,
    }));

    const decoPodiumMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x45505e,
      metalness: 0.25,
      roughness: 0.68,
    }));

    const decoStoneMat = trackMat(new THREE.MeshStandardMaterial({
      map: decoTex,
      roughnessMap: decoRoughness,
      color: 0xd8d2c6,
      metalness: 0.1,
      roughness: 0.62,
      emissive: 0x1e1912,
      emissiveMap: decoTex,
      emissiveIntensity: 0.18,
    }));

    const roofMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x2a3646,
      metalness: 0.45,
      roughness: 0.62,
    }));

    const industrialMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x3b4654,
      metalness: 0.65,
      roughness: 0.38,
    }));

    const hazardEdgeMat = trackMat(new THREE.LineBasicMaterial({
      color: 0x45b9f4,
      transparent: true,
      opacity: 0.28,
    }));

    const beaconMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff2d20,
      emissiveIntensity: 3.0,
      roughness: 0.15,
    }));

    const whiteBeaconMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xeaf4ff,
      emissiveIntensity: 3.0,
      roughness: 0.15,
    }));

    const neonFinMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.2,
      roughness: 0.25,
    }));

    const helipadDeckMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x273342,
      metalness: 0.35,
      roughness: 0.62,
    }));

    const helipadYellowMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0xf5b84b,
      roughness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }));

    const helipadWhiteMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));

    const helipadGreenLightMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x51dea3,
      emissive: 0x51dea3,
      emissiveIntensity: 2.8,
    }));

    const mountainRockMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x556478,
      metalness: 0.12,
      roughness: 0.9,
      flatShading: true,
    }));

    // Shared procedural instanced fallback parts
    const parkTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d3420, roughness: 0.92 }));
    const parkLeafMat1 = trackMat(new THREE.MeshStandardMaterial({ color: 0x2d8a4b, roughness: 0.78 }));
    const parkLeafMat2 = trackMat(new THREE.MeshStandardMaterial({ color: 0x3da65c, roughness: 0.8 }));
    const coniferLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e5c35, roughness: 0.84 }));
    const grassMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x3fa35b,
      roughness: 0.85,
      side: THREE.DoubleSide,
    }));
    const lampMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b3646, metalness: 0.75, roughness: 0.35 }));
    const lampGlowMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0xffe6a3,
      emissive: 0xffd166,
      emissiveIntensity: 2.6,
    }));

    const sharedBeaconGeo = trackGeo(new THREE.SphereGeometry(0.75, 8, 8));

    // Shared fallback parts for instanced trees/grass/lamps
    const decTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.52, 3.8, 6));
    const decLeaf1Geo = trackGeo(new THREE.SphereGeometry(2.35, 7, 6));
    const decLeaf2Geo = trackGeo(new THREE.SphereGeometry(1.75, 6, 5));
    const deciduousFallbackParts: FallbackPart[] = [
      { geometry: decTrunkGeo, material: parkTrunkMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 1.9, 0), castShadow: true },
      { geometry: decLeaf1Geo, material: parkLeafMat1, localMatrix: new THREE.Matrix4().makeTranslation(0, 4.4, 0), castShadow: true },
      { geometry: decLeaf2Geo, material: parkLeafMat2, localMatrix: new THREE.Matrix4().makeTranslation(0.9, 5.1, 0.5), castShadow: false },
    ];

    const conTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.65, 4, 6));
    const conTier1Geo = trackGeo(new THREE.ConeGeometry(3.4, 5.2, 6));
    const conTier2Geo = trackGeo(new THREE.ConeGeometry(2.5, 4.2, 6));
    const conTier3Geo = trackGeo(new THREE.ConeGeometry(1.5, 3.0, 6));
    const coniferFallbackParts: FallbackPart[] = [
      { geometry: conTrunkGeo, material: parkTrunkMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 2, 0), castShadow: true },
      { geometry: conTier1Geo, material: coniferLeafMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 5.5, 0), castShadow: true },
      { geometry: conTier2Geo, material: coniferLeafMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 8.5, 0), castShadow: false },
      { geometry: conTier3Geo, material: coniferLeafMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 11.0, 0), castShadow: false },
    ];

    const grassBlade1 = trackGeo(new THREE.ConeGeometry(0.42, 1.65, 4));
    const grassBlade2 = trackGeo(new THREE.ConeGeometry(0.35, 1.35, 4));
    const grassFallbackParts: FallbackPart[] = [
      { geometry: grassBlade1, material: grassMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 0.8, 0), castShadow: false },
      {
        geometry: grassBlade2,
        material: grassMat,
        localMatrix: new THREE.Matrix4().compose(
          new THREE.Vector3(0.28, 0.62, 0.16),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, 0.6, -0.22)),
          new THREE.Vector3(1, 1, 1),
        ),
        castShadow: false,
      },
    ];

    const lampPoleGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.18, 5.5, 6));
    const lampBulbGeo = trackGeo(new THREE.SphereGeometry(0.32, 6, 6));
    const lampFallbackParts: FallbackPart[] = [
      { geometry: lampPoleGeo, material: lampMetalMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 2.75, 0), castShadow: false },
      { geometry: lampBulbGeo, material: lampGlowMat, localMatrix: new THREE.Matrix4().makeTranslation(0.55, 5.05, 0), castShadow: false },
    ];

    const boulderGeo = trackGeo(new THREE.IcosahedronGeometry(1.6, 0));
    const boulderFallbackParts: FallbackPart[] = [
      { geometry: boulderGeo, material: mountainRockMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 0.9, 0), castShadow: true, receiveShadow: true },
    ];

    // Helper to add landing pad + RF relay tower cleanly inside EnvironmentScene (single source of truth)
    const addScenarioInfrastructure = (padX: number, padZ: number, towerX: number, towerZ: number) => {
      const padY = getTerrainElevation(padX, padZ, scId);
      const padGlb = useGlbEnabled && getCachedAssetTemplate('hive_landing_pad')
        ? cloneAssetOrFallback('hive_landing_pad', () => new THREE.Group(), { useGlb: true })
        : null;
      if (padGlb && padGlb.userData?.assetSource === 'glb') {
        padGlb.position.set(padX, padY + 0.02, padZ);
        padGlb.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = false; o.receiveShadow = true; } });
        propsGroup.add(padGlb);
      } else {
        const padMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 4.5, 0.35, 8)), helipadDeckMat);
        padMesh.position.set(padX, padY + 0.18, padZ);
        padMesh.receiveShadow = true;
        propsGroup.add(padMesh);

        const padRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(2.6, 3.1, 8)), helipadYellowMat);
        padRing.rotation.x = -Math.PI / 2;
        padRing.position.set(padX, padY + 0.42, padZ);
        propsGroup.add(padRing);
      }

      const towerY = getTerrainElevation(towerX, towerZ, scId);
      const towerGlb = useGlbEnabled && getCachedAssetTemplate('hive_relay_tower')
        ? cloneAssetOrFallback('hive_relay_tower', () => new THREE.Group(), { useGlb: true })
        : null;
      if (towerGlb && towerGlb.userData?.assetSource === 'glb') {
        towerGlb.position.set(towerX, towerY, towerZ);
        towerGlb.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
        propsGroup.add(towerGlb);
      } else {
        const towerMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.55, 18, 6)), industrialMat);
        towerMesh.position.set(towerX, towerY + 9, towerZ);
        towerMesh.castShadow = true;
        propsGroup.add(towerMesh);
        const topLight = new THREE.Mesh(sharedBeaconGeo, beaconMat);
        topLight.position.set(towerX, towerY + 18.4, towerZ);
        propsGroup.add(topLight);
      }
    };

    // ===================== SCENARIO OBSTACLES =====================
    if (scId === 'VAL-B9') {
      obstacles.forEach((obs) => {
        const rad = obs.radius || 80;
        const h = obs.size.y;
        const groundY = getTerrainElevation(obs.position.x, obs.position.z, scId);
        const peakGroup = new THREE.Group();
        peakGroup.position.set(obs.position.x, groundY, obs.position.z);

        const peakGlb = tryCloneFittedGlb('hive_mountain_peak', rad * 2, h, rad * 2, false);
        if (peakGlb) {
          peakGroup.add(peakGlb);
        } else {
          const rock = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad, h, 7, 2)), mountainRockMat);
          rock.position.y = h / 2;
          rock.castShadow = true;
          rock.receiveShadow = true;
          peakGroup.add(rock);

          const subCrag = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad * 0.6, h * 0.65, 6, 1)), mountainRockMat);
          subCrag.position.set(rad * 0.35, h * 0.325, rad * 0.25);
          peakGroup.add(subCrag);
        }

        const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.3, 0.6, 16, 6)), industrialMat);
        mast.position.set(0, h + 8, 0);
        peakGroup.add(mast);

        const beacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
        beacon.position.set(0, h + 16.5, 0);
        peakGroup.add(beacon);

        obstacleMeshes.add(peakGroup);
      });
    } else if (scId === 'MAR-16') {
      const yellowRigMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.45, roughness: 0.38 }));
      const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.42 }));
      const vesselHullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 }));
      const flameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xff7700, emissive: 0xff5500, emissiveIntensity: 4.5 }));
      const greenLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 3.5 }));
      const turbineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe8eff5, metalness: 0.35, roughness: 0.35 }));

      obstacles.forEach((obs) => {
        const obsGroup = new THREE.Group();
        obsGroup.position.set(obs.position.x, 0, obs.position.z);
        const style = obs.style || 'wind_turbine';

        if (style === 'oil_rig_platform') {
          const rigGlb = tryCloneFittedGlb('hive_oil_rig', obs.size.x, obs.size.y, obs.size.z, false);
          if (rigGlb) {
            obsGroup.add(rigGlb);
          } else {
            const colSpan = 26;
            [-colSpan, colSpan].forEach((lx) => {
              [-colSpan, colSpan].forEach((lz) => {
                const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.6, 3.6, 40, 12)), yellowRigMat);
                leg.position.set(lx, 16, lz);
                leg.castShadow = true;
                obsGroup.add(leg);
              });
            });
            [-colSpan, colSpan].forEach((lx) => {
              const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 2.2, colSpan * 2)), darkSteelMat);
              beam.position.set(lx, 16, 0);
              obsGroup.add(beam);
            });
            [-colSpan, colSpan].forEach((lz) => {
              const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(colSpan * 2, 2.2, 2.2)), darkSteelMat);
              beam.position.set(0, 16, lz);
              obsGroup.add(beam);
            });
            const cellarDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(colSpan * 2 + 10, 2.5, colSpan * 2 + 10)), darkSteelMat);
            cellarDeck.position.set(0, 24, 0);
            obsGroup.add(cellarDeck);
            const mainDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(colSpan * 2 + 16, 3.5, colSpan * 2 + 16)), yellowRigMat);
            mainDeck.position.set(0, 31, 0);
            mainDeck.castShadow = true;
            mainDeck.receiveShadow = true;
            obsGroup.add(mainDeck);
            const lq = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(20, 14, 18)), darkSteelMat);
            lq.position.set(-14, 38, -14);
            obsGroup.add(lq);
            const derrickBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.5, 9.0, 34, 4)), yellowRigMat);
            derrickBase.position.set(4, 50, 4);
            derrickBase.rotation.y = Math.PI / 4;
            obsGroup.add(derrickBase);
            const topBeacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
            topBeacon.position.set(4, 68.5, 4);
            obsGroup.add(topBeacon);

            const helideck = new THREE.Group();
            helideck.position.set(-28, 36, 18);
            const hdMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(14, 14, 1.2, 8)), helipadDeckMat);
            hdMesh.receiveShadow = true;
            helideck.add(hdMesh);
            const hRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(8, 9.1, 20)), helipadYellowMat);
            hRing.rotation.x = -Math.PI / 2;
            hRing.position.y = 0.72;
            helideck.add(hRing);
            obsGroup.add(helideck);

            const boomBeam = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.8, 1.4, 38, 6)), darkSteelMat);
            boomBeam.rotation.z = -Math.PI / 4;
            boomBeam.rotation.y = Math.PI / 4;
            boomBeam.position.set(33, 44, 33);
            obsGroup.add(boomBeam);
            const flareBurner = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.8, 4.5, 8)), flameMat);
            flareBurner.position.set(46.5, 58, 46.5);
            flareBurner.rotation.x = Math.PI;
            obsGroup.add(flareBurner);
          }
        } else if (style === 'support_vessel') {
          const w = obs.size.x;
          const d = obs.size.z;
          const vesselGlb = tryCloneFittedGlb('hive_support_vessel', w, obs.size.y, d, false, true);
          if (vesselGlb) {
            obsGroup.add(vesselGlb);
          } else {
            const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 8, d)), vesselHullMat);
            hull.position.y = 4;
            hull.castShadow = true;
            obsGroup.add(hull);
            const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.82, 11, 24)), yellowRigMat);
            bridge.position.set(0, 13.5, -d * 0.22);
            obsGroup.add(bridge);
            const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.3, 0.5, 10, 6)), darkSteelMat);
            mast.position.set(0, 24, -d * 0.22);
            obsGroup.add(mast);
          }
        } else if (style === 'channel_buoy_port' || style === 'channel_buoy_stbd') {
          const isPort = style === 'channel_buoy_port';
          const buoyAssetId = isPort ? 'hive_channel_buoy_port' : 'hive_channel_buoy_stbd';
          const buoyGlb = tryCloneFittedGlb(buoyAssetId, obs.size.x, obs.size.y, obs.size.z, true);
          if (buoyGlb) {
            obsGroup.add(buoyGlb);
          } else {
            const buoyMat = trackMat(new THREE.MeshStandardMaterial({ color: isPort ? 0xef4444 : 0x22c55e, roughness: 0.4 }));
            const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.6, 3.8, 8, 10)), buoyMat);
            body.position.y = 4;
            obsGroup.add(body);
            const led = new THREE.Mesh(sharedBeaconGeo, isPort ? beaconMat : greenLightMat);
            led.position.y = 9;
            obsGroup.add(led);
          }
        } else {
          const turbineGlb = tryCloneFittedGlb('hive_wind_turbine', obs.size.x || 24, obs.size.y || 125, obs.size.z || 24, true);
          if (turbineGlb) {
            obsGroup.add(turbineGlb);
          } else {
            const baseTrans = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.8, 4.4, 14, 12)), yellowRigMat);
            baseTrans.position.y = 7;
            obsGroup.add(baseTrans);
            const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.0, 3.6, 111, 12)), turbineMat);
            tower.position.y = 69.5;
            tower.castShadow = true;
            obsGroup.add(tower);
            const nacelle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.2, 5.2, 16)), turbineMat);
            nacelle.position.set(0, 125, 0);
            obsGroup.add(nacelle);
            const bladeGeo = trackGeo(new THREE.BoxGeometry(1.4, 48, 0.4));
            [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((angle) => {
              const blade = new THREE.Mesh(bladeGeo, turbineMat);
              blade.position.set(Math.sin(angle) * 24, 125 + Math.cos(angle) * 24, 8.5);
              blade.rotation.z = -angle;
              obsGroup.add(blade);
            });
          }
          const topBeacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
          topBeacon.position.set(0, 128.5, 0);
          obsGroup.add(topBeacon);
        }

        obstacleMeshes.add(obsGroup);
      });
    } else if (scId === 'IND-TF3') {
      const tankSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xaab6c4, metalness: 0.55, roughness: 0.36 }));
      const pipeSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7b8b9e, metalness: 0.65, roughness: 0.3 }));
      const flameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xff7700, emissive: 0xff5500, emissiveIntensity: 4.5 }));
      const bundWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x425064, metalness: 0.15, roughness: 0.85 }));
      const sphereMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.32 }));

      obstacles.forEach((obs) => {
        const indGroup = new THREE.Group();
        indGroup.position.set(obs.position.x, 0, obs.position.z);
        const style = obs.style || 'storage_tank';
        const h = obs.size.y;
        const rad = obs.radius || 18;

        if (style === 'flare_stack') {
          const flareGlb = tryCloneFittedGlb('hive_flare_stack', rad * 2.4, h, rad * 2.4, true);
          if (flareGlb) {
            indGroup.add(flareGlb);
          } else {
            const latticeTower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.6, 4.8, h, 4)), industrialMat);
            latticeTower.position.y = h / 2;
            latticeTower.rotation.y = Math.PI / 4;
            indGroup.add(latticeTower);
            const riser = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.9, 0.9, h + 3, 10)), pipeSteelMat);
            riser.position.y = (h + 3) / 2;
            indGroup.add(riser);
            const flame = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.4, 7.5, 8)), flameMat);
            flame.position.y = h + 5.5;
            flame.rotation.x = Math.PI;
            indGroup.add(flame);
          }
        } else if (style === 'distillation_col') {
          const colGlb = tryCloneFittedGlb('hive_distillation_col', rad * 2, h, rad * 2, false);
          if (colGlb) {
            indGroup.add(colGlb);
          } else {
            const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad, rad, h - 6, 18)), tankSteelMat);
            col.position.y = (h - 6) / 2;
            col.castShadow = true;
            indGroup.add(col);
            const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), tankSteelMat);
            dome.position.y = h - 6;
            indGroup.add(dome);
            const beacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
            beacon.position.y = h + 2;
            indGroup.add(beacon);
          }
        } else if (style === 'hortonsphere') {
          const sphGlb = tryCloneFittedGlb('hive_hortonsphere', rad * 2, h, rad * 2, false);
          if (sphGlb) {
            indGroup.add(sphGlb);
          } else {
            const cy = rad + 5;
            const sphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad, 18, 14)), sphereMat);
            sphere.position.y = cy;
            sphere.castShadow = true;
            indGroup.add(sphere);
            for (let i = 0; i < 6; i++) {
              const ang = (Math.PI / 3) * i;
              const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.7, 0.9, cy + 2, 6)), industrialMat);
              leg.position.set(Math.cos(ang) * rad * 0.82, (cy + 2) / 2, Math.sin(ang) * rad * 0.82);
              indGroup.add(leg);
            }
          }
        } else if (style === 'storage_tank') {
          const tankGlb = tryCloneFittedGlb('hive_industrial_tank', rad * 2, h, rad * 2, false);
          if (tankGlb) {
            // hive_industrial_tank.glb already includes its own grounded concrete pad & containment bund ring
            indGroup.add(tankGlb);
          } else {
            const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad, rad, h, 20)), tankSteelMat);
            tank.position.y = h / 2;
            tank.castShadow = true;
            tank.receiveShadow = true;
            indGroup.add(tank);
            const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad * 1.02, 3.5, 20)), roofMat);
            roof.position.y = h + 1.75;
            indGroup.add(roof);
            const bund = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad * 1.28, rad * 1.35, 3.6, 20, 1, true)), bundWallMat);
            bund.position.y = 1.8;
            indGroup.add(bund);
          }
        } else if (style === 'compressor_bld') {
          const compGlb = tryCloneFittedGlb('hive_compressor_hall', obs.size.x, h, obs.size.z, false, true);
          if (compGlb) {
            indGroup.add(compGlb);
          } else {
            const hall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.size.x, h, obs.size.z)), industrialMat);
            hall.position.y = h / 2;
            hall.castShadow = true;
            hall.receiveShadow = true;
            indGroup.add(hall);
          }
        } else if (style === 'substation') {
          const subGlb = tryCloneFittedGlb('hive_substation', obs.size.x, h, obs.size.z, false, true);
          if (subGlb) {
            indGroup.add(subGlb);
          } else {
            const hall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.size.x, h, obs.size.z)), industrialMat);
            hall.position.y = h / 2;
            hall.castShadow = true;
            hall.receiveShadow = true;
            indGroup.add(hall);
          }
        } else {
          const hall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.size.x, h, obs.size.z)), industrialMat);
          hall.position.y = h / 2;
          hall.castShadow = true;
          hall.receiveShadow = true;
          indGroup.add(hall);
        }
        obstacleMeshes.add(indGroup);
      });
    } else if (scId === 'BENCH-01') {
      const atcGlassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b658c, metalness: 0.65, roughness: 0.16, transparent: true, opacity: 0.85 }));
      const radomeWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.38, metalness: 0.08 }));
      const hangarConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x455366, roughness: 0.82, metalness: 0.12 }));

      obstacles.forEach((obs) => {
        const baseGroup = new THREE.Group();
        baseGroup.position.set(obs.position.x, 0, obs.position.z);
        const style = obs.style || 'hardened_hangar';
        const h = obs.size.y;
        const rad = obs.radius || 13;

        if (style === 'atc_tower') {
          const atcGlb = tryCloneFittedGlb('hive_atc_tower', obs.size.x, h, obs.size.z, true);
          if (atcGlb) {
            baseGroup.add(atcGlb);
          } else {
            const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.2, 7.8, 44, 6)), industrialMat);
            shaft.position.y = 22;
            shaft.castShadow = true;
            baseGroup.add(shaft);
            const cab = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(8.8, 6.2, 7.5, 6)), atcGlassMat);
            cab.position.y = 47.75;
            baseGroup.add(cab);
            const roof = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(8.5, 8.8, 1.2, 6)), industrialMat);
            roof.position.y = 52.1;
            baseGroup.add(roof);
            const b = new THREE.Mesh(sharedBeaconGeo, beaconMat);
            b.position.set(0, 54, 0);
            baseGroup.add(b);
          }
        } else if (style === 'hardened_hangar') {
          const w = obs.size.x;
          const d = obs.size.z;
          const hangarGlb = tryCloneFittedGlb('hive_hardened_hangar', w, h, d, false, true);
          if (hangarGlb) {
            baseGroup.add(hangarGlb);
          } else {
            const archGeo = trackGeo(new THREE.CylinderGeometry(w / 2, w / 2, d, 16, 1, false, 0, Math.PI));
            archGeo.rotateZ(Math.PI / 2);
            const arch = new THREE.Mesh(archGeo, hangarConcreteMat);
            arch.castShadow = true;
            arch.receiveShadow = true;
            baseGroup.add(arch);
            const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.72, h * 0.75, 1.5)), industrialMat);
            door.position.set(0, h * 0.375, d / 2 + 0.6);
            baseGroup.add(door);
          }
        } else if (style === 'radar_radome') {
          const radomeGlb = tryCloneFittedGlb('hive_radar_radome', rad * 2.2, h || rad * 2.5, rad * 2.2, true);
          if (radomeGlb) {
            baseGroup.add(radomeGlb);
          } else {
            const bunker = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad * 1.1, rad * 1.25, 10, 6)), industrialMat);
            bunker.position.y = 5;
            baseGroup.add(bunker);
            const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad, 18, 14)), radomeWhiteMat);
            dome.position.y = 10 + rad * 0.85;
            dome.castShadow = true;
            baseGroup.add(dome);
          }
        } else {
          const avionicsGlb = tryCloneFittedGlb('hive_avionics_complex', obs.size.x, h, obs.size.z, false, true);
          if (avionicsGlb) {
            baseGroup.add(avionicsGlb);
          } else {
            const hall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.size.x, h, obs.size.z)), industrialMat);
            hall.position.y = h / 2;
            hall.castShadow = true;
            baseGroup.add(hall);
          }
        }
        obstacleMeshes.add(baseGroup);
      });
    } else {
      // GRID-07 — Real City Buildings (GLB-swappable + crisp architectural procedural fallback)
      obstacles.forEach((obs) => {
        const groundY = getTerrainElevation(obs.position.x, obs.position.z, scId);
        const bldgGroup = new THREE.Group();
        bldgGroup.position.set(obs.position.x, groundY, obs.position.z);

        const w = obs.size.x;
        const h = obs.size.y;
        const d = obs.size.z;
        const style = obs.style || (obs.type === 'cylinder' ? 'cylindrical_rotunda' : 'glass_skyscraper');

        const mappedAssetId =
          obs.type === 'cylinder' || style === 'cylindrical_rotunda'
            ? 'hive_building_rotunda'
            : style === 'stepped_deco'
            ? 'hive_building_deco'
            : style === 'helipad_commercial'
            ? 'hive_building_helipad'
            : 'hive_building_skyscraper';

        const fittedGlb = tryCloneFittedGlb(mappedAssetId, w, h, d, false);
        if (fittedGlb) {
          bldgGroup.add(fittedGlb);
          // Preserve signature landmarks when sharing the skyscraper GLB archetype
          if (style === 'beveled_tower') {
            const finMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, h, 0.9)), neonFinMat);
            finMesh.position.set(w / 2 + 0.6, h / 2, d / 2 + 0.6);
            bldgGroup.add(finMesh);
          } else if (style === 'twin_tower_south') {
            const bridgeMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8, 6, 44)), buildingMat);
            bridgeMesh.position.set(0, 45, -22);
            bridgeMesh.castShadow = true;
            bldgGroup.add(bridgeMesh);
          }
          // Only add a beacon for archetypes that lack a built-in GLB beacon
          if (h > 45 && mappedAssetId !== 'hive_building_skyscraper' && mappedAssetId !== 'hive_building_rotunda') {
            const beacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
            beacon.position.y = h + 1.4;
            bldgGroup.add(beacon);
          }
          obstacleMeshes.add(bldgGroup);
          return;
        }

        if (obs.type === 'cylinder') {
          const rad = obs.radius || 24;
          const baseH = 9;
          const baseMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad * 1.08, rad * 1.08, baseH, 22)), decoPodiumMat);
          baseMesh.position.y = baseH / 2;
          baseMesh.castShadow = true;
          baseMesh.receiveShadow = true;
          bldgGroup.add(baseMesh);

          const towerH = h - baseH - 8;
          const towerMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad, rad, towerH, 22)), glassTowerMat);
          towerMesh.position.y = baseH + towerH / 2;
          towerMesh.castShadow = true;
          towerMesh.receiveShadow = true;
          bldgGroup.add(towerMesh);

          const deckMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad * 1.18, rad * 1.18, 2.5, 22)), roofMat);
          deckMesh.position.y = baseH + towerH - 4;
          bldgGroup.add(deckMesh);

          const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad * 0.9, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)), roofMat);
          dome.position.y = h - 8;
          bldgGroup.add(dome);

          const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.6, 14, 6)), industrialMat);
          spire.position.y = h + 3;
          bldgGroup.add(spire);
          const beacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
          beacon.position.y = h + 10.5;
          bldgGroup.add(beacon);
        } else if (style === 'stepped_deco') {
          const t1H = 24;
          const t1Mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 1.05, t1H, d * 1.05)), decoPodiumMat);
          t1Mesh.position.y = t1H / 2;
          t1Mesh.castShadow = true;
          t1Mesh.receiveShadow = true;
          bldgGroup.add(t1Mesh);

          const t2H = h * 0.52;
          const t2Mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.82, t2H, d * 0.82)), decoStoneMat);
          t2Mesh.position.y = t1H + t2H / 2;
          t2Mesh.castShadow = true;
          t2Mesh.receiveShadow = true;
          bldgGroup.add(t2Mesh);

          const t3H = Math.max(8, h - t1H - t2H - 12);
          const t3Mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.58, t3H, d * 0.58)), decoStoneMat);
          t3Mesh.position.y = t1H + t2H + t3H / 2;
          t3Mesh.castShadow = true;
          t3Mesh.receiveShadow = true;
          bldgGroup.add(t3Mesh);

          const crownMesh = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(w * 0.38, 12, 4)), roofMat);
          crownMesh.position.y = h - 6;
          crownMesh.rotation.y = Math.PI / 4;
          bldgGroup.add(crownMesh);

          const beacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
          beacon.position.y = h + 1.5;
          bldgGroup.add(beacon);
        } else if (style === 'helipad_commercial') {
          const mainMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), buildingMat);
          mainMesh.position.y = h / 2;
          mainMesh.castShadow = true;
          mainMesh.receiveShadow = true;
          bldgGroup.add(mainMesh);

          // Anti-z-fighting stepped vertical clearances on helipad deck/markings
          const padW = Math.min(w * 0.78, d * 0.78);
          const padMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(padW, 1.4, padW)), helipadDeckMat);
          padMesh.position.y = h + 0.7;
          padMesh.receiveShadow = true;
          bldgGroup.add(padMesh);

          const borderGeo = trackGeo(new THREE.RingGeometry(padW * 0.38, padW * 0.44, 4));
          borderGeo.rotateX(-Math.PI / 2);
          borderGeo.rotateY(Math.PI / 4);
          const borderMesh = new THREE.Mesh(borderGeo, helipadYellowMat);
          borderMesh.position.y = h + 1.55;
          bldgGroup.add(borderMesh);

          const hBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(padW * 0.42, 0.12, padW * 0.1)), helipadWhiteMat);
          hBar.position.y = h + 1.65;
          const hLeg1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(padW * 0.1, 0.12, padW * 0.48)), helipadWhiteMat);
          hLeg1.position.set(-padW * 0.19, h + 1.65, 0);
          const hLeg2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(padW * 0.1, 0.12, padW * 0.48)), helipadWhiteMat);
          hLeg2.position.set(padW * 0.19, h + 1.65, 0);
          bldgGroup.add(hBar, hLeg1, hLeg2);

          const padOffset = padW * 0.45;
          [[-padOffset, -padOffset], [padOffset, -padOffset], [-padOffset, padOffset], [padOffset, padOffset]].forEach(([px, pz]) => {
            const light = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 6, 6)), helipadGreenLightMat);
            light.position.set(px, h + 1.85, pz);
            bldgGroup.add(light);
          });
        } else if (style === 'beveled_tower') {
          const mainMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), glassTowerMat);
          mainMesh.position.y = h / 2;
          mainMesh.castShadow = true;
          mainMesh.receiveShadow = true;
          bldgGroup.add(mainMesh);

          const finMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, h, 0.9)), neonFinMat);
          finMesh.position.set(w / 2 + 0.55, h / 2, d / 2 + 0.55);
          bldgGroup.add(finMesh);

          const pentMesh = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(w * 0.45, 12, 4)), roofMat);
          pentMesh.position.set(0, h + 6, 0);
          pentMesh.rotation.y = Math.PI / 4;
          bldgGroup.add(pentMesh);
        } else if (style === 'twin_tower_north' || style === 'twin_tower_south') {
          const mainMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), glassTowerMat);
          mainMesh.position.y = h / 2;
          mainMesh.castShadow = true;
          mainMesh.receiveShadow = true;
          bldgGroup.add(mainMesh);

          if (style === 'twin_tower_south') {
            const bridgeMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8, 6, 44)), buildingMat);
            bridgeMesh.position.set(0, 45, -22);
            bridgeMesh.castShadow = true;
            bldgGroup.add(bridgeMesh);
          }

          const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.45, 15, 6)), industrialMat);
          mast.position.set(0, h + 7.5, 0);
          bldgGroup.add(mast);
          const beacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
          beacon.position.set(0, h + 15.5, 0);
          bldgGroup.add(beacon);
        } else {
          const podiumH = 8;
          const podium = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 1.06, podiumH, d * 1.06)), decoPodiumMat);
          podium.position.y = podiumH / 2;
          podium.castShadow = true;
          podium.receiveShadow = true;
          bldgGroup.add(podium);

          const towerH = Math.max(6, h - podiumH);
          const mainMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, towerH, d)), glassTowerMat);
          mainMesh.position.y = podiumH + towerH / 2;
          mainMesh.castShadow = true;
          mainMesh.receiveShadow = true;
          bldgGroup.add(mainMesh);

          const pentH = Math.min(8, h * 0.12);
          const penthouse = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.45, pentH, d * 0.45)), roofMat);
          penthouse.position.set(0, h + pentH / 2, 0);
          bldgGroup.add(penthouse);

          if (h > 45) {
            const mastH = 14;
            const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.45, mastH, 6)), industrialMat);
            mast.position.set(0, h + pentH + mastH / 2, 0);
            bldgGroup.add(mast);
            const beacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
            beacon.position.set(0, h + pentH + mastH + 0.6, 0);
            bldgGroup.add(beacon);
          }

          // Slightly expanded wireframe edges so they never z-fight building faces
          const edges = trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(w * 1.008, h * 1.004, d * 1.008)));
          const wireframe = new THREE.LineSegments(edges, hazardEdgeMat);
          wireframe.position.y = h / 2;
          bldgGroup.add(wireframe);
        }

        obstacleMeshes.add(bldgGroup);
      });
    }

    // ===================== INSTANCED SCENARIO PROPS =====================
    const rand = mulberry32(scId === 'GRID-07' ? 101 : scId === 'VAL-B9' ? 202 : scId === 'IND-TF3' ? 303 : 404);

    if (scId === 'GRID-07') {
      // 1. Collect deterministic park & boulevard tree transforms -> ONE InstancedMesh set!
      const treeTransforms: InstanceTransform[] = [];
      for (let i = 0; i < 34; i++) {
        const tx = -18 + rand() * 115;
        const tz = -28 + rand() * 105;
        if (Math.hypot(tx - 40, tz - 25) < 16) continue;
        // Keep canopies strictly clear of landing pad at (0, 0)
        if (Math.hypot(tx, tz) < 10) continue;
        treeTransforms.push({ x: tx, y: 0, z: tz, rotY: rand() * Math.PI * 2, sx: 0.9 + rand() * 0.45 });
      }

      const avenueCoords = [-380, -200, -50, 130, 310, 470];
      const streetCoords = [-390, -220, -60, 110, 270, 420];
      avenueCoords.forEach((ax) => {
        for (let z = -350; z <= 380; z += 56) {
          if (streetCoords.some((sz) => Math.abs(z - sz) < 22)) continue;
          if (ax >= -35 && ax <= 115 && z >= -45 && z <= 95) continue;
          treeTransforms.push({ x: ax - 17, y: 0, z, rotY: rand() * Math.PI * 2, sx: 0.78 + rand() * 0.25 });
          treeTransforms.push({ x: ax + 17, y: 0, z, rotY: rand() * Math.PI * 2, sx: 0.78 + rand() * 0.25 });
        }
      });
      addInstancedAsset(propsGroup, 'hive_tree_deciduous', treeTransforms, deciduousFallbackParts, true, false);

      // 2. Lush instanced field of 240 grass tufts in Central Park (1 draw call, zero blinking!)
      const grassTransforms: InstanceTransform[] = [];
      for (let i = 0; i < 240; i++) {
        const gx = -21 + rand() * 122;
        const gz = -31 + rand() * 112;
        if (Math.hypot(gx - 40, gz - 25) < 14) continue;
        // Keep clear of the diagonal cross paths
        const dx = Math.abs((gx - 40) / 65 - (gz - 25) / 60);
        const dx2 = Math.abs((gx - 40) / 65 + (gz - 25) / 60);
        if (dx < 0.08 || dx2 < 0.08) continue;
        grassTransforms.push({
          x: gx,
          y: 0.02,
          z: gz,
          rotY: rand() * Math.PI * 2,
          sx: 1.3 + rand() * 0.6,
          sy: 1.5 + rand() * 0.8,
        });
      }
      addInstancedAsset(propsGroup, 'hive_grass_tuft', grassTransforms, grassFallbackParts, false, false);

      // 3. Instanced avenue street lamps
      const lampTransforms: InstanceTransform[] = [];
      avenueCoords.forEach((ax) => {
        for (let z = -340; z <= 360; z += 76) {
          if (ax >= -35 && ax <= 115 && z >= -45 && z <= 95) continue;
          lampTransforms.push({ x: ax - 17, y: 0, z, rotY: 0, sx: 1 });
          lampTransforms.push({ x: ax + 17, y: 0, z, rotY: Math.PI, sx: 1 });
        }
      });
      addInstancedAsset(propsGroup, 'hive_street_lamp', lampTransforms, lampFallbackParts, false, false);

      // 4. Central Park Fountain at (40, 0, 25) with clear vertical separation (zero z-fighting!)
      const fountainGlb = tryCloneFittedGlb('hive_park_fountain', 19, 6.2, 19, true);
      if (fountainGlb) {
        fountainGlb.position.set(40, 0.04, 25);
        propsGroup.add(fountainGlb);
      } else {
        const fg = new THREE.Group();
        fg.position.set(40, 0, 25);

        const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.62, metalness: 0.08 }));
        const basinFloor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(9.6, 10.6, 0.6, 24)), rimMat);
        basinFloor.position.y = 0.3;
        basinFloor.receiveShadow = true;
        fg.add(basinFloor);

        const basinRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(9.8, 0.65, 10, 28)), rimMat);
        basinRim.rotation.x = Math.PI / 2;
        basinRim.position.y = 1.05;
        fg.add(basinRim);

        const waterMat = trackMat(new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          metalness: 0.4,
          roughness: 0.14,
          transparent: true,
          opacity: 0.88,
          emissive: 0x0c4a6e,
          emissiveIntensity: 0.35,
        }));
        const waterDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(9.1, 9.1, 0.22, 24)), waterMat);
        waterDisc.position.y = 1.08;
        fg.add(waterDisc);

        const pillar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.8, 4.6, 12)), rimMat);
        pillar.position.y = 2.6;
        pillar.castShadow = true;
        fg.add(pillar);

        const finial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.95, 12, 10)), waterMat);
        finial.position.y = 5.2;
        fg.add(finial);
        propsGroup.add(fg);
      }

      // Park lawn landing pad at (0, 0) and NW park plaza relay tower at (-14, -22), clear of BLD-HLP-01
      addScenarioInfrastructure(0, 0, -14, -22);
    } else if (scId === 'VAL-B9') {
      const coniferTransforms: InstanceTransform[] = [];
      for (let i = 0; i < 120; i++) {
        const tx = (rand() - 0.5) * 780;
        const tz = (rand() - 0.5) * 780;
        if (Math.abs(tx) < 55 && Math.abs(tz) < 55) continue;
        coniferTransforms.push({
          x: tx,
          y: getTerrainElevation(tx, tz, scId),
          z: tz,
          rotY: rand() * Math.PI * 2,
          sx: 0.72 + rand() * 0.55,
        });
      }
      addInstancedAsset(propsGroup, 'hive_tree_conifer', coniferTransforms, coniferFallbackParts, true, false);

      const boulderTransforms: InstanceTransform[] = [];
      for (let i = 0; i < 55; i++) {
        const bx = (rand() - 0.5) * 680;
        const bz = (rand() - 0.5) * 680;
        if (Math.abs(bx) < 35 && Math.abs(bz) < 35) continue;
        boulderTransforms.push({
          x: bx,
          y: getTerrainElevation(bx, bz, scId),
          z: bz,
          rotY: rand() * Math.PI * 2,
          sx: 0.8 + rand() * 1.4,
          sy: 0.65 + rand() * 0.85,
        });
      }
      addInstancedAsset(propsGroup, 'hive_rock_boulder', boulderTransforms, boulderFallbackParts, true, true);

      const valleyGrass: InstanceTransform[] = [];
      for (let i = 0; i < 80; i++) {
        const gx = (rand() - 0.5) * 160;
        const gz = (rand() - 0.5) * 160;
        valleyGrass.push({ x: gx, y: getTerrainElevation(gx, gz, scId), z: gz, rotY: rand() * Math.PI * 2, sx: 0.9 + rand() * 0.6 });
      }
      addInstancedAsset(propsGroup, 'hive_grass_tuft', valleyGrass, grassFallbackParts, false, false);

      const tent1Y = getTerrainElevation(15, 10, scId);
      const tent1Glb = tryCloneFittedGlb('hive_rescue_tent', 10, 4.5, 10, true);
      if (tent1Glb) {
        tent1Glb.position.set(15, tent1Y, 10);
        tent1Glb.rotation.y = Math.PI / 4;
        propsGroup.add(tent1Glb);
      } else {
        const tentMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.55 }));
        const tent1 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(5, 4, 4)), tentMat);
        tent1.position.set(15, tent1Y + 2, 10);
        tent1.rotation.y = Math.PI / 4;
        propsGroup.add(tent1);
      }

      const tent2Y = getTerrainElevation(28, 18, scId);
      const tent2Glb = tryCloneFittedGlb('hive_rescue_tent', 8, 3.8, 8, true);
      if (tent2Glb) {
        tent2Glb.position.set(28, tent2Y, 18);
        tent2Glb.rotation.y = Math.PI / 3;
        propsGroup.add(tent2Glb);
      } else {
        const orangeTentMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf5b84b, roughness: 0.45 }));
        const tent2 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4, 3.5, 4)), orangeTentMat);
        tent2.position.set(28, tent2Y + 1.75, 18);
        tent2.rotation.y = Math.PI / 3;
        propsGroup.add(tent2);
      }

      addScenarioInfrastructure(0, 0, -90, -85);
    } else if (scId === 'IND-TF3') {
      const pipeRackTemplate = useGlbEnabled ? getCachedAssetTemplate('hive_pipe_rack') : null;
      let usedGlbPipeRack = false;
      if (pipeRackTemplate) {
        pipeRackTemplate.updateMatrixWorld(true);
        _box.setFromObject(pipeRackTemplate);
        if (!_box.isEmpty()) {
          _box.getSize(_size);
          const longIsX = _size.x >= _size.z;
          const rawLen = Math.max(_size.x, _size.z, 8);
          const targetSpan = 520;
          const segCount = Math.max(4, Math.min(26, Math.round(targetSpan / Math.min(Math.max(rawLen, 20), 65))));
          const segLen = targetSpan / segCount;
          const scaleAlong = segLen / rawLen;
          const pipeTransforms: InstanceTransform[] = [];
          for (let i = 0; i < segCount; i++) {
            pipeTransforms.push({
              x: -targetSpan / 2 + (i + 0.5) * segLen,
              y: 0,
              z: -40,
              rotY: longIsX ? 0 : Math.PI / 2,
              sx: longIsX ? scaleAlong : 1,
              sy: 1,
              sz: longIsX ? 1 : scaleAlong,
            });
          }
          usedGlbPipeRack = addInstancedAsset(propsGroup, 'hive_pipe_rack', pipeTransforms, [], true, false);
        }
      }
      if (!usedGlbPipeRack) {
        const pipeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7b8ea3, metalness: 0.72, roughness: 0.28 }));
        const trestleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b495c, metalness: 0.55, roughness: 0.55 }));
        for (let r = 0; r < 3; r++) {
          const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 520, 10));
          pipeGeo.rotateZ(Math.PI / 2);
          const pipe = new THREE.Mesh(pipeGeo, pipeMat);
          pipe.position.set(0, 6 + r * 2.5, -40);
          propsGroup.add(pipe);
        }
        for (let px = -240; px <= 240; px += 48) {
          const bent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 12, 4.0)), trestleMat);
          bent.position.set(px, 6, -40);
          propsGroup.add(bent);
        }
      }
      const lamps: InstanceTransform[] = [];
      for (let z = -320; z <= 320; z += 80) {
        lamps.push({ x: -18, y: 0, z, rotY: 0, sx: 1 });
        lamps.push({ x: 18, y: 0, z, rotY: Math.PI, sx: 1 });
      }
      addInstancedAsset(propsGroup, 'hive_street_lamp', lamps, lampFallbackParts, false, false);
      // Crisp high-res tiled hazard stripe decals (avoids blurry 1024px ground texture stripes up close)
      const hazardCanvas = document.createElement('canvas');
      hazardCanvas.width = 64;
      hazardCanvas.height = 64;
      const hCtx = hazardCanvas.getContext('2d')!;
      hCtx.fillStyle = '#f5b84b';
      hCtx.fillRect(0, 0, 64, 64);
      hCtx.fillStyle = '#111827';
      hCtx.beginPath();
      hCtx.moveTo(0, 64); hCtx.lineTo(32, 64); hCtx.lineTo(64, 32); hCtx.lineTo(64, 0);
      hCtx.closePath();
      hCtx.fill();
      hCtx.beginPath();
      hCtx.moveTo(0, 32); hCtx.lineTo(32, 0); hCtx.lineTo(0, 0);
      hCtx.closePath();
      hCtx.fill();
      const hazardAreas = [
        { x: 50, z: -25, w: 60, d: 20 },
        { x: -60, z: -20, w: 40, d: 15 },
        { x: 0, z: 55, w: 50, d: 15 },
      ];
      hazardAreas.forEach((ca) => {
        const tex = new THREE.CanvasTexture(hazardCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(Math.max(1, ca.w / 6), Math.max(1, ca.d / 6));
        tex.anisotropy = 4;
        trackTex(tex);
        const decalMat = trackMat(new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.78,
          metalness: 0.08,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }));
        const decal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ca.w, ca.d)), decalMat);
        decal.rotation.x = -Math.PI / 2;
        decal.position.set(ca.x, 0.05, ca.z);
        decal.receiveShadow = true;
        propsGroup.add(decal);
      });
      // Clear of IND-BLD-01 (x:0,z:20,w:68,d:46) and IND-BLD-02 (x:-60,z:-20,w:42,d:38)
      addScenarioInfrastructure(0, -18, -105, -20);
    } else if (scId === 'MAR-16') {
      const subseaMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.6, roughness: 0.35 }));
      [-1, 1].forEach((dir) => {
        const wellGlb = tryCloneFittedGlb('hive_subsea_wellhead', 12, 4, 12, false);
        if (wellGlb) {
          wellGlb.position.set(dir * 50, 0, dir * 45);
          propsGroup.add(wellGlb);
        } else {
          const wellhead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12, 4, 12)), subseaMat);
          wellhead.position.set(dir * 50, 2, dir * 45);
          propsGroup.add(wellhead);
        }
      });
    } else if (scId === 'BENCH-01') {
      // ALL runway lights & threshold bars rendered in just 2 InstancedMesh draw calls!
      const edgeLightTransforms: InstanceTransform[] = [];
      for (let rx = -580; rx <= 580; rx += 40) {
        edgeLightTransforms.push({ x: rx, y: 0.45, z: -26.5 });
        edgeLightTransforms.push({ x: rx, y: 0.45, z: 26.5 });
      }
      const edgeLightGeo = trackGeo(new THREE.SphereGeometry(0.4, 6, 6));
      addInstancedAsset(propsGroup, 'hive_runway_light', edgeLightTransforms, [{ geometry: edgeLightGeo, material: whiteBeaconMat, castShadow: false }], false, false);

      const greenThresholdMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 3.5 }));
      const thresholdTransforms: InstanceTransform[] = [];
      [-600, 600].forEach((rx) => {
        for (let rz = -25; rz <= 25; rz += 5) {
          thresholdTransforms.push({ x: rx, y: 0.45, z: rz });
        }
      });
      addInstancedAsset(propsGroup, '__runway_threshold_light', thresholdTransforms, [{ geometry: edgeLightGeo, material: greenThresholdMat, castShadow: false }], false, false);

      const lamps: InstanceTransform[] = [];
      for (let lx = -220; lx <= 220; lx += 88) {
        lamps.push({ x: lx, y: 0, z: 105, rotY: 0, sx: 1 });
      }
      addInstancedAsset(propsGroup, 'hive_street_lamp', lamps, lampFallbackParts, false, false);
      addScenarioInfrastructure(0, 75, -145, -145);
    }
  }

  buildObstaclesAndProps(scenarioId, initialObstacles);

  // 4. Dynamic Peer Communication Links (LineSegments)
  const MAX_LINKS = 500;
  const linkPositions = new Float32Array(MAX_LINKS * 2 * 3);
  const linkColors = new Float32Array(MAX_LINKS * 2 * 3);
  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute('position', new THREE.BufferAttribute(linkPositions, 3));
  linkGeo.setAttribute('color', new THREE.BufferAttribute(linkColors, 3));

  const linkMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
  });
  const linksMesh = new THREE.LineSegments(linkGeo, linkMat);
  group.add(linksMesh);

  // 5. Dynamic Flight Trails
  const trailsGroup = new THREE.Group();
  trailsGroup.name = 'trails_group';
  group.add(trailsGroup);

  return {
    group,
    terrainMesh,
    terrainMat,
    obstacleMeshes,
    linksMesh,
    trailsGroup,
    updateLinks(drones, showLinks) {
      if (!showLinks) {
        linksMesh.visible = false;
        return;
      }
      linksMesh.visible = true;
      const posAttr = linkGeo.attributes.position as THREE.BufferAttribute;
      const colAttr = linkGeo.attributes.color as THREE.BufferAttribute;
      let lineIdx = 0;
      const commDistSq = 60 * 60;

      for (let i = 0; i < drones.length; i++) {
        const d1 = drones[i];
        if (d1.isFaulted) continue;
        for (let j = i + 1; j < drones.length; j++) {
          if (lineIdx >= MAX_LINKS) break;
          const d2 = drones[j];
          if (d2.isFaulted) continue;
          const dx = d1.position.x - d2.position.x;
          const dy = d1.position.y - d2.position.y;
          const dz = d1.position.z - d2.position.z;
          if (dx * dx + dy * dy + dz * dz < commDistSq) {
            posAttr.setXYZ(lineIdx * 2, d1.position.x, d1.position.y, d1.position.z);
            colAttr.setXYZ(lineIdx * 2, 0.32, 0.87, 0.64);
            posAttr.setXYZ(lineIdx * 2 + 1, d2.position.x, d2.position.y, d2.position.z);
            colAttr.setXYZ(lineIdx * 2 + 1, 0.27, 0.73, 0.96);
            lineIdx++;
          }
        }
      }
      linkGeo.setDrawRange(0, lineIdx * 2);
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    },
    updateTrails(drones, showTrails) {
      if (!showTrails) {
        trailsGroup.visible = false;
        return;
      }
      trailsGroup.visible = true;

      while (trailsGroup.children.length < drones.length) {
        const trailGeo = new THREE.BufferGeometry();
        trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(50 * 3), 3));
        const trailMat = new THREE.LineBasicMaterial({ color: 0x45b9f4, transparent: true, opacity: 0.38 });
        trailsGroup.add(new THREE.Line(trailGeo, trailMat));
      }

      for (let idx = 0; idx < drones.length; idx++) {
        const d = drones[idx];
        const line = trailsGroup.children[idx] as THREE.Line;
        if (!line) continue;
        if (!d.trail || d.trail.length < 2) {
          line.visible = false;
          continue;
        }
        line.visible = true;
        const posAttr = line.geometry.attributes.position as THREE.BufferAttribute;
        const len = Math.min(d.trail.length, 50);
        for (let t = 0; t < len; t++) {
          const pt = d.trail[t];
          posAttr.setXYZ(t, pt.x, pt.y, pt.z);
        }
        line.geometry.setDrawRange(0, len);
        posAttr.needsUpdate = true;
        (line.material as THREE.LineBasicMaterial).color.setHex(d.isFaulted ? 0xf06b72 : 0x45b9f4);
      }
      for (let idx = drones.length; idx < trailsGroup.children.length; idx++) {
        trailsGroup.children[idx].visible = false;
      }
    },
    rebuildEnvironment(scId, newObstacles) {
      currentScenarioId = scId;
      currentObstacles = newObstacles;
      group.userData.scenarioId = scId;

      applyHeightmap(terrainGeo, scId);
      const oldMap = terrainMat.map;
      const oldRough = terrainMat.roughnessMap;
      terrainMat.map = createProceduralTerrainTexture(scId);
      terrainMat.roughnessMap = createProceduralTerrainRoughnessMap(scId);
      oldMap?.dispose();
      oldRough?.dispose();
      terrainMat.needsUpdate = true;
      horizonSkirtMat.color.setHex(getSkirtColorHex(scId));
      horizonSkirtMesh.position.y = scId === 'VAL-B9' ? -2.0 : -0.35;

      buildObstaclesAndProps(scId, newObstacles);
    },
    updateGlbAssets(useGlb) {
      useGlbEnabled = useGlb;
      buildObstaclesAndProps(currentScenarioId, currentObstacles);
    },
    dispose() {
      clearObstaclesAndProps();
      terrainMat.map?.dispose();
      terrainMat.roughnessMap?.dispose();
      terrainMat.bumpMap?.dispose();
      terrainMat.dispose();
      terrainGeo.dispose();
      horizonSkirtMat.dispose();
      horizonSkirtGeo.dispose();
      linkGeo.dispose();
      linkMat.dispose();
      while (trailsGroup.children.length > 0) {
        const line = trailsGroup.children[0] as THREE.Line;
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
        trailsGroup.remove(line);
      }
    },
  };
}

export interface WeatherSystem3D {
  group: THREE.Group;
  rainPoints: THREE.Points;
  groundMist: THREE.Mesh;
  updateGlbAssets(useGlb: boolean): void;
  update(
    dt: number,
    weather: WeatherCondition,
    cameraPos: THREE.Vector3,
    scene: THREE.Scene,
    sunLight?: THREE.DirectionalLight,
    ambientLight?: THREE.HemisphereLight,
    terrainMat?: THREE.MeshStandardMaterial,
    ambientBaseOverride?: number,
  ): void;
  dispose(): void;
}

const _targetFogColor = new THREE.Color();
const _targetSkyColor = new THREE.Color();
const _wPos = new THREE.Vector3();
const _wQuat = new THREE.Quaternion();
const _wScale = new THREE.Vector3();
const _wTargetMat = new THREE.Matrix4();
const _wFinalMat = new THREE.Matrix4();
const _wRainQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.04, 0, -0.09));
const _wBox = new THREE.Box3();
const _wSize = new THREE.Vector3();

interface WeatherLayerItem {
  ox: number;
  oy: number;
  oz: number;
  rotY: number;
  sx: number;
  sy: number;
  sz: number;
  vx: number;
  vz: number;
}

interface InstancedWeatherLayer {
  group: THREE.Group;
  meshes: THREE.InstancedMesh[];
  localMatrices: THREE.Matrix4[];
  materials: Array<THREE.Material & { opacity: number }>;
  baseOpacities: number[];
  items: WeatherLayerItem[];
  wrapSpan: number;
}

function makeTranslucentMaterialClone(
  source: THREE.Material,
  baseOpacity: number,
  depthWrite: boolean,
): THREE.Material & { opacity: number } {
  const cloned = source.clone() as THREE.Material & { opacity: number };
  cloned.transparent = true;
  cloned.depthWrite = depthWrite;
  cloned.opacity = baseOpacity;
  return cloned;
}

export function createWeatherSystem(): WeatherSystem3D {
  const group = new THREE.Group();
  group.name = 'weather_system';

  // Procedural rain fallback (active in PROC/ECO mode)
  const rainCanvas = document.createElement('canvas');
  rainCanvas.width = 16;
  rainCanvas.height = 64;
  const rCtx = rainCanvas.getContext('2d')!;
  const rGrad = rCtx.createLinearGradient(8, 0, 8, 64);
  rGrad.addColorStop(0, 'rgba(160, 215, 255, 0.0)');
  rGrad.addColorStop(0.35, 'rgba(180, 230, 255, 0.35)');
  rGrad.addColorStop(0.85, 'rgba(235, 248, 255, 0.9)');
  rGrad.addColorStop(1, 'rgba(255, 255, 255, 0.98)');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(6, 0, 4, 64);
  const rainTex = new THREE.CanvasTexture(rainCanvas);

  const RAIN_COUNT = 2200;
  const rainPositions = new Float32Array(RAIN_COUNT * 3);
  const rainVelocities = new Float32Array(RAIN_COUNT);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainPositions[i * 3 + 0] = (Math.random() - 0.5) * 320;
    rainPositions[i * 3 + 1] = Math.random() * 140;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 320;
    rainVelocities[i] = 75 + Math.random() * 35;
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    map: rainTex,
    size: 2.8,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: 0xcde8ff,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  group.add(rainPoints);

  // Procedural ground mist fallback (active in PROC/ECO mode)
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 128;
  mistCanvas.height = 128;
  const mCtx = mistCanvas.getContext('2d')!;
  const mGrad = mCtx.createRadialGradient(64, 64, 6, 64, 64, 64);
  mGrad.addColorStop(0, 'rgba(195, 215, 235, 0.5)');
  mGrad.addColorStop(0.5, 'rgba(175, 195, 215, 0.25)');
  mGrad.addColorStop(1, 'rgba(140, 165, 190, 0.0)');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 128, 128);
  const mistTex = new THREE.CanvasTexture(mistCanvas);

  const mistGeo = new THREE.PlaneGeometry(1200, 1200);
  mistGeo.rotateX(-Math.PI / 2);
  const mistMat = new THREE.MeshBasicMaterial({
    map: mistTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const groundMist = new THREE.Mesh(mistGeo, mistMat);
  groundMist.position.y = 12;
  groundMist.visible = false;
  group.add(groundMist);

  // Dynamic GLB / instanced weather containers (never hold AssetPipeline template geometries in disposal sets!)
  const dynamicGroup = new THREE.Group();
  dynamicGroup.name = 'weather_dynamic_layers';
  group.add(dynamicGroup);

  const ownedProcGeos = new Set<THREE.BufferGeometry>();
  const ownedMats = new Set<THREE.Material>();

  const trackProcGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedProcGeos.add(g);
    return g;
  };
  const trackOwnedMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.add(m);
    return m;
  };

  let fairCloudLayer: InstancedWeatherLayer | null = null;
  let stormCloudLayer: InstancedWeatherLayer | null = null;
  let fogBankLayer: InstancedWeatherLayer | null = null;
  let rainGlbMesh: THREE.InstancedMesh | null = null;
  let rainGlbLocalMat: THREE.Matrix4 | null = null;
  let lightningBoltObj: THREE.Object3D | null = null;
  let useGlbWeather = false;

  // Zero-GC state arrays for 900 instanced GLB raindrops
  const RAIN_GLB_COUNT = 900;
  const rainGlbX = new Float32Array(RAIN_GLB_COUNT);
  const rainGlbY = new Float32Array(RAIN_GLB_COUNT);
  const rainGlbZ = new Float32Array(RAIN_GLB_COUNT);
  const rainGlbVy = new Float32Array(RAIN_GLB_COUNT);
  const rainGlbScaleX = new Float32Array(RAIN_GLB_COUNT);
  const rainGlbScaleY = new Float32Array(RAIN_GLB_COUNT);
  let rainGlbInitialized = false;
  let rainBaseStretchX = 0.12;
  let rainBaseStretchY = 2.8;

  const initRainGlbPositions = (centerX: number, centerZ: number) => {
    const rand = mulberry32(808);
    for (let i = 0; i < RAIN_GLB_COUNT; i++) {
      rainGlbX[i] = centerX + (rand() - 0.5) * 320;
      rainGlbY[i] = rand() * 140;
      rainGlbZ[i] = centerZ + (rand() - 0.5) * 320;
      rainGlbVy[i] = 78 + rand() * 38;
      rainGlbScaleX[i] = rainBaseStretchX * (0.75 + rand() * 0.5);
      rainGlbScaleY[i] = rainBaseStretchY * (0.7 + rand() * 0.7);
    }
    rainGlbInitialized = true;
  };

  function createWeatherItems(
    count: number,
    minR: number,
    maxR: number,
    minY: number,
    maxY: number,
    scaleMin: number,
    scaleMax: number,
    speedXBase: number,
    speedZBase: number,
    seed: number,
  ): WeatherLayerItem[] {
    const rand = mulberry32(seed);
    const items: WeatherLayerItem[] = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.45;
      const dist = minR + rand() * (maxR - minR);
      const s = scaleMin + rand() * (scaleMax - scaleMin);
      items.push({
        ox: Math.cos(ang) * dist,
        oy: minY + rand() * (maxY - minY),
        oz: Math.sin(ang) * dist,
        rotY: rand() * Math.PI * 2,
        sx: s,
        sy: s * (0.85 + rand() * 0.3),
        sz: s * (0.85 + rand() * 0.3),
        vx: speedXBase * (0.7 + rand() * 0.6),
        vz: speedZBase * (0.7 + rand() * 0.6),
      });
    }
    return items;
  }

  function buildInstancedLayer(
    name: string,
    assetId: string,
    useGlb: boolean,
    items: WeatherLayerItem[],
    wrapSpan: number,
    baseOpacity: number,
    depthWrite: boolean,
    fallbackFactory: () => Array<{ geometry: THREE.BufferGeometry; material: THREE.Material; localMatrix: THREE.Matrix4 }>,
    tintHex?: number,
  ): InstancedWeatherLayer {
    const layerGroup = new THREE.Group();
    layerGroup.name = name;
    const meshes: THREE.InstancedMesh[] = [];
    const localMatrices: THREE.Matrix4[] = [];
    const materials: Array<THREE.Material & { opacity: number }> = [];
    const baseOpacities: number[] = [];

    const glbParts = useGlb ? extractInstancedParts(assetId) : null;
    const parts = glbParts && glbParts.length > 0 ? glbParts : fallbackFactory();

    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      const mat = trackOwnedMat(makeTranslucentMaterialClone(part.material, 0, depthWrite));
      if (tintHex !== undefined && 'color' in mat && (mat as THREE.MeshStandardMaterial).color) {
        (mat as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(tintHex));
      }
      const inst = new THREE.InstancedMesh(part.geometry, mat, items.length);
      inst.castShadow = false;
      inst.receiveShadow = false;
      inst.frustumCulled = false;
      inst.name = `${name}_part_${p}`;
      layerGroup.add(inst);
      meshes.push(inst);
      localMatrices.push(part.localMatrix.clone());
      materials.push(mat);
      baseOpacities.push(baseOpacity);
    }

    dynamicGroup.add(layerGroup);
    return {
      group: layerGroup,
      meshes,
      localMatrices,
      materials,
      baseOpacities,
      items,
      wrapSpan,
    };
  }

  function updateLayerTransforms(layer: InstancedWeatherLayer, cameraPos: THREE.Vector3, dt: number, fadeFactor: number) {
    const show = fadeFactor > 0.01;
    layer.group.visible = show;
    if (!show) return;

    for (let m = 0; m < layer.materials.length; m++) {
      layer.materials[m].opacity = layer.baseOpacities[m] * fadeFactor;
    }

    const half = layer.wrapSpan * 0.5;
    for (let i = 0; i < layer.items.length; i++) {
      const it = layer.items[i];
      it.ox += it.vx * dt;
      it.oz += it.vz * dt;
      if (it.ox > half) it.ox -= layer.wrapSpan;
      else if (it.ox < -half) it.ox += layer.wrapSpan;
      if (it.oz > half) it.oz -= layer.wrapSpan;
      else if (it.oz < -half) it.oz += layer.wrapSpan;

      _wPos.set(cameraPos.x + it.ox, it.oy, cameraPos.z + it.oz);
      _wQuat.setFromAxisAngle(_yAxis, it.rotY);
      _wScale.set(it.sx, it.sy, it.sz);
      _wTargetMat.compose(_wPos, _wQuat, _wScale);

      for (let m = 0; m < layer.meshes.length; m++) {
        _wFinalMat.multiplyMatrices(_wTargetMat, layer.localMatrices[m]);
        layer.meshes[m].setMatrixAt(i, _wFinalMat);
      }
    }
    for (let m = 0; m < layer.meshes.length; m++) {
      layer.meshes[m].instanceMatrix.needsUpdate = true;
    }
  }

  function clearDynamicWeather() {
    dynamicGroup.traverse((obj) => {
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        (obj as THREE.InstancedMesh).dispose();
      }
    });
    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
    }
    ownedMats.forEach((m) => m.dispose());
    ownedMats.clear();
    ownedProcGeos.forEach((g) => g.dispose());
    ownedProcGeos.clear();

    fairCloudLayer = null;
    stormCloudLayer = null;
    fogBankLayer = null;
    rainGlbMesh = null;
    rainGlbLocalMat = null;
    lightningBoltObj = null;
  }

  function buildDynamicWeather(useGlb: boolean) {
    clearDynamicWeather();
    useGlbWeather = useGlb;

    // 1. Fair Weather Cloud Ring (~8 drifting clouds at y = 145..195m)
    const fairItems = createWeatherItems(8, 190, 440, 145, 195, 0.9, 1.45, 5.5, 2.2, 1101);
    fairCloudLayer = buildInstancedLayer(
      'weather_clouds_fair',
      'hive_weather_cloud_fair',
      useGlb,
      fairItems,
      1040,
      0.88,
      false,
      () => {
        const puffGeo = trackProcGeo(new THREE.IcosahedronGeometry(18, 0));
        const puffMat = trackOwnedMat(new THREE.MeshStandardMaterial({ color: 0xcfe0f0, roughness: 0.92, flatShading: true }));
        return [
          { geometry: puffGeo, material: puffMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 0, 0) },
          { geometry: puffGeo, material: puffMat, localMatrix: new THREE.Matrix4().compose(new THREE.Vector3(16, -2, 4), new THREE.Quaternion(), new THREE.Vector3(0.75, 0.65, 0.72)) },
          { geometry: puffGeo, material: puffMat, localMatrix: new THREE.Matrix4().compose(new THREE.Vector3(-15, -3, -3), new THREE.Quaternion(), new THREE.Vector3(0.7, 0.6, 0.7)) },
        ];
      },
    );

    // 2. Storm Cloud Deck (~10 drifting overcast storm clouds at y = 125..165m)
    const stormItems = createWeatherItems(10, 140, 410, 125, 165, 1.0, 1.65, 10.5, 4.2, 2202);
    stormCloudLayer = buildInstancedLayer(
      'weather_clouds_storm',
      'hive_weather_cloud_storm',
      useGlb,
      stormItems,
      980,
      0.92,
      false,
      () => {
        const puffGeo = trackProcGeo(new THREE.IcosahedronGeometry(21, 0));
        const puffMat = trackOwnedMat(new THREE.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.96, flatShading: true }));
        return [
          { geometry: puffGeo, material: puffMat, localMatrix: new THREE.Matrix4().makeTranslation(0, 0, 0) },
          { geometry: puffGeo, material: puffMat, localMatrix: new THREE.Matrix4().compose(new THREE.Vector3(20, -2, 5), new THREE.Quaternion(), new THREE.Vector3(0.85, 0.6, 0.8)) },
          { geometry: puffGeo, material: puffMat, localMatrix: new THREE.Matrix4().compose(new THREE.Vector3(-19, -3, -4), new THREE.Quaternion(), new THREE.Vector3(0.8, 0.58, 0.78)) },
        ];
      },
      0x8b9ab0,
    );

    // Soft atmospheric ground-level fog banks (low opacity so no hard polygon saucer silhouettes appear)
    if (useGlb && extractInstancedParts('hive_weather_fog_bank')) {
      const fogItems = createWeatherItems(10, 120, 380, 4, 16, 1.35, 2.3, 6.0, 2.8, 3303);
      fogBankLayer = buildInstancedLayer(
        'weather_fog_banks',
        'hive_weather_fog_bank',
        true,
        fogItems,
        880,
        0.09,
        false,
        () => [],
      );
    }

    // 4. Instanced 3D GLB Raindrops (thin, subtle streaks with camera-proximity culling)
    if (useGlb) {
      const dropParts = extractInstancedParts('hive_weather_rain_drop');
      if (dropParts && dropParts.length > 0) {
        const part = dropParts[0];
        part.geometry.computeBoundingBox();
        const bb = part.geometry.boundingBox;
        if (bb) {
          bb.getSize(_wSize);
          rainBaseStretchX = _wSize.x > 0.001 ? Math.min(1.0, Math.max(0.18, 0.045 / _wSize.x)) : 0.35;
          rainBaseStretchY = _wSize.y > 0.001 ? Math.min(2.8, Math.max(0.5, 2.6 / _wSize.y)) : 1.0;
        }
        const dropMat = trackOwnedMat(makeTranslucentMaterialClone(part.material, 0.38, false));
        const inst = new THREE.InstancedMesh(part.geometry, dropMat, RAIN_GLB_COUNT);
        inst.castShadow = false;
        inst.receiveShadow = false;
        inst.frustumCulled = false;
        inst.visible = false;
        inst.name = 'weather_rain_glb_inst';
        dynamicGroup.add(inst);
        rainGlbMesh = inst;
        rainGlbLocalMat = part.localMatrix.clone();
        rainGlbInitialized = false;
      }
    }

    // 5. Distant Lightning Bolt (GLB clone or lightweight jagged line fallback)
    if (useGlb && getCachedAssetTemplate('hive_weather_lightning_bolt')) {
      const boltClone = cloneAssetOrFallback('hive_weather_lightning_bolt', () => new THREE.Group(), { useGlb: true });
      if (boltClone.userData?.assetSource === 'glb') {
        boltClone.updateMatrixWorld(true);
        _wBox.setFromObject(boltClone);
        if (!_wBox.isEmpty()) {
          _wBox.getSize(_wSize);
          const scale = _wSize.y > 0.01 ? 150 / _wSize.y : 1;
          boltClone.scale.setScalar(scale);
        }
        boltClone.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh && m.material && !Array.isArray(m.material)) {
            const mat = trackOwnedMat(makeTranslucentMaterialClone(m.material, 0.96, false));
            m.material = mat;
            m.castShadow = false;
            m.receiveShadow = false;
          }
        });
        boltClone.visible = false;
        boltClone.name = 'weather_lightning_glb';
        dynamicGroup.add(boltClone);
        lightningBoltObj = boltClone;
      }
    }
    if (!lightningBoltObj) {
      const boltPts = [
        new THREE.Vector3(0, 150, 0),
        new THREE.Vector3(-9, 122, 4),
        new THREE.Vector3(6, 98, -3),
        new THREE.Vector3(-12, 72, 6),
        new THREE.Vector3(4, 48, -2),
        new THREE.Vector3(-6, 22, 3),
        new THREE.Vector3(0, 0, 0),
      ];
      const boltGeo = trackProcGeo(new THREE.BufferGeometry().setFromPoints(boltPts));
      const boltMat = trackOwnedMat(new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95 }));
      const boltLine = new THREE.Line(boltGeo, boltMat);
      boltLine.visible = false;
      boltLine.name = 'weather_lightning_proc';
      dynamicGroup.add(boltLine);
      lightningBoltObj = boltLine;
    }
  }

  buildDynamicWeather(false);

  let currentFogDensity = 0.0014;
  const currentFogColor = new THREE.Color(0x132030);
  const currentSkyColor = new THREE.Color(0x111c2b);
  let currentSunIntensity = 2.4;
  let currentAmbientIntensity = 1.15;
  let currentWetnessRoughness = 0.85;
  let currentFairFade = 1.0;
  let currentStormFade = 0.0;
  let currentFogBankFade = 0.0;
  let lightningTimer = 0;
  let lightningFlashActive = false;
  let lightningDuration = 0;

  return {
    group,
    rainPoints,
    groundMist,
    updateGlbAssets(useGlb) {
      buildDynamicWeather(useGlb);
    },
    update(dt, weather, cameraPos, scene, sunLight, ambientLight, terrainMat, ambientBaseOverride) {
      const lerpSpeed = Math.min(1.0, dt * 2.8);

      let targetFogDensity = 0.00185;
      let targetFogHex = 0x152334;
      let targetSkyHex = 0x152334;
      let targetSun = 2.4;
      let targetAmbient = ambientBaseOverride ?? 1.15;
      let targetRoughness = 0.85;
      let targetMistOpacity = 0.0;
      let targetFairFade = 1.0;
      let targetStormFade = 0.0;
      let targetFogBankFade = 0.0;

      if (weather === 'rainy') {
        targetFogDensity = 0.0036;
        targetFogHex = 0x0d1522;
        targetSkyHex = 0x0d1522;
        targetSun = 1.15;
        targetAmbient = ambientBaseOverride !== undefined ? ambientBaseOverride * 0.72 : 0.8;
        targetRoughness = 0.25;
        targetMistOpacity = 0.14;
        targetFairFade = 0.0;
        targetStormFade = 1.0;
        targetFogBankFade = 0.0;
      } else if (weather === 'foggy') {
        targetFogDensity = 0.0072;
        targetFogHex = 0x202c3d;
        targetSkyHex = 0x202c3d;
        targetSun = 1.25;
        targetAmbient = ambientBaseOverride !== undefined ? ambientBaseOverride * 1.04 : 1.2;
        targetRoughness = 0.7;
        targetMistOpacity = 0.44;
        targetFairFade = 0.0;
        targetStormFade = 0.25;
        targetFogBankFade = 1.0;
      }

      currentFogDensity = THREE.MathUtils.lerp(currentFogDensity, targetFogDensity, lerpSpeed);
      if (scene.fog && scene.fog instanceof THREE.FogExp2) {
        scene.fog.density = currentFogDensity;
        _targetFogColor.setHex(targetFogHex);
        currentFogColor.lerp(_targetFogColor, lerpSpeed);
        scene.fog.color.copy(currentFogColor);
      }

      _targetSkyColor.setHex(targetSkyHex);
      currentSkyColor.lerp(_targetSkyColor, lerpSpeed);
      if (scene.background && scene.background instanceof THREE.Color) {
        scene.background.copy(currentSkyColor);
      } else {
        scene.background = currentSkyColor.clone();
      }

      currentSunIntensity = THREE.MathUtils.lerp(currentSunIntensity, targetSun, lerpSpeed);
      currentAmbientIntensity = THREE.MathUtils.lerp(currentAmbientIntensity, targetAmbient, lerpSpeed);
      currentFairFade = THREE.MathUtils.lerp(currentFairFade, targetFairFade, lerpSpeed);
      currentStormFade = THREE.MathUtils.lerp(currentStormFade, targetStormFade, lerpSpeed);
      currentFogBankFade = THREE.MathUtils.lerp(currentFogBankFade, targetFogBankFade, lerpSpeed);

      if (weather === 'rainy') {
        lightningTimer += dt;
        if (!lightningFlashActive && lightningTimer > 9.0 + Math.random() * 8.0) {
          lightningFlashActive = true;
          lightningDuration = 0.12;
          lightningTimer = 0;
          if (lightningBoltObj) {
            const ang = Math.random() * Math.PI * 2;
            const dist = 180 + Math.random() * 180;
            lightningBoltObj.position.set(
              cameraPos.x + Math.cos(ang) * dist,
              0,
              cameraPos.z + Math.sin(ang) * dist,
            );
            lightningBoltObj.rotation.y = Math.random() * Math.PI * 2;
            lightningBoltObj.visible = true;
          }
        }
        if (lightningFlashActive) {
          lightningDuration -= dt;
          if (lightningDuration <= 0) {
            lightningFlashActive = false;
            if (lightningBoltObj) lightningBoltObj.visible = false;
          }
        }
      } else {
        lightningFlashActive = false;
        if (lightningBoltObj) lightningBoltObj.visible = false;
      }

      if (sunLight) {
        sunLight.intensity = lightningFlashActive ? 4.2 : currentSunIntensity;
        sunLight.color.setHex(lightningFlashActive ? 0xe0f2fe : weather === 'rainy' ? 0x9ecaff : 0xfff6e5);
      }
      if (ambientLight) {
        ambientLight.intensity = currentAmbientIntensity;
      }
      if (terrainMat) {
        currentWetnessRoughness = THREE.MathUtils.lerp(currentWetnessRoughness, targetRoughness, lerpSpeed);
        terrainMat.roughness = currentWetnessRoughness;
        terrainMat.metalness = weather === 'rainy' ? 0.32 : 0.12;
      }

      // Cross-fade clouds & fog banks (keep subtle groundMist active in foggy mode for soft horizon blending)
      if (fairCloudLayer) updateLayerTransforms(fairCloudLayer, cameraPos, dt, currentFairFade);
      if (stormCloudLayer) updateLayerTransforms(stormCloudLayer, cameraPos, dt, currentStormFade);
      if (fogBankLayer) {
        updateLayerTransforms(fogBankLayer, cameraPos, dt, currentFogBankFade);
        mistMat.opacity = THREE.MathUtils.lerp(mistMat.opacity, targetMistOpacity * 0.65, lerpSpeed);
        groundMist.visible = mistMat.opacity > 0.01;
        if (groundMist.visible) {
          groundMist.position.x = cameraPos.x;
          groundMist.position.z = cameraPos.z;
        }
      } else {
        mistMat.opacity = THREE.MathUtils.lerp(mistMat.opacity, targetMistOpacity, lerpSpeed);
        groundMist.visible = mistMat.opacity > 0.01;
        if (groundMist.visible) {
          groundMist.position.x = cameraPos.x;
          groundMist.position.z = cameraPos.z;
        }
      }

      // Rain: single InstancedMesh in GLB mode, Points fallback in PROC/ECO mode
      if (weather === 'rainy') {
        const windDriftX = -6.0 * dt;
        const windDriftZ = 2.5 * dt;
        const spanH = 320;
        const halfSpan = spanH / 2;

        if (useGlbWeather && rainGlbMesh && rainGlbLocalMat) {
          rainPoints.visible = false;
          rainGlbMesh.visible = true;
          if (!rainGlbInitialized) {
            initRainGlbPositions(cameraPos.x, cameraPos.z);
          }

          for (let i = 0; i < RAIN_GLB_COUNT; i++) {
            let px = rainGlbX[i] + windDriftX;
            let py = rainGlbY[i] - rainGlbVy[i] * dt;
            let pz = rainGlbZ[i] + windDriftZ;
            if (py < 0 || Math.abs(px - cameraPos.x) > halfSpan || Math.abs(pz - cameraPos.z) > halfSpan) {
              px = cameraPos.x + (Math.random() - 0.5) * spanH;
              py = 115 + Math.random() * 25;
              pz = cameraPos.z + (Math.random() - 0.5) * spanH;
            }
            rainGlbX[i] = px;
            rainGlbY[i] = py;
            rainGlbZ[i] = pz;

            // Cull/fade streaks right in front of the camera lens so no giant icicles appear
            const cdx = px - cameraPos.x;
            const cdy = py - cameraPos.y;
            const cdz = pz - cameraPos.z;
            const distSq = cdx * cdx + cdy * cdy + cdz * cdz;
            if (distSq < 18 * 18) {
              _wScale.set(0, 0, 0);
            } else {
              _wScale.set(rainGlbScaleX[i], rainGlbScaleY[i], rainGlbScaleX[i]);
            }
            _wPos.set(px, py, pz);
            _wTargetMat.compose(_wPos, _wRainQuat, _wScale);
            _wFinalMat.multiplyMatrices(_wTargetMat, rainGlbLocalMat);
            rainGlbMesh.setMatrixAt(i, _wFinalMat);
          }
          rainGlbMesh.instanceMatrix.needsUpdate = true;
        } else {
          if (rainGlbMesh) rainGlbMesh.visible = false;
          rainPoints.visible = true;
          const posAttr = rainGeo.attributes.position as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;

          for (let i = 0; i < RAIN_COUNT; i++) {
            let px = arr[i * 3 + 0] + windDriftX;
            let py = arr[i * 3 + 1] - rainVelocities[i] * dt;
            let pz = arr[i * 3 + 2] + windDriftZ;
            if (py < 0 || Math.abs(px - cameraPos.x) > halfSpan || Math.abs(pz - cameraPos.z) > halfSpan) {
              px = cameraPos.x + (Math.random() - 0.5) * spanH;
              py = 115 + Math.random() * 25;
              pz = cameraPos.z + (Math.random() - 0.5) * spanH;
            }
            arr[i * 3 + 0] = px;
            arr[i * 3 + 1] = py;
            arr[i * 3 + 2] = pz;
          }
          posAttr.needsUpdate = true;
        }
      } else {
        rainPoints.visible = false;
        if (rainGlbMesh) rainGlbMesh.visible = false;
      }
    },
    dispose() {
      clearDynamicWeather();
      rainGeo.dispose();
      rainMat.dispose();
      rainTex.dispose();
      mistGeo.dispose();
      mistMat.dispose();
      mistTex.dispose();
    },
  };
}
