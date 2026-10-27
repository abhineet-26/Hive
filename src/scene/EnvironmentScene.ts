import * as THREE from 'three';
import { ObstacleObject, Vec3D, WeatherCondition } from '../types/simulation';

// Procedural Canvas Texture for Terrain Surfaces across all scenarios
function createProceduralTerrainTexture(type: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');

  if (type === 'mountain' || type === 'VAL-B9') {
    // Rich alpine rock and mossy earth with contours
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#18241e';
    ctx.fillRect(0, 0, 1024, 1024);

    // Granite rock speckling
    for (let i = 0; i < 28000; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 1024;
      const gray = Math.floor(32 + Math.random() * 45);
      ctx.fillStyle = `rgb(${gray}, ${gray + 6}, ${gray - 2})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Topographical contour lines
    ctx.strokeStyle = 'rgba(75, 120, 95, 0.25)';
    ctx.lineWidth = 1.2;
    for (let r = 80; r <= 500; r += 50) {
      ctx.beginPath();
      ctx.arc(512, 512, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(12, 12);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;

  } else if (type === 'industrial' || type === 'IND-TF3') {
    // Concrete industrial logistics park with caution zones
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#151d28';
    ctx.fillRect(0, 0, 1024, 1024);

    // Fine concrete grain
    for (let i = 0; i < 16000; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 1024;
      const g = Math.floor(25 + Math.random() * 30);
      ctx.fillStyle = `rgb(${g}, ${g + 3}, ${g + 7})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Heavy concrete expansion joints
    ctx.strokeStyle = '#223042';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 1024; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke();
    }

    // Yellow hazard diagonal safety hatch marks
    ctx.fillStyle = '#f5b84b';
    for (let i = 360; i < 660; i += 40) {
      ctx.beginPath();
      ctx.moveTo(i, 480);
      ctx.lineTo(i + 20, 480);
      ctx.lineTo(i + 10, 544);
      ctx.lineTo(i - 10, 544);
      ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(6, 6);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;

  } else if (type === 'marine' || type === 'MAR-16') {
    // Deep oceanic surface with wave crests & marine coordinate grid
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    // Deep ocean gradient
    const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
    grad.addColorStop(0, '#041728');
    grad.addColorStop(0.5, '#07243d');
    grad.addColorStop(1, '#051b2e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);

    // Fine oceanic water ripple lines
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < 1024; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 32) {
        const wave = Math.sin((x + y) * 0.05) * 4;
        ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }

    // Navigation grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 1024; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(4, 4);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;

  } else if (type === 'tactical' || type === 'BENCH-01') {
    // Tactical proving ground with range rings and precision runway markings
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#0f1722';
    ctx.fillRect(0, 0, 1024, 1024);

    // Fine coordinate grid
    ctx.strokeStyle = '#1b2a3d';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 1024; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke();
    }

    // Range rings at center
    ctx.strokeStyle = 'rgba(81, 222, 163, 0.35)';
    ctx.lineWidth = 1.5;
    [100, 200, 300, 400].forEach((r) => {
      ctx.beginPath();
      ctx.arc(512, 512, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Azimuth crosshair lines
    ctx.strokeStyle = 'rgba(81, 222, 163, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(512, 60); ctx.lineTo(512, 964);
    ctx.moveTo(60, 512); ctx.lineTo(964, 512);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 2);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;

  } else {
    // Realistic City World (GRID-07): Multi-Lane Avenues, Asphalt, Sidewalks, Crosswalks & Central Park
    canvas.width = 2048;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d')!;

    // 1. Base dark city ground
    ctx.fillStyle = '#0f1622';
    ctx.fillRect(0, 0, 2048, 2048);

    // Fine asphalt texture grain
    for (let i = 0; i < 48000; i++) {
      const x = Math.random() * 2048;
      const y = Math.random() * 2048;
      const gray = Math.floor(18 + Math.random() * 22);
      ctx.fillStyle = `rgb(${gray}, ${gray + 2}, ${gray + 4})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Coordinate conversion from world space (-800 to +800) to texture (0 to 2048)
    const toPx = (worldCoord: number) => 1024 + worldCoord * (2048 / 1600);
    const streetWidthPx = 36 * (2048 / 1600); // ~46px wide street (~36m real width)
    const sidewalkWidthPx = 8 * (2048 / 1600); // ~10px sidewalk on each side

    // Grid coordinates for Avenues (X) and Cross-Streets (Z)
    const avenues = [-330, -210, -70, 70, 210, 330];
    const streets = [-330, -210, -70, 70, 210, 330];

    // 2. Concrete Sidewalk ribbons along all avenues and cross-streets
    ctx.fillStyle = '#222f3e';
    avenues.forEach((ax) => {
      const px = toPx(ax);
      ctx.fillRect(px - streetWidthPx / 2 - sidewalkWidthPx, 0, streetWidthPx + sidewalkWidthPx * 2, 2048);
    });
    streets.forEach((sz) => {
      const pz = toPx(sz);
      ctx.fillRect(0, pz - streetWidthPx / 2 - sidewalkWidthPx, 2048, streetWidthPx + sidewalkWidthPx * 2);
    });

    // 3. Smooth dark asphalt road lanes
    ctx.fillStyle = '#141c26';
    avenues.forEach((ax) => {
      const px = toPx(ax);
      ctx.fillRect(px - streetWidthPx / 2, 0, streetWidthPx, 2048);
    });
    streets.forEach((sz) => {
      const pz = toPx(sz);
      ctx.fillRect(0, pz - streetWidthPx / 2, 2048, streetWidthPx);
    });

    // 4. Double Yellow Centerlines along all avenues and streets
    ctx.strokeStyle = '#f5b84b';
    ctx.lineWidth = 1.5;
    avenues.forEach((ax) => {
      const px = toPx(ax);
      ctx.beginPath();
      ctx.moveTo(px - 1.5, 0); ctx.lineTo(px - 1.5, 2048);
      ctx.moveTo(px + 1.5, 0); ctx.lineTo(px + 1.5, 2048);
      ctx.stroke();
    });
    streets.forEach((sz) => {
      const pz = toPx(sz);
      ctx.beginPath();
      ctx.moveTo(0, pz - 1.5); ctx.lineTo(2048, pz - 1.5);
      ctx.moveTo(0, pz + 1.5); ctx.lineTo(2048, pz + 1.5);
      ctx.stroke();
    });

    // 5. White Dashed Lane Dividers
    ctx.strokeStyle = 'rgba(234, 241, 248, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([8, 12]);
    avenues.forEach((ax) => {
      const px = toPx(ax);
      ctx.beginPath();
      ctx.moveTo(px - streetWidthPx / 4, 0); ctx.lineTo(px - streetWidthPx / 4, 2048);
      ctx.moveTo(px + streetWidthPx / 4, 0); ctx.lineTo(px + streetWidthPx / 4, 2048);
      ctx.stroke();
    });
    streets.forEach((sz) => {
      const pz = toPx(sz);
      ctx.beginPath();
      ctx.moveTo(0, pz - streetWidthPx / 4); ctx.lineTo(2048, pz - streetWidthPx / 4);
      ctx.moveTo(0, pz + streetWidthPx / 4); ctx.lineTo(2048, pz + streetWidthPx / 4);
      ctx.stroke();
    });
    ctx.setLineDash([]); // reset

    // 6. Pedestrian Crosswalks (Zebra stripes at each avenue/street intersection)
    ctx.fillStyle = '#eaf1f8';
    avenues.forEach((ax) => {
      const px = toPx(ax);
      streets.forEach((sz) => {
        const pz = toPx(sz);
        const distFromCenter = streetWidthPx / 2 + sidewalkWidthPx / 2;

        // North & South crosswalks
        for (let stripeX = px - streetWidthPx / 2 + 4; stripeX < px + streetWidthPx / 2 - 4; stripeX += 7) {
          ctx.fillRect(stripeX, pz - distFromCenter - 3, 4, 7);
          ctx.fillRect(stripeX, pz + distFromCenter - 4, 4, 7);
        }
        // East & West crosswalks
        for (let stripeZ = pz - streetWidthPx / 2 + 4; stripeZ < pz + streetWidthPx / 2 - 4; stripeZ += 7) {
          ctx.fillRect(px - distFromCenter - 3, stripeZ, 7, 4);
          ctx.fillRect(px + distFromCenter - 4, stripeZ, 7, 4);
        }
      });
    });

    // 7. Central City Park & Civic Plaza (X: 18 to 122, Z: 18 to 122)
    const parkMinX = toPx(18);
    const parkMaxX = toPx(122);
    const parkMinZ = toPx(18);
    const parkMaxZ = toPx(122);
    const parkW = parkMaxX - parkMinX;
    const parkH = parkMaxZ - parkMinZ;

    // Emerald lawn base
    ctx.fillStyle = '#1c4d2b';
    ctx.fillRect(parkMinX, parkMinZ, parkW, parkH);

    // Decorative grass shading & floral speckling
    for (let i = 0; i < 4000; i++) {
      const gx = parkMinX + Math.random() * parkW;
      const gz = parkMinZ + Math.random() * parkH;
      const col = Math.random() > 0.85 ? '#51dea3' : Math.random() > 0.5 ? '#246337' : '#173f23';
      ctx.fillStyle = col;
      ctx.fillRect(gx, gz, 3, 3);
    }

    // Paved park pathways (diagonal X and perimeter walk)
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(parkMinX + 8, parkMinZ + 8); ctx.lineTo(parkMaxX - 8, parkMaxZ - 8);
    ctx.moveTo(parkMinX + 8, parkMaxZ - 8); ctx.lineTo(parkMaxX - 8, parkMinZ + 8);
    ctx.stroke();

    // Central circular fountain pool
    const parkCenterX = (parkMinX + parkMaxX) / 2;
    const parkCenterZ = (parkMinZ + parkMaxZ) / 2;

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(parkCenterX, parkCenterZ, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(parkCenterX, parkCenterZ, 22, 0, Math.PI * 2);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 1);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
}

// Procedural PBR Roughness Map for Terrain & Roads
function createProceduralTerrainRoughnessMap(type: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');

  if (type === 'mountain' || type === 'VAL-B9') {
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#b0b0b0';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = Math.floor(130 + Math.random() * 95);
      ctx.fillStyle = `rgb(${r}, ${r}, ${r})`;
      ctx.fillRect(x, y, 3, 3);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(12, 12);
    return texture;

  } else if (type === 'industrial' || type === 'IND-TF3') {
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#949494';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#3a3a3a'; // slick machinery pad
    ctx.fillRect(128, 128, 256, 256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(6, 6);
    return texture;

  } else if (type === 'marine' || type === 'MAR-16') {
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#181818'; // specular water surface
    ctx.fillRect(0, 0, 512, 512);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(4, 4);
    return texture;

  } else {
    // Realistic City Ground (GRID-07): Asphalt tire tracks, rougher sidewalks, granular park grass, mirror fountain
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#828282';
    ctx.fillRect(0, 0, 1024, 1024);

    const toPx = (wc: number) => 512 + wc * (1024 / 1600);
    const streetW = 36 * (1024 / 1600);
    const sidewalkW = 8 * (1024 / 1600);
    const avenues = [-330, -210, -70, 70, 210, 330];
    const streets = [-330, -210, -70, 70, 210, 330];

    // Sidewalks: textured concrete (#b2b2b2)
    ctx.fillStyle = '#b2b2b2';
    avenues.forEach((ax) => {
      const px = toPx(ax);
      ctx.fillRect(px - streetW / 2 - sidewalkW, 0, streetW + sidewalkW * 2, 1024);
    });
    streets.forEach((sz) => {
      const pz = toPx(sz);
      ctx.fillRect(0, pz - streetW / 2 - sidewalkW, 1024, streetW + sidewalkW * 2);
    });

    // Asphalt driving lanes: polished by vehicle tires (#444444 = lower roughness, high sheen)
    ctx.fillStyle = '#444444';
    avenues.forEach((ax) => {
      const px = toPx(ax);
      ctx.fillRect(px - streetW / 2, 0, streetW, 1024);
    });
    streets.forEach((sz) => {
      const pz = toPx(sz);
      ctx.fillRect(0, pz - streetW / 2, 1024, streetW);
    });

    // Crosswalk zebra stripes (#686868)
    ctx.fillStyle = '#686868';
    avenues.forEach((ax) => {
      const px = toPx(ax);
      streets.forEach((sz) => {
        const pz = toPx(sz);
        const dist = streetW / 2 + sidewalkW / 2;
        ctx.fillRect(px - streetW / 2 + 2, pz - dist - 2, streetW - 4, 4);
        ctx.fillRect(px - streetW / 2 + 2, pz + dist - 2, streetW - 4, 4);
      });
    });

    // Central Park turf: highly diffuse organic roughness (#e2e2e2)
    const parkMinX = toPx(18);
    const parkMaxX = toPx(122);
    const parkMinZ = toPx(18);
    const parkMaxZ = toPx(122);
    ctx.fillStyle = '#e2e2e2';
    ctx.fillRect(parkMinX, parkMinZ, parkMaxX - parkMinX, parkMaxZ - parkMinZ);

    // Central fountain pool: mirror specular water (#080808 = ultra smooth)
    const parkCenterX = (parkMinX + parkMaxX) / 2;
    const parkCenterZ = (parkMinZ + parkMaxZ) / 2;
    ctx.fillStyle = '#080808';
    ctx.beginPath();
    ctx.arc(parkCenterX, parkCenterZ, 12, 0, Math.PI * 2);
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 1);
    return texture;
  }
}

// Procedural PBR Bump Map for Terrain & Roads
function createProceduralTerrainBumpMap(type: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  if (type === 'mountain' || type === 'VAL-B9') {
    for (let i = 0; i < 5000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.floor(70 + Math.random() * 120);
      ctx.fillStyle = `rgb(${v}, ${v}, ${v})`;
      ctx.fillRect(x, y, 4, 3);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(12, 12);
    return texture;

  } else {
    // Asphalt micro-aggregate grit
    for (let i = 0; i < 7000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.floor(95 + Math.random() * 60);
      ctx.fillStyle = `rgb(${v}, ${v}, ${v})`;
      ctx.fillRect(x, y, 2, 2);
    }

    const toPx = (wc: number) => 256 + wc * (512 / 1600);
    const streetW = 36 * (512 / 1600);
    const sidewalkW = 8 * (512 / 1600);
    const avenues = [-330, -210, -70, 70, 210, 330];
    const streets = [-330, -210, -70, 70, 210, 330];

    // Raised concrete curb edges (#b5b5b5)
    ctx.fillStyle = '#b5b5b5';
    avenues.forEach((ax) => {
      const px = toPx(ax);
      ctx.fillRect(px - streetW / 2 - sidewalkW, 0, 2, 512);
      ctx.fillRect(px + streetW / 2 + sidewalkW - 2, 0, 2, 512);
    });
    streets.forEach((sz) => {
      const pz = toPx(sz);
      ctx.fillRect(0, pz - streetW / 2 - sidewalkW, 512, 2);
      ctx.fillRect(0, pz + streetW / 2 + sidewalkW - 2, 512, 2);
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 1);
    return texture;
  }
}

// Procedural Architectural Facade Texture with illuminated window grids
function createBuildingFacadeTexture(style = 'standard'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Structural panel color
  ctx.fillStyle = style === 'deco' ? '#1c222c' : '#141d27';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 16;
  const rows = 16;
  const padX = style === 'deco' ? 6 : 4;
  const padY = style === 'deco' ? 7 : 6;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rx = c * cellW + padX;
      const ry = r * cellH + padY;
      const rw = cellW - padX * 2;
      const rh = cellH - padY * 2;

      // Realistic random office lighting state
      const seed = Math.sin(c * 17.1 + r * 31.4);
      if (seed > 0.45) {
        // Warm interior office glow
        ctx.fillStyle = '#fffae0';
      } else if (seed > 0.15) {
        // Cool cyan tech server/office glow
        ctx.fillStyle = '#7ac9f5';
      } else if (seed > -0.2) {
        // Dim late-night screen illumination
        ctx.fillStyle = '#2d4760';
      } else {
        // Dark unlit office window
        ctx.fillStyle = '#0a1017';
      }

      ctx.fillRect(rx, ry, rw, rh);

      // Subtle horizontal window blinds on top of illuminated windows
      if (seed > 0.2 && Math.sin(r * 5.3 + c) > 0.3) {
        ctx.fillStyle = 'rgba(20, 29, 39, 0.45)';
        ctx.fillRect(rx, ry, rw, rh * 0.4);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 4);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Procedural PBR Roughness Map for Building Facades (Specularity on glass vs matte frames)
function createBuildingRoughnessMap(style = 'standard'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Structural concrete/aluminum frame: high roughness (#c8c8c8 -> ~0.78 roughness)
  ctx.fillStyle = style === 'deco' ? '#dadada' : '#c8c8c8';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 16;
  const rows = 16;
  const padX = style === 'deco' ? 6 : 4;
  const padY = style === 'deco' ? 7 : 6;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  // Window panes: smooth reflective glass (#1c1c1c -> ~0.11 roughness)
  ctx.fillStyle = '#1c1c1c';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rx = c * cellW + padX;
      const ry = r * cellH + padY;
      const rw = cellW - padX * 2;
      const rh = cellH - padY * 2;
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 4);
  return texture;
}

// Procedural PBR Bump Map for Building Facades (Inset window embrasures and architectural relief)
function createBuildingBumpMap(style = 'standard'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Frame columns & horizontal floor cornices raised: #b8b8b8
  ctx.fillStyle = '#b8b8b8';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 16;
  const rows = 16;
  const padX = style === 'deco' ? 6 : 4;
  const padY = style === 'deco' ? 7 : 6;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  // Window panes recessed: #444444 (depth indentation)
  ctx.fillStyle = '#444444';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rx = c * cellW + padX;
      const ry = r * cellH + padY;
      const rw = cellW - padX * 2;
      const rh = cellH - padY * 2;
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 4);
  return texture;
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
    return 0; // Flat urban road surface, industrial pad, or open tactical ground
  }
  if (terrainType === 'mountain' || terrainType === 'VAL-B9') {
    // Mountain peaks and valleys (0 to 120m)
    const d1 = Math.sin(x * 0.005) * Math.cos(z * 0.005) * 45.0;
    const d2 = Math.cos(x * 0.012 + z * 0.008) * 22.0;
    const d3 = Math.sin(x * 0.02) * 10.0;
    const r = Math.sqrt(x * x + z * z);
    // Center valley campsite clearance (r < 70)
    const valleyFactor = Math.min(1.0, Math.max(0.05, (r - 40) / 200));
    return Math.max(0, (d1 + d2 + d3 + 35) * valleyFactor);
  }
  return 0;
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
}

export function createEnvironmentSystem(scenarioId: string, initialObstacles: ObstacleObject[]): Environment3DSystem {
  const group = new THREE.Group();
  group.name = 'environment_system';
  group.userData.scenarioId = scenarioId;

  // 1. Terrain Mesh
  const terrainGeo = new THREE.PlaneGeometry(1600, 1600, 96, 96);
  terrainGeo.rotateX(-Math.PI / 2);

  const applyHeightmap = (geo: THREE.PlaneGeometry, scId: string) => {
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const elev = getTerrainElevation(vx, vz, scId);
      posAttr.setY(i, elev);
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    if (geo.attributes.normal) {
      geo.attributes.normal.needsUpdate = true;
    }
  };

  applyHeightmap(terrainGeo, scenarioId);

  // Full PBR Terrain Material with albedo, roughness, and bump maps
  const terrainMat = new THREE.MeshStandardMaterial({
    map: createProceduralTerrainTexture(scenarioId),
    roughnessMap: createProceduralTerrainRoughnessMap(scenarioId),
    bumpMap: createProceduralTerrainBumpMap(scenarioId),
    bumpScale: 0.12,
    roughness: 0.85,
    metalness: 0.15,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Obstacle Hulls Group
  const obstacleMeshes = new THREE.Group();
  group.add(obstacleMeshes);

  // 3. Props Group (Trees, Lamps, Campsites, Pipelines, Water)
  const propsGroup = new THREE.Group();
  group.add(propsGroup);

  function buildObstaclesAndProps(scId: string, obstacles: ObstacleObject[]) {
    // Clear old children safely
    while (obstacleMeshes.children.length > 0) {
      obstacleMeshes.remove(obstacleMeshes.children[0]);
    }
    while (propsGroup.children.length > 0) {
      propsGroup.remove(propsGroup.children[0]);
    }

    // High-fidelity PBR Textures for Architecture
    const facadeTex = createBuildingFacadeTexture('standard');
    const facadeRoughness = createBuildingRoughnessMap('standard');
    const facadeBump = createBuildingBumpMap('standard');

    const decoRoughness = createBuildingRoughnessMap('deco');
    const decoBump = createBuildingBumpMap('deco');

    const buildingMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      roughnessMap: facadeRoughness,
      bumpMap: facadeBump,
      bumpScale: 0.12,
      color: 0xffffff,
      metalness: 0.85,
      roughness: 0.35,
    });

    const glassTowerMat = new THREE.MeshStandardMaterial({
      color: 0x142c44,
      metalness: 0.95,
      roughness: 0.08,
      map: facadeTex,
      roughnessMap: facadeRoughness,
      bumpMap: facadeBump,
      bumpScale: 0.06,
    });

    const decoPodiumMat = new THREE.MeshStandardMaterial({
      color: 0x222a35,
      metalness: 0.5,
      roughness: 0.7,
      bumpMap: decoBump,
      bumpScale: 0.15,
    });

    const decoStoneMat = new THREE.MeshStandardMaterial({
      color: 0xcdd6e0,
      metalness: 0.18,
      roughness: 0.45,
      roughnessMap: decoRoughness,
      bumpMap: decoBump,
      bumpScale: 0.15,
    });

    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x16202c,
      metalness: 0.7,
      roughness: 0.6,
      bumpMap: facadeBump,
      bumpScale: 0.08,
    });

    const industrialMat = new THREE.MeshStandardMaterial({
      color: 0x242a33,
      metalness: 0.9,
      roughness: 0.25,
    });

    const hazardEdgeMat = new THREE.LineBasicMaterial({
      color: 0x45b9f4,
      transparent: true,
      opacity: 0.65,
    });

    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff2020,
      emissive: 0xff2020,
      emissiveIntensity: 4.0,
      roughness: 0.1,
    });

    const neonFinMat = new THREE.MeshStandardMaterial({
      color: 0x45b9f4,
      emissive: 0x0284c7,
      emissiveIntensity: 2.5,
      roughness: 0.2,
    });

    const helipadDeckMat = new THREE.MeshStandardMaterial({
      color: 0x1a232f,
      metalness: 0.6,
      roughness: 0.5,
    });

    const helipadYellowMat = new THREE.MeshStandardMaterial({
      color: 0xf5b84b,
      roughness: 0.4,
    });

    const helipadGreenLightMat = new THREE.MeshStandardMaterial({
      color: 0x51dea3,
      emissive: 0x51dea3,
      emissiveIntensity: 3.0,
    });

    // Mountain Rock Crags Material (for VAL-B9)
    const mountainRockMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.15,
      roughness: 0.9,
      flatShading: true,
    });

    // Nature Materials
    const parkTrunkMat = new THREE.MeshStandardMaterial({ color: 0x3d2817, roughness: 0.95 });
    const parkLeafMat1 = new THREE.MeshStandardMaterial({ color: 0x226b3a, roughness: 0.75 });
    const parkLeafMat2 = new THREE.MeshStandardMaterial({ color: 0x2e8b46, roughness: 0.8 });
    const coniferLeafMat = new THREE.MeshStandardMaterial({ color: 0x123620, roughness: 0.85 });

    const lampMetalMat = new THREE.MeshStandardMaterial({ color: 0x1b2533, metalness: 0.9, roughness: 0.3 });
    const lampGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffe299,
      emissive: 0xffd166,
      emissiveIntensity: 2.8,
    });

    // Helper to create realistic procedural deciduous tree (Oak/Maple with multi-sphere canopy)
    const createDeciduousTree = (scale = 1.0) => {
      const tree = new THREE.Group();
      // Trunk
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * scale, 0.55 * scale, 3.8 * scale, 7), parkTrunkMat);
      trunk.position.y = 1.9 * scale;
      trunk.castShadow = true;
      tree.add(trunk);

      // Multi-part natural foliage canopy clusters
      const leafCluster1 = new THREE.Mesh(new THREE.SphereGeometry(2.4 * scale, 8, 7), parkLeafMat1);
      leafCluster1.position.set(0, 4.5 * scale, 0);
      leafCluster1.scale.set(1.0, 0.85, 1.0);
      leafCluster1.castShadow = true;
      tree.add(leafCluster1);

      const leafCluster2 = new THREE.Mesh(new THREE.SphereGeometry(1.8 * scale, 7, 6), parkLeafMat2);
      leafCluster2.position.set(0.9 * scale, 5.2 * scale, 0.6 * scale);
      leafCluster2.castShadow = true;
      tree.add(leafCluster2);

      const leafCluster3 = new THREE.Mesh(new THREE.SphereGeometry(1.7 * scale, 7, 6), parkLeafMat1);
      leafCluster3.position.set(-0.8 * scale, 5.0 * scale, -0.7 * scale);
      leafCluster3.castShadow = true;
      tree.add(leafCluster3);

      return tree;
    };

    // Helper to create cast-iron street lamp post
    const createStreetLamp = () => {
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 5.5, 6), lampMetalMat);
      pole.position.y = 2.75;
      lamp.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.12), lampMetalMat);
      arm.position.set(0.3, 5.4, 0);
      lamp.add(arm);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.6), lampMetalMat);
      head.position.set(0.6, 5.1, 0);
      lamp.add(head);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), lampGlowMat);
      bulb.position.set(0.6, 4.9, 0);
      lamp.add(bulb);
      return lamp;
    };

    // Generate 3D Obstacles based on scenario archetype
    if (scId === 'VAL-B9') {
      // MOUNTAIN DISASTER & VALLEY: Realistic Jagged Granite Peaks & Crags
      obstacles.forEach((obs) => {
        const rad = obs.radius || 80;
        const h = obs.size.y;
        const groundY = getTerrainElevation(obs.position.x, obs.position.z, scId);

        const peakGroup = new THREE.Group();
        peakGroup.position.set(obs.position.x, groundY, obs.position.z);

        // Multi-tier rocky pyramid crags
        const rockGeo = new THREE.ConeGeometry(rad, h, 7, 3);
        const rockMesh = new THREE.Mesh(rockGeo, mountainRockMat);
        rockMesh.position.y = h / 2;
        rockMesh.castShadow = true;
        rockMesh.receiveShadow = true;
        peakGroup.add(rockMesh);

        // Sub-ridge crag
        const subCragGeo = new THREE.ConeGeometry(rad * 0.6, h * 0.65, 6, 2);
        const subCrag = new THREE.Mesh(subCragGeo, mountainRockMat);
        subCrag.position.set(rad * 0.35, (h * 0.65) / 2, rad * 0.25);
        peakGroup.add(subCrag);

        // Emergency radio repeater mast at peak
        const mastGeo = new THREE.CylinderGeometry(0.3, 0.6, 16, 6);
        const mast = new THREE.Mesh(mastGeo, industrialMat);
        mast.position.set(0, h + 8, 0);
        peakGroup.add(mast);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
        beacon.position.set(0, h + 16.5, 0);
        peakGroup.add(beacon);

        obstacleMeshes.add(peakGroup);
      });

    } else if (scId === 'MAR-16') {
      // OFFSHORE WIND FARM: Realistic Kinetic Turbines
      obstacles.forEach((obs) => {
        const turbineGroup = new THREE.Group();
        turbineGroup.position.set(obs.position.x, 0, obs.position.z);

        // White tubular steel tower
        const towerGeo = new THREE.CylinderGeometry(2.2, 4.2, 120, 16);
        const towerMat = new THREE.MeshStandardMaterial({ color: 0xedf2f7, metalness: 0.6, roughness: 0.3 });
        const tower = new THREE.Mesh(towerGeo, towerMat);
        tower.position.y = 60;
        turbineGroup.add(tower);

        // Nacelle housing
        const nacelleGeo = new THREE.BoxGeometry(6, 5, 14);
        const nacelle = new THREE.Mesh(nacelleGeo, towerMat);
        nacelle.position.set(0, 120, 0);
        turbineGroup.add(nacelle);

        // Rotor hub & 3 blades
        const hubGeo = new THREE.SphereGeometry(2.5, 12, 12);
        const hub = new THREE.Mesh(hubGeo, towerMat);
        hub.position.set(0, 120, 7.5);
        turbineGroup.add(hub);

        const bladeGeo = new THREE.BoxGeometry(1.2, 48, 0.4);
        [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((angle) => {
          const blade = new THREE.Mesh(bladeGeo, towerMat);
          blade.position.set(Math.sin(angle) * 24, 120 + Math.cos(angle) * 24, 7.5);
          blade.rotation.z = -angle;
          turbineGroup.add(blade);
        });

        // Red aviation beacon
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
        beacon.position.set(0, 123.5, 0);
        turbineGroup.add(beacon);

        obstacleMeshes.add(turbineGroup);
      });

    } else if (scId === 'IND-TF3') {
      // INDUSTRIAL LOGISTICS & TANK FARM
      obstacles.forEach((obs) => {
        const bldgGroup = new THREE.Group();
        bldgGroup.position.set(obs.position.x, 0, obs.position.z);

        const rad = obs.radius || 18;
        const h = obs.size.y;

        const geo = new THREE.CylinderGeometry(rad, rad, h, 24);
        const mesh = new THREE.Mesh(geo, industrialMat);
        mesh.position.y = h / 2;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        bldgGroup.add(mesh);

        const domeGeo = new THREE.SphereGeometry(rad, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        const dome = new THREE.Mesh(domeGeo, roofMat);
        dome.position.y = h;
        bldgGroup.add(dome);

        const catwalkGeo = new THREE.RingGeometry(rad * 1.02, rad * 1.15, 20);
        catwalkGeo.rotateX(-Math.PI / 2);
        const catwalk = new THREE.Mesh(catwalkGeo, industrialMat);
        catwalk.position.y = h * 0.72;
        bldgGroup.add(catwalk);

        obstacleMeshes.add(bldgGroup);
      });

    } else if (scId === 'BENCH-01') {
      // OPEN TACTICAL BENCHMARK: Minimal corner telemetry towers
      const cornerTowers = [
        [-380, -380],
        [380, -380],
        [-380, 380],
        [380, 380],
      ];
      cornerTowers.forEach(([tx, tz]) => {
        const towerGroup = new THREE.Group();
        towerGroup.position.set(tx, 0, tz);

        const towerGeo = new THREE.CylinderGeometry(0.8, 1.8, 60, 8);
        const towerMesh = new THREE.Mesh(towerGeo, industrialMat);
        towerMesh.position.y = 30;
        towerGroup.add(towerMesh);

        const dishGeo = new THREE.SphereGeometry(4, 12, 12, 0, Math.PI, 0, Math.PI);
        const dish = new THREE.Mesh(dishGeo, decoPodiumMat);
        dish.position.set(0, 58, 0);
        dish.rotation.x = Math.PI / 6;
        towerGroup.add(dish);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
        beacon.position.set(0, 62, 0);
        towerGroup.add(beacon);

        obstacleMeshes.add(towerGroup);
      });

    } else {
      // GRID-07 (REALISTIC CITY ARCHITECTURE)
      obstacles.forEach((obs) => {
        const groundY = getTerrainElevation(obs.position.x, obs.position.z, scId);
        const bldgGroup = new THREE.Group();
        bldgGroup.position.set(obs.position.x, groundY, obs.position.z);

        const style = obs.style || (obs.type === 'cylinder' ? 'cylindrical_rotunda' : 'glass_skyscraper');

        if (obs.type === 'cylinder') {
          // Multi-tier Modern Rotunda Hotel / Tower
          const rad = obs.radius || 24;
          const h = obs.size.y;

          // Ground glass arcade base
          const baseH = 9;
          const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.08, rad * 1.08, baseH, 28), decoPodiumMat);
          baseMesh.position.y = baseH / 2;
          baseMesh.castShadow = true;
          baseMesh.receiveShadow = true;
          bldgGroup.add(baseMesh);

          // Main cylindrical tower
          const towerH = h - baseH - 8;
          const towerMesh = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, towerH, 28), glassTowerMat);
          towerMesh.position.y = baseH + towerH / 2;
          towerMesh.castShadow = true;
          towerMesh.receiveShadow = true;
          bldgGroup.add(towerMesh);

          // Cantilevered Observation Ring Deck near top
          const deckGeo = new THREE.CylinderGeometry(rad * 1.18, rad * 1.18, 2.5, 28);
          const deckMesh = new THREE.Mesh(deckGeo, roofMat);
          deckMesh.position.y = baseH + towerH - 4;
          bldgGroup.add(deckMesh);

          // Top Dome & Spire
          const domeGeo = new THREE.SphereGeometry(rad * 0.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
          const dome = new THREE.Mesh(domeGeo, roofMat);
          dome.position.y = h - 8;
          bldgGroup.add(dome);

          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.6, 16, 6), industrialMat);
          spire.position.y = h + 4;
          bldgGroup.add(spire);

          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
          beacon.position.y = h + 12;
          bldgGroup.add(beacon);

        } else if (style === 'stepped_deco') {
          // Art Deco Stepped Setback Skyscraper (3 Architectural Tiers)
          const w = obs.size.x;
          const h = obs.size.y;
          const d = obs.size.z;

          // Tier 1: Grand Podium Base (ground level to 24m)
          const t1H = 24;
          const t1Mesh = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, t1H, d * 1.05), decoPodiumMat);
          t1Mesh.position.y = t1H / 2;
          t1Mesh.castShadow = true;
          t1Mesh.receiveShadow = true;
          bldgGroup.add(t1Mesh);

          // Entrance Grand Canopy
          const canopyGeo = new THREE.BoxGeometry(w * 0.5, 1.8, 8);
          const canopyMesh = new THREE.Mesh(canopyGeo, decoPodiumMat);
          canopyMesh.position.set(0, 5, d * 0.52 + 3);
          bldgGroup.add(canopyMesh);

          // Tier 2: Mid-Rise Tower
          const t2H = h * 0.52;
          const t2Mesh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, t2H, d * 0.82), decoStoneMat);
          t2Mesh.position.y = t1H + t2H / 2;
          t2Mesh.castShadow = true;
          t2Mesh.receiveShadow = true;
          bldgGroup.add(t2Mesh);

          // Tier 3: Set-back Upper Tower
          const t3H = h - t1H - t2H - 12;
          const t3Mesh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, t3H, d * 0.58), decoStoneMat);
          t3Mesh.position.y = t1H + t2H + t3H / 2;
          t3Mesh.castShadow = true;
          t3Mesh.receiveShadow = true;
          bldgGroup.add(t3Mesh);

          // Crown Pyramid & Spire
          const crownH = 12;
          const crownMesh = new THREE.Mesh(new THREE.ConeGeometry(w * 0.38, crownH, 4), roofMat);
          crownMesh.position.y = h - 6;
          crownMesh.rotation.y = Math.PI / 4;
          bldgGroup.add(crownMesh);

          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 18, 6), industrialMat);
          spire.position.y = h + 4;
          bldgGroup.add(spire);

          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
          beacon.position.y = h + 13;
          bldgGroup.add(beacon);

        } else if (style === 'helipad_commercial') {
          // Modern Commercial Building with Rooftop Helipad
          const w = obs.size.x;
          const h = obs.size.y;
          const d = obs.size.z;

          const mainMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), buildingMat);
          mainMesh.position.y = h / 2;
          mainMesh.castShadow = true;
          mainMesh.receiveShadow = true;
          bldgGroup.add(mainMesh);

          // Rooftop Helipad Deck
          const padW = Math.min(w * 0.78, d * 0.78);
          const padMesh = new THREE.Mesh(new THREE.BoxGeometry(padW, 1.4, padW), helipadDeckMat);
          padMesh.position.y = h + 0.7;
          bldgGroup.add(padMesh);

          // Yellow Perimeter Edge
          const borderGeo = new THREE.RingGeometry(padW * 0.38, padW * 0.44, 4);
          borderGeo.rotateX(-Math.PI / 2);
          borderGeo.rotateY(Math.PI / 4);
          const borderMesh = new THREE.Mesh(borderGeo, helipadYellowMat);
          borderMesh.position.y = h + 1.45;
          bldgGroup.add(borderMesh);

          // Helipad White "H" Marking
          const hBarGeo = new THREE.BoxGeometry(padW * 0.45, 0.1, padW * 0.1);
          const hLeg1Geo = new THREE.BoxGeometry(padW * 0.1, 0.1, padW * 0.5);
          const hLeg2Geo = new THREE.BoxGeometry(padW * 0.1, 0.1, padW * 0.5);
          const hMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
          const hBar = new THREE.Mesh(hBarGeo, hMat);
          hBar.position.y = h + 1.46;
          const hLeg1 = new THREE.Mesh(hLeg1Geo, hMat);
          hLeg1.position.set(-padW * 0.2, h + 1.46, 0);
          const hLeg2 = new THREE.Mesh(hLeg2Geo, hMat);
          hLeg2.position.set(padW * 0.2, h + 1.46, 0);
          bldgGroup.add(hBar);
          bldgGroup.add(hLeg1);
          bldgGroup.add(hLeg2);

          // 4 Corner Green Approach Beacons
          const padOffset = padW * 0.46;
          [
            [-padOffset, -padOffset],
            [padOffset, -padOffset],
            [-padOffset, padOffset],
            [padOffset, padOffset],
          ].forEach(([px, pz]) => {
            const light = new THREE.Mesh(new THREE.SphereGeometry(0.4, 6, 6), helipadGreenLightMat);
            light.position.set(px, h + 1.6, pz);
            bldgGroup.add(light);
          });

        } else if (style === 'beveled_tower') {
          // Modern High-Rise with Beveled Angled Roof Crown & Glowing LED Accent Fin
          const w = obs.size.x;
          const h = obs.size.y;
          const d = obs.size.z;

          const mainMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassTowerMat);
          mainMesh.position.y = h / 2;
          mainMesh.castShadow = true;
          mainMesh.receiveShadow = true;
          bldgGroup.add(mainMesh);

          // Vertical glowing cyan LED architectural fin running along the corner
          const finGeo = new THREE.BoxGeometry(0.8, h, 0.8);
          const finMesh = new THREE.Mesh(finGeo, neonFinMat);
          finMesh.position.set(w / 2 + 0.4, h / 2, d / 2 + 0.4);
          bldgGroup.add(finMesh);

          // Sloped Beveled Roof Penthouse
          const pentGeo = new THREE.ConeGeometry(w * 0.45, 12, 4);
          const pentMesh = new THREE.Mesh(pentGeo, roofMat);
          pentMesh.position.set(0, h + 5.5, 0);
          pentMesh.rotation.y = Math.PI / 4;
          bldgGroup.add(pentMesh);

        } else if (style === 'twin_tower_north' || style === 'twin_tower_south') {
          // Twin Corporate Towers with Connecting Architectural Skybridge
          const w = obs.size.x;
          const h = obs.size.y;
          const d = obs.size.z;

          const mainMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassTowerMat);
          mainMesh.position.y = h / 2;
          mainMesh.castShadow = true;
          mainMesh.receiveShadow = true;
          bldgGroup.add(mainMesh);

          // Skybridge between towers at Y=45m
          if (style === 'twin_tower_south') {
            const bridgeLength = 44;
            const bridgeW = 8;
            const bridgeH = 6;
            const bridgeGeo = new THREE.BoxGeometry(bridgeW, bridgeH, bridgeLength);
            const bridgeMesh = new THREE.Mesh(bridgeGeo, buildingMat);
            bridgeMesh.position.set(0, 45, -22);
            bridgeMesh.castShadow = true;
            bldgGroup.add(bridgeMesh);
          }

          // Roof communication mast with beacon
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, 15, 6), industrialMat);
          mast.position.set(0, h + 7.5, 0);
          bldgGroup.add(mast);

          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
          beacon.position.set(0, h + 15.3, 0);
          bldgGroup.add(beacon);

        } else {
          // High-Rise Glass Skyscraper (Apex style with ground canopy & antenna mast)
          const w = obs.size.x;
          const h = obs.size.y;
          const d = obs.size.z;

          // Ground entrance podium
          const podiumH = 8;
          const podium = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, podiumH, d * 1.06), decoPodiumMat);
          podium.position.y = podiumH / 2;
          podium.castShadow = true;
          podium.receiveShadow = true;
          bldgGroup.add(podium);

          // Main glass curtain wall tower
          const towerH = h - podiumH;
          const mainMesh = new THREE.Mesh(new THREE.BoxGeometry(w, towerH, d), glassTowerMat);
          mainMesh.position.y = podiumH + towerH / 2;
          mainMesh.castShadow = true;
          mainMesh.receiveShadow = true;
          bldgGroup.add(mainMesh);

          // Roof Utility Penthouse
          const pentW = w * 0.45;
          const pentD = d * 0.45;
          const pentH = Math.min(8, h * 0.12);
          const penthouse = new THREE.Mesh(new THREE.BoxGeometry(pentW, pentH, pentD), roofMat);
          penthouse.position.set(0, h + pentH / 2, 0);
          penthouse.castShadow = true;
          bldgGroup.add(penthouse);

          // Rooftop AC Chiller units
          const chillerGeo = new THREE.BoxGeometry(pentW * 0.4, 2.5, pentD * 0.35);
          const chiller1 = new THREE.Mesh(chillerGeo, industrialMat);
          chiller1.position.set(pentW * 0.45, h + 1.25, -pentD * 0.25);
          bldgGroup.add(chiller1);

          // Antenna Mast with Aviation Warning Red Light
          if (h > 45) {
            const mastH = 16;
            const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.45, mastH, 6), industrialMat);
            mast.position.set(0, h + pentH + mastH / 2, 0);
            bldgGroup.add(mast);

            const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
            beacon.position.set(0, h + pentH + mastH + 0.3, 0);
            bldgGroup.add(beacon);
          }

          // Bounding hazard edge highlights
          const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d));
          const wireframe = new THREE.LineSegments(edges, hazardEdgeMat);
          wireframe.position.y = h / 2;
          bldgGroup.add(wireframe);
        }

        obstacleMeshes.add(bldgGroup);
      });
    }

    // City Environment Props (Trees, Central Park Fountain, Lamps)
    if (scId === 'GRID-07') {
      // Central City Park (Quadrant X: 25 to 115, Z: 25 to 115)
      for (let i = 0; i < 32; i++) {
        const tx = 28 + Math.random() * 84;
        const tz = 28 + Math.random() * 84;
        // Keep clear of central fountain (center: 70, 70)
        if (Math.hypot(tx - 70, tz - 70) < 16) continue;

        const tree = createDeciduousTree(0.9 + Math.random() * 0.4);
        tree.position.set(tx, 0, tz);
        propsGroup.add(tree);
      }

      // Central Fountain Monument in the Park
      const fountainGroup = new THREE.Group();
      fountainGroup.position.set(70, 0, 70);

      const basinGeo = new THREE.CylinderGeometry(10, 11, 1.2, 24);
      const basinMesh = new THREE.Mesh(basinGeo, decoStoneMat);
      basinMesh.position.y = 0.6;
      fountainGroup.add(basinMesh);

      const waterGeo = new THREE.CylinderGeometry(9.6, 9.6, 0.2, 24);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        metalness: 0.8,
        roughness: 0.1,
        transparent: true,
        opacity: 0.85,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.y = 1.1;
      fountainGroup.add(waterMesh);

      const pillarGeo = new THREE.CylinderGeometry(1.2, 1.8, 4.5, 12);
      const pillarMesh = new THREE.Mesh(pillarGeo, decoStoneMat);
      pillarMesh.position.y = 2.25;
      fountainGroup.add(pillarMesh);
      propsGroup.add(fountainGroup);

      // Avenue Boulevard Street Trees (planted along sidewalks at regular intervals)
      const avenueTreeCoords = [-330, -210, -70, 70, 210, 330];
      avenueTreeCoords.forEach((ax) => {
        for (let z = -310; z <= 310; z += 45) {
          if (avenueTreeCoords.some((sz) => Math.abs(z - sz) < 26)) continue;
          if (ax > 10 && ax < 130 && z > 10 && z < 130) continue; // Park clearance

          [-22, 22].forEach((sideOffset) => {
            const tree = createDeciduousTree(0.75 + Math.random() * 0.25);
            tree.position.set(ax + sideOffset, 0, z);
            propsGroup.add(tree);
          });
        }
      });

      // Cast-Iron Street Lamps along sidewalks and avenue intersections
      avenueTreeCoords.forEach((ax) => {
        for (let z = -310; z <= 310; z += 60) {
          [-21, 21].forEach((sideOffset) => {
            const lamp = createStreetLamp();
            lamp.position.set(ax + sideOffset, 0, z);
            propsGroup.add(lamp);
          });
        }
      });

    } else if (scId === 'VAL-B9') {
      // Mountain Valley: Conifer Pine Forest & Rescue Campsite
      const treeCount = 120;
      for (let i = 0; i < treeCount; i++) {
        const tx = (Math.random() - 0.5) * 800;
        const tz = (Math.random() - 0.5) * 800;
        if (Math.abs(tx) < 60 && Math.abs(tz) < 60) continue;

        const ty = getTerrainElevation(tx, tz, scId);
        const tree = new THREE.Group();
        tree.position.set(tx, ty, tz);

        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, 4, 6), parkTrunkMat);
        trunk.position.y = 2;
        tree.add(trunk);

        const c1 = new THREE.Mesh(new THREE.ConeGeometry(3.5, 5, 6), coniferLeafMat);
        c1.position.y = 5.5;
        tree.add(c1);

        const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4, 6), coniferLeafMat);
        c2.position.y = 8.5;
        tree.add(c2);

        const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3, 6), coniferLeafMat);
        c3.position.y = 11.0;
        tree.add(c3);

        const scale = 0.7 + Math.random() * 0.5;
        tree.scale.set(scale, scale, scale);
        propsGroup.add(tree);
      }

      // Mountain Rescue Campsite
      const tentMat = new THREE.MeshStandardMaterial({ color: 0xe0e6ed, roughness: 0.5 });
      const orangeTentMat = new THREE.MeshStandardMaterial({ color: 0xf5b84b, roughness: 0.4 });
      const tent1 = new THREE.Mesh(new THREE.ConeGeometry(5, 4, 4), tentMat);
      tent1.position.set(15, 2, 10);
      tent1.rotation.y = Math.PI / 4;
      propsGroup.add(tent1);

      const tent2 = new THREE.Mesh(new THREE.ConeGeometry(4, 3.5, 4), orangeTentMat);
      tent2.position.set(28, 1.75, 18);
      tent2.rotation.y = Math.PI / 3;
      propsGroup.add(tent2);

    } else if (scId === 'IND-TF3') {
      // Industrial Pipeline Corridors connecting chemical storage tanks
      const pipeMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.3 });
      const pipeTrestleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.6 });

      for (let r = 0; r < 4; r++) {
        const cz = (r - 1.5) * 110;
        const pipeGeo = new THREE.CylinderGeometry(0.6, 0.6, 450, 12);
        pipeGeo.rotateZ(Math.PI / 2);
        const pipe = new THREE.Mesh(pipeGeo, pipeMat);
        pipe.position.set(0, 10, cz);
        propsGroup.add(pipe);

        for (let px = -200; px <= 200; px += 80) {
          const trestle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 10, 4), pipeTrestleMat);
          trestle.position.set(px, 5, cz);
          propsGroup.add(trestle);
        }
      }

    } else if (scId === 'MAR-16') {
      // Offshore Marine Ocean Water Plane
      const waterPlaneGeo = new THREE.PlaneGeometry(1600, 1600);
      waterPlaneGeo.rotateX(-Math.PI / 2);
      const oceanMat = new THREE.MeshStandardMaterial({
        color: 0x073b64,
        roughness: 0.1,
        metalness: 0.8,
        transparent: true,
        opacity: 0.88,
      });
      const oceanMesh = new THREE.Mesh(waterPlaneGeo, oceanMat);
      oceanMesh.position.y = 0.5;
      propsGroup.add(oceanMesh);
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
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
  });
  const linksMesh = new THREE.LineSegments(linkGeo, linkMat);
  group.add(linksMesh);

  // 5. Dynamic Flight Trails
  const trailsGroup = new THREE.Group();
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
      const commDistSq = 60 * 60; // 60 meters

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
          const distSq = dx * dx + dy * dy + dz * dz;

          if (distSq < commDistSq) {
            // Vertex 1
            posAttr.setXYZ(lineIdx * 2, d1.position.x, d1.position.y, d1.position.z);
            colAttr.setXYZ(lineIdx * 2, 0.32, 0.87, 0.64); // emerald

            // Vertex 2
            posAttr.setXYZ(lineIdx * 2 + 1, d2.position.x, d2.position.y, d2.position.z);
            colAttr.setXYZ(lineIdx * 2 + 1, 0.27, 0.73, 0.96); // cyan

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
        const positions = new Float32Array(50 * 3);
        trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const trailMat = new THREE.LineBasicMaterial({
          color: 0x45b9f4,
          transparent: true,
          opacity: 0.35,
        });
        const line = new THREE.Line(trailGeo, trailMat);
        trailsGroup.add(line);
      }

      drones.forEach((d, idx) => {
        const line = trailsGroup.children[idx] as THREE.Line;
        if (!line || !d.trail || d.trail.length < 2) return;

        const posAttr = line.geometry.attributes.position as THREE.BufferAttribute;
        for (let t = 0; t < d.trail.length; t++) {
          const pt = d.trail[t];
          posAttr.setXYZ(t, pt.x, pt.y, pt.z);
        }
        line.geometry.setDrawRange(0, d.trail.length);
        posAttr.needsUpdate = true;

        (line.material as THREE.LineBasicMaterial).color.setHex(d.isFaulted ? 0xf06b72 : 0x45b9f4);
      });
    },
    rebuildEnvironment(scId, newObstacles) {
      group.userData.scenarioId = scId;
      applyHeightmap(terrainGeo, scId);
      terrainMat.map = createProceduralTerrainTexture(scId);
      terrainMat.roughnessMap = createProceduralTerrainRoughnessMap(scId);
      terrainMat.bumpMap = createProceduralTerrainBumpMap(scId);
      terrainMat.needsUpdate = true;
      buildObstaclesAndProps(scId, newObstacles);
    }
  };
}

export interface WeatherSystem3D {
  group: THREE.Group;
  rainPoints: THREE.Points;
  groundMist: THREE.Mesh;
  update(
    dt: number,
    weather: WeatherCondition,
    cameraPos: THREE.Vector3,
    scene: THREE.Scene,
    sunLight?: THREE.DirectionalLight,
    ambientLight?: THREE.HemisphereLight,
    terrainMat?: THREE.MeshStandardMaterial
  ): void;
}

export function createWeatherSystem(): WeatherSystem3D {
  const group = new THREE.Group();
  group.name = 'weather_system';

  // 1. Rain Droplet Particle Texture (Vertical streak with soft gradient)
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

  // 2. Rain Particles Geometry (4,000 falling drops centered around camera)
  const RAIN_COUNT = 4000;
  const rainPositions = new Float32Array(RAIN_COUNT * 3);
  const rainVelocities = new Float32Array(RAIN_COUNT);

  for (let i = 0; i < RAIN_COUNT; i++) {
    rainPositions[i * 3 + 0] = (Math.random() - 0.5) * 360;
    rainPositions[i * 3 + 1] = Math.random() * 140;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 360;
    rainVelocities[i] = 75 + Math.random() * 35; // 75 to 110 m/s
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

  // 3. Ground Mist Mesh for Foggy Mode
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 256;
  mistCanvas.height = 256;
  const mCtx = mistCanvas.getContext('2d')!;
  const mGrad = mCtx.createRadialGradient(128, 128, 10, 128, 128, 128);
  mGrad.addColorStop(0, 'rgba(195, 215, 235, 0.55)');
  mGrad.addColorStop(0.4, 'rgba(175, 195, 215, 0.35)');
  mGrad.addColorStop(0.8, 'rgba(150, 175, 200, 0.12)');
  mGrad.addColorStop(1, 'rgba(140, 165, 190, 0.0)');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 256, 256);

  const mistTex = new THREE.CanvasTexture(mistCanvas);
  mistTex.wrapS = THREE.RepeatWrapping;
  mistTex.wrapT = THREE.RepeatWrapping;

  const mistGeo = new THREE.PlaneGeometry(1200, 1200);
  mistGeo.rotateX(-Math.PI / 2);
  const mistMat = new THREE.MeshBasicMaterial({
    map: mistTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const groundMist = new THREE.Mesh(mistGeo, mistMat);
  groundMist.position.y = 12;
  group.add(groundMist);

  // Smooth atmospheric state tracking (Guarantees zero blanking or jarring shifts)
  let currentFogDensity = 0.0018;
  const currentFogColor = new THREE.Color(0x0e141c);
  const currentSkyColor = new THREE.Color(0x0e141c);
  let currentSunIntensity = 2.2;
  let currentAmbientIntensity = 0.85;
  let currentWetnessRoughness = 0.85;

  let lightningTimer = 0;
  let lightningFlashActive = false;
  let lightningDuration = 0;

  return {
    group,
    rainPoints,
    groundMist,
    update(dt, weather, cameraPos, scene, sunLight, ambientLight, terrainMat) {
      const lerpSpeed = Math.min(1.0, dt * 2.8);

      // Target atmospheric parameters per weather condition
      let targetFogDensity = 0.0016;
      let targetFogHex = 0x0c131d;
      let targetSkyHex = 0x0a0f16;
      let targetSun = 2.2;
      let targetAmbient = 0.85;
      let targetRoughness = 0.85; // dry terrain
      let targetMistOpacity = 0.0;

      if (weather === 'rainy') {
        targetFogDensity = 0.0042;
        targetFogHex = 0x090e17;
        targetSkyHex = 0x070b12;
        targetSun = 0.85;
        targetAmbient = 0.55;
        targetRoughness = 0.22; // slick wet asphalt puddle reflections!
        targetMistOpacity = 0.15;
      } else if (weather === 'foggy') {
        targetFogDensity = 0.0085;
        targetFogHex = 0x1a2330;
        targetSkyHex = 0x161e2b;
        targetSun = 1.05;
        targetAmbient = 1.05;
        targetRoughness = 0.70;
        targetMistOpacity = 0.48;
      }

      // Smooth Fog Density & Color Lerp
      currentFogDensity = THREE.MathUtils.lerp(currentFogDensity, targetFogDensity, lerpSpeed);
      if (scene.fog && scene.fog instanceof THREE.FogExp2) {
        scene.fog.density = currentFogDensity;
        currentFogColor.lerp(new THREE.Color(targetFogHex), lerpSpeed);
        scene.fog.color.copy(currentFogColor);
      }

      // Smooth Sky Color Lerp
      currentSkyColor.lerp(new THREE.Color(targetSkyHex), lerpSpeed);
      if (scene.background && scene.background instanceof THREE.Color) {
        scene.background.copy(currentSkyColor);
      } else {
        scene.background = currentSkyColor.clone();
      }

      // Smooth Lighting Lerp
      currentSunIntensity = THREE.MathUtils.lerp(currentSunIntensity, targetSun, lerpSpeed);
      currentAmbientIntensity = THREE.MathUtils.lerp(currentAmbientIntensity, targetAmbient, lerpSpeed);

      // Distant lightning flash in rainy mode
      if (weather === 'rainy') {
        lightningTimer += dt;
        if (!lightningFlashActive && lightningTimer > 9.0 + Math.random() * 8.0) {
          lightningFlashActive = true;
          lightningDuration = 0.09;
          lightningTimer = 0;
        }

        if (lightningFlashActive) {
          lightningDuration -= dt;
          if (lightningDuration <= 0) {
            lightningFlashActive = false;
          }
        }
      } else {
        lightningFlashActive = false;
      }

      if (sunLight) {
        sunLight.intensity = lightningFlashActive ? 4.2 : currentSunIntensity;
        if (lightningFlashActive) {
          sunLight.color.setHex(0xe0f2fe);
        } else {
          sunLight.color.setHex(weather === 'rainy' ? 0x93c5fd : 0xfffaed);
        }
      }

      if (ambientLight) {
        ambientLight.intensity = currentAmbientIntensity;
      }

      // Smooth Ground Wetness (Roughness & Metalness adjustment)
      if (terrainMat) {
        currentWetnessRoughness = THREE.MathUtils.lerp(currentWetnessRoughness, targetRoughness, lerpSpeed);
        terrainMat.roughness = currentWetnessRoughness;
        terrainMat.metalness = weather === 'rainy' ? 0.35 : 0.15;
      }

      // Ground Mist Mesh
      const curMistOp = mistMat.opacity;
      mistMat.opacity = THREE.MathUtils.lerp(curMistOp, targetMistOpacity, lerpSpeed);
      groundMist.visible = mistMat.opacity > 0.01;
      groundMist.position.x = cameraPos.x;
      groundMist.position.z = cameraPos.z;

      // Rain Particles Simulation
      if (weather === 'rainy') {
        rainPoints.visible = true;
        const posAttr = rainGeo.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;

        const windDriftX = -6.0 * dt;
        const windDriftZ = 2.5 * dt;
        const spanH = 340;
        const halfSpan = spanH / 2;

        for (let i = 0; i < RAIN_COUNT; i++) {
          let px = arr[i * 3 + 0] + windDriftX;
          let py = arr[i * 3 + 1] - rainVelocities[i] * dt;
          let pz = arr[i * 3 + 2] + windDriftZ;

          // Recycle drop to top if hitting ground or out of view bounds
          const dx = px - cameraPos.x;
          const dz = pz - cameraPos.z;

          if (py < 0 || Math.abs(dx) > halfSpan || Math.abs(dz) > halfSpan) {
            px = cameraPos.x + (Math.random() - 0.5) * spanH;
            py = 115 + Math.random() * 25;
            pz = cameraPos.z + (Math.random() - 0.5) * spanH;
          }

          arr[i * 3 + 0] = px;
          arr[i * 3 + 1] = py;
          arr[i * 3 + 2] = pz;
        }

        posAttr.needsUpdate = true;
      } else {
        rainPoints.visible = false;
      }
    }
  };
}
