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
    // Photorealistic Petrochemical Refinery Ground: Asphalt access road network, concrete storage bunds, safety chevrons, pipe corridors
    canvas.width = 2048;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d')!;

    // 1. Dark gravel & aggregate base ground
    ctx.fillStyle = '#111722';
    ctx.fillRect(0, 0, 2048, 2048);

    // Fine industrial aggregate grain
    for (let i = 0; i < 32000; i++) {
      const x = Math.random() * 2048;
      const y = Math.random() * 2048;
      const g = Math.floor(20 + Math.random() * 28);
      ctx.fillStyle = `rgb(${g}, ${g + 3}, ${g + 7})`;
      ctx.fillRect(x, y, 2, 2);
    }

    const toPx = (wc: number) => 1024 + wc * (2048 / 1600);
    const toSpan = (w: number) => w * (2048 / 1600);

    // 2. Reinforced Concrete Equipment Slabs & Containment Bunds
    const concretePads = [
      // Crude Storage Tank Farm Bund Area
      { x: 160, z: -140, w: 320, d: 230 },
      // Pressurized Spheres Pad
      { x: -180, z: -120, w: 180, d: 180 },
      // Distillation & Processing Battery
      { x: -30, z: 100, w: 380, d: 180 },
      // Central Compressor Facility Pad
      { x: 0, z: 20, w: 100, d: 80 },
      // Electrical Switchyard Pad
      { x: -60, z: -20, w: 70, d: 65 }
    ];

    concretePads.forEach((pad) => {
      const px = toPx(pad.x - pad.w / 2);
      const pz = toPx(pad.z - pad.d / 2);
      const pw = toSpan(pad.w);
      const pd = toSpan(pad.d);

      // Concrete pad slab
      ctx.fillStyle = '#1c2534';
      ctx.fillRect(px, pz, pw, pd);

      // Expansion joints grid
      ctx.strokeStyle = '#28364a';
      ctx.lineWidth = 1.2;
      for (let ix = px; ix <= px + pw; ix += 32) {
        ctx.beginPath(); ctx.moveTo(ix, pz); ctx.lineTo(ix, pz + pd); ctx.stroke();
      }
      for (let iz = pz; iz <= pz + pd; iz += 32) {
        ctx.beginPath(); ctx.moveTo(px, iz); ctx.lineTo(px + pw, iz); ctx.stroke();
      }

      // Concrete containment perimeter wall / berm
      ctx.strokeStyle = '#3e4f68';
      ctx.lineWidth = 4;
      ctx.strokeRect(px, pz, pw, pd);
    });

    // 3. Heavy Asphalt Access Road Network
    const roads = [
      // Main logistics spine running North-South
      { x1: 0, z1: -720, x2: 0, z2: 720, width: 28 },
      // East-West cross avenues
      { x1: -340, z1: -140, x2: 340, z2: -140, width: 22 },
      { x1: -340, z1: 50, x2: 340, z2: 50, width: 22 },
      { x1: -340, z1: 200, x2: 340, z2: 200, width: 22 },
      // Tank farm perimeter access loops
      { x1: 160, z1: -255, x2: 160, z2: -25, width: 18 },
      { x1: 320, z1: -255, x2: 320, z2: -25, width: 18 }
    ];

    roads.forEach((r) => {
      ctx.fillStyle = '#161e29';
      if (r.x1 === r.x2) {
        // Vertical road
        const rx = toPx(r.x1) - toSpan(r.width) / 2;
        const rz1 = toPx(Math.min(r.z1, r.z2));
        const rlen = toSpan(Math.abs(r.z2 - r.z1));
        ctx.fillRect(rx, rz1, toSpan(r.width), rlen);

        // Dashed yellow centerline
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([10, 14]);
        ctx.beginPath();
        ctx.moveTo(toPx(r.x1), rz1);
        ctx.lineTo(toPx(r.x1), rz1 + rlen);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Horizontal road
        const rz = toPx(r.z1) - toSpan(r.width) / 2;
        const rx1 = toPx(Math.min(r.x1, r.x2));
        const rlen = toSpan(Math.abs(r.x2 - r.x1));
        ctx.fillRect(rx1, rz, rlen, toSpan(r.width));

        // Dashed yellow centerline
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([10, 14]);
        ctx.beginPath();
        ctx.moveTo(rx1, toPx(r.z1));
        ctx.lineTo(rx1 + rlen, toPx(r.z1));
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });

    // 4. Yellow/Black Safety Chevron Markings at Tank Farm Loading Bays
    const chevronAreas = [
      { x: 50, z: -25, w: 60, d: 20 },
      { x: -60, z: -20, w: 40, d: 15 },
      { x: 0, z: 55, w: 50, d: 15 }
    ];
    chevronAreas.forEach((ca) => {
      const cx = toPx(ca.x - ca.w / 2);
      const cz = toPx(ca.z - ca.d / 2);
      const cw = toSpan(ca.w);
      const cd = toSpan(ca.d);
      ctx.fillStyle = '#f5b84b';
      ctx.fillRect(cx, cz, cw, cd);
      ctx.fillStyle = '#0f172a';
      for (let s = cx - cd; s < cx + cw + cd; s += 16) {
        ctx.beginPath();
        ctx.moveTo(s, cz);
        ctx.lineTo(s + 8, cz);
        ctx.lineTo(s + 8 - cd, cz + cd);
        ctx.lineTo(s - cd, cz + cd);
        ctx.fill();
      }
    });

    // 5. Metallic Pipe Rack Corridors along roadways
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    [-15, 15].forEach((offset) => {
      const px = toPx(offset);
      ctx.beginPath();
      ctx.moveTo(px, toPx(-680));
      ctx.lineTo(px, toPx(680));
      ctx.stroke();
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;

  } else if (type === 'marine' || type === 'MAR-16') {
    // Photorealistic Deep Oceanic Surface: Deepwater marine gradient, bathymetric contours, wave crests, navigation fairway
    canvas.width = 2048;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d')!;

    // 1. Deep ocean abyss gradient
    const grad = ctx.createLinearGradient(0, 0, 2048, 2048);
    grad.addColorStop(0, '#020b14');
    grad.addColorStop(0.3, '#051b32');
    grad.addColorStop(0.7, '#072644');
    grad.addColorStop(1, '#031427');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 2048, 2048);

    const toPx = (wc: number) => 1024 + wc * (2048 / 1600);

    // 2. Realistic Oceanic Wave Swells & Micro-Ripples
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1.4;
    for (let y = 0; y < 2048; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 2048; x += 32) {
        const wave = Math.sin((x + y * 1.5) * 0.04) * 6 + Math.cos((x * 0.8 - y) * 0.02) * 4;
        ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }

    // Secondary high-frequency foam ripples
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.08)';
    ctx.lineWidth = 1.0;
    for (let y = 10; y < 2048; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 2048; x += 40) {
        const wave = Math.sin((x * 1.8 + y) * 0.07) * 3;
        ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }

    // 3. Marine Navigational Fairway Channel (Dashed Port & Starboard Guidance Lanes)
    // Starboard Channel Line (Green) from outer sea past Buoy-STBD-01 (X: 70, Z: -180) to Rig (0, 0)
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([14, 18]);
    ctx.beginPath();
    ctx.moveTo(toPx(70), toPx(-750));
    ctx.lineTo(toPx(70), toPx(-180));
    ctx.lineTo(toPx(45), toPx(-45));
    ctx.stroke();

    // Port Channel Line (Red) from outer sea past Buoy-PORT-01 (X: -70, Z: -180) to Rig (0, 0)
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(toPx(-70), toPx(-750));
    ctx.lineTo(toPx(-70), toPx(-180));
    ctx.lineTo(toPx(-45), toPx(-45));
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. Platform White Water Splash & Turbulence Zone around Rig at (0, 0)
    const rigPx = toPx(0);
    const rigPz = toPx(0);
    const splashGrad = ctx.createRadialGradient(rigPx, rigPz, 20, rigPx, rigPz, 80);
    splashGrad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    splashGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.25)');
    splashGrad.addColorStop(1, 'rgba(7, 38, 68, 0)');
    ctx.fillStyle = splashGrad;
    ctx.beginPath();
    ctx.arc(rigPx, rigPz, 80, 0, Math.PI * 2);
    ctx.fill();

    // 5. Support Vessel Propeller Wake Froth for VESSEL-AEGIS at (130, -60)
    const vPx = toPx(130);
    const vPz = toPx(-60);
    const wakeGrad = ctx.createLinearGradient(vPx, vPz, vPx, vPz + 140);
    wakeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    wakeGrad.addColorStop(0.4, 'rgba(224, 242, 254, 0.35)');
    wakeGrad.addColorStop(1, 'rgba(7, 38, 68, 0)');
    ctx.fillStyle = wakeGrad;
    ctx.beginPath();
    ctx.moveTo(vPx - 10, vPz);
    ctx.lineTo(vPx - 32, vPz + 140);
    ctx.lineTo(vPx + 32, vPz + 140);
    ctx.lineTo(vPx + 10, vPz);
    ctx.closePath();
    ctx.fill();

    // 6. Navigation Coordinate Ring around Drilling Platform
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
    ctx.lineWidth = 1.2;
    [120, 240, 380].forEach((r) => {
      ctx.beginPath();
      ctx.arc(rigPx, rigPz, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;

  } else if (type === 'tactical' || type === 'BENCH-01') {
    // Photorealistic Military Airbase & Drone Proving Ground: 1200m Jet Runway, Piano Keys, Numbers 09/27, Taxiways, Hex Launch Pads
    canvas.width = 2048;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d')!;

    // 1. Dark military airfield tarmac base
    ctx.fillStyle = '#0f141d';
    ctx.fillRect(0, 0, 2048, 2048);

    // Fine airfield aggregate texture
    for (let i = 0; i < 28000; i++) {
      const x = Math.random() * 2048;
      const y = Math.random() * 2048;
      const g = Math.floor(18 + Math.random() * 22);
      ctx.fillStyle = `rgb(${g}, ${g + 2}, ${g + 5})`;
      ctx.fillRect(x, y, 2, 2);
    }

    const toPx = (wc: number) => 1024 + wc * (2048 / 1600);
    const toSpan = (w: number) => w * (2048 / 1600);

    // 2. Main High-Traction Jet Runway (X: -600 to +600, Z: -26 to +26 -> Length 1200m, Width 52m)
    const rwyX = toPx(-600);
    const rwyZ = toPx(-26);
    const rwyW = toSpan(1200);
    const rwyH = toSpan(52);

    // Heavy dark asphalt pavement
    ctx.fillStyle = '#161b24';
    ctx.fillRect(rwyX, rwyZ, rwyW, rwyH);

    // Solid White Runway Edge Lines along north and south borders
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rwyX, rwyZ + 3); ctx.lineTo(rwyX + rwyW, rwyZ + 3);
    ctx.moveTo(rwyX, rwyZ + rwyH - 3); ctx.lineTo(rwyX + rwyW, rwyZ + rwyH - 3);
    ctx.stroke();

    // 3. Runway Threshold Piano Keys (16 stripes at West and East thresholds)
    ctx.fillStyle = '#f8fafc';
    const keyWidth = 3;
    const keyLen = toSpan(30);
    // West Threshold (Runway 09)
    for (let k = 0; k < 16; k++) {
      const ky = rwyZ + 8 + k * ((rwyH - 16) / 16);
      ctx.fillRect(rwyX + toSpan(15), ky, keyLen, keyWidth);
    }
    // East Threshold (Runway 27)
    for (let k = 0; k < 16; k++) {
      const ky = rwyZ + 8 + k * ((rwyH - 16) / 16);
      ctx.fillRect(rwyX + rwyW - toSpan(15) - keyLen, ky, keyLen, keyWidth);
    }

    // Runway Designation Numbers: "09" and "27"
    ctx.font = 'bold 36px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('09', rwyX + toSpan(75), toPx(0));
    ctx.fillText('27', rwyX + rwyW - toSpan(75), toPx(0));

    // 4. Dashed White Centerline
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.setLineDash([24, 18]);
    ctx.beginPath();
    ctx.moveTo(rwyX + toSpan(100), toPx(0));
    ctx.lineTo(rwyX + rwyW - toSpan(100), toPx(0));
    ctx.stroke();
    ctx.setLineDash([]);

    // 5. Touchdown Aiming Point Markers (Thick White Solid Blocks)
    ctx.fillStyle = '#f8fafc';
    const aimW = toSpan(42);
    const aimH = toSpan(8);
    // West aiming points
    ctx.fillRect(toPx(-420), toPx(-12), aimW, aimH);
    ctx.fillRect(toPx(-420), toPx(4), aimW, aimH);
    // East aiming points
    ctx.fillRect(toPx(420) - aimW, toPx(-12), aimW, aimH);
    ctx.fillRect(toPx(420) - aimW, toPx(4), aimW, aimH);

    // 6. Parallel Aircraft Taxiway (Z: -80, Width: 26m, Length: 1100m)
    const taxiX = toPx(-550);
    const taxiZ = toPx(-93);
    const taxiW = toSpan(1100);
    const taxiH = toSpan(26);

    ctx.fillStyle = '#141822';
    ctx.fillRect(taxiX, taxiZ, taxiW, taxiH);

    // Solid Yellow Taxiway Centerline & Edges
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(taxiX, toPx(-80)); ctx.lineTo(taxiX + taxiW, toPx(-80));
    ctx.stroke();

    // 7. High-Speed Connector Turnoffs connecting Runway to Taxiway at X: -220, 0, +220
    [-220, 0, 220].forEach((tx) => {
      const cx = toPx(tx - 12);
      const cz = toPx(-80);
      const cw = toSpan(24);
      const ch = toSpan(54);
      ctx.fillStyle = '#141822';
      ctx.fillRect(cx, cz, cw, ch);

      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(toPx(tx), toPx(-80));
      ctx.lineTo(toPx(tx), toPx(-26));
      ctx.stroke();
    });

    // 8. Hardened Aircraft Apron leading to Drone Hangars (X: -220 to -100, Z: -220 to -80)
    const apronX = toPx(-220);
    const apronZ = toPx(-220);
    const apronW = toSpan(140);
    const apronH = toSpan(140);
    ctx.fillStyle = '#181e2b';
    ctx.fillRect(apronX, apronZ, apronW, apronH);

    // Yellow taxiway lead-in lines to Hangars
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2;
    [-80, -180].forEach((hz) => {
      ctx.beginPath();
      ctx.moveTo(toPx(-100), toPx(hz));
      ctx.lineTo(toPx(-160), toPx(hz));
      ctx.stroke();
    });

    // 9. Autonomous Drone Swarm Hex Launch & Calibration Pads (Z: 75, X: -90, -30, 30, 90)
    [-90, -30, 30, 90].forEach((px, idx) => {
      const cx = toPx(px);
      const cy = toPx(75);
      const r = toSpan(16);

      // Pad concrete circle
      ctx.fillStyle = '#1b2230';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Glowing Amber Hexagon boundary
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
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

      // Pad Designation Text
      ctx.font = 'bold 14px monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.fillText(`PAD 0${idx + 1}`, cx, cy);
    });

    // 10. Precision Azimuth Compass Rose & Range Rings
    ctx.strokeStyle = 'rgba(81, 222, 163, 0.25)';
    ctx.lineWidth = 1.2;
    [100, 250, 450].forEach((rng) => {
      ctx.beginPath();
      ctx.arc(toPx(0), toPx(0), toSpan(rng), 0, Math.PI * 2);
      ctx.stroke();
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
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
    const streetWidthPx = 28 * (2048 / 1600); // 28m realistic street width
    const sidewalkWidthPx = 6 * (2048 / 1600); // 6m sidewalk border on each side

    // Grid coordinates for Avenues (X) and Cross-Streets (Z) creating distinct rectangular blocks
    const avenues = [-380, -200, -50, 130, 310, 470];
    const streets = [-390, -220, -60, 110, 270, 420];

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

    // 7. Central City Park & Civic Plaza (X: -25 to 105, Z: -35 to 85)
    const parkMinX = toPx(-25);
    const parkMaxX = toPx(105);
    const parkMinZ = toPx(-35);
    const parkMaxZ = toPx(85);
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

    // Central circular fountain pool (X: 40, Z: 25)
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
    // Industrial Refinery: Slick polished asphalt roads, medium roughness concrete slabs, high roughness gravel
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#b0b0b0'; // Rough gravel ground
    ctx.fillRect(0, 0, 1024, 1024);

    const toPx = (wc: number) => 512 + wc * (1024 / 1600);
    const toSpan = (w: number) => w * (1024 / 1600);

    // Concrete equipment slabs (#787878)
    const pads = [
      { x: 160, z: -140, w: 320, d: 230 },
      { x: -180, z: -120, w: 180, d: 180 },
      { x: -30, z: 100, w: 380, d: 180 },
      { x: 0, z: 20, w: 100, d: 80 },
      { x: -60, z: -20, w: 70, d: 65 }
    ];
    ctx.fillStyle = '#787878';
    pads.forEach(p => {
      ctx.fillRect(toPx(p.x - p.w / 2), toPx(p.z - p.d / 2), toSpan(p.w), toSpan(p.d));
    });

    // Asphalt roads: low roughness (#3a3a3a = shiny oiled asphalt)
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(toPx(-14), toPx(-720), toSpan(28), toSpan(1440));
    ctx.fillRect(toPx(-340), toPx(-151), toSpan(680), toSpan(22));
    ctx.fillRect(toPx(-340), toPx(39), toSpan(680), toSpan(22));
    ctx.fillRect(toPx(-340), toPx(189), toSpan(680), toSpan(22));

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
    return texture;

  } else if (type === 'marine' || type === 'MAR-16') {
    // Deep Ocean: Ultra-specular mirror water surface with rougher white water foam & boat wake
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#101010'; // Glassy oceanic water (roughness ~0.06)
    ctx.fillRect(0, 0, 1024, 1024);

    const toPx = (wc: number) => 512 + wc * (1024 / 1600);

    // Platform turbulence splash zone (#888888)
    ctx.fillStyle = '#888888';
    ctx.beginPath();
    ctx.arc(toPx(0), toPx(0), 40, 0, Math.PI * 2);
    ctx.fill();

    // Support vessel wake (#909090)
    ctx.beginPath();
    ctx.moveTo(toPx(130) - 6, toPx(-60));
    ctx.lineTo(toPx(130) - 20, toPx(-60) + 90);
    ctx.lineTo(toPx(130) + 20, toPx(-60) + 90);
    ctx.lineTo(toPx(130) + 6, toPx(-60));
    ctx.closePath();
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
    return texture;

  } else if (type === 'tactical' || type === 'BENCH-01') {
    // Tactical Military Airfield: High-traction runway (#3e3e3e), taxiway (#4c4c4c), apron (#606060), unpaved dirt (#a8a8a8)
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#a8a8a8'; // Surrounding arid airfield ground
    ctx.fillRect(0, 0, 1024, 1024);

    const toPx = (wc: number) => 512 + wc * (1024 / 1600);
    const toSpan = (w: number) => w * (1024 / 1600);

    // Jet Runway (smooth asphalt, high sheen)
    ctx.fillStyle = '#383838';
    ctx.fillRect(toPx(-600), toPx(-26), toSpan(1200), toSpan(52));

    // Parallel Taxiway
    ctx.fillStyle = '#484848';
    ctx.fillRect(toPx(-550), toPx(-93), toSpan(1100), toSpan(26));

    // Connector turnoffs
    [-220, 0, 220].forEach(tx => {
      ctx.fillRect(toPx(tx - 12), toPx(-80), toSpan(24), toSpan(54));
    });

    // Hardened Hangar Apron
    ctx.fillStyle = '#5c5c5c';
    ctx.fillRect(toPx(-220), toPx(-220), toSpan(140), toSpan(140));

    // Hex Drone Launch Pads (#404040)
    [-90, -30, 30, 90].forEach(px => {
      ctx.beginPath();
      ctx.arc(toPx(px), toPx(75), toSpan(16), 0, Math.PI * 2);
      ctx.fill();
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
    return texture;

  } else {
    // Realistic City Ground (GRID-07): Asphalt tire tracks, rougher sidewalks, granular park grass, mirror fountain
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#828282';
    ctx.fillRect(0, 0, 1024, 1024);

    const toPx = (wc: number) => 512 + wc * (1024 / 1600);
    const streetW = 28 * (1024 / 1600);
    const sidewalkW = 6 * (1024 / 1600);
    const avenues = [-380, -200, -50, 130, 310, 470];
    const streets = [-390, -220, -60, 110, 270, 420];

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
    const parkMinX = toPx(-25);
    const parkMaxX = toPx(105);
    const parkMinZ = toPx(-35);
    const parkMaxZ = toPx(85);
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

  } else if (type === 'marine' || type === 'MAR-16') {
    // Subtle oceanic wave ripple displacement
    for (let y = 0; y < 512; y += 8) {
      ctx.strokeStyle = `rgb(${120 + Math.sin(y * 0.1) * 35}, ${120 + Math.sin(y * 0.1) * 35}, ${120 + Math.sin(y * 0.1) * 35})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 16) {
        ctx.lineTo(x, y + Math.sin((x + y) * 0.08) * 3);
      }
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
    return texture;

  } else if (type === 'industrial' || type === 'IND-TF3') {
    // Raised concrete containment berms
    const toPx = (wc: number) => 256 + wc * (512 / 1600);
    const toSpan = (w: number) => w * (512 / 1600);
    ctx.strokeStyle = '#b8b8b8';
    ctx.lineWidth = 3;
    const pads = [
      { x: 160, z: -140, w: 320, d: 230 },
      { x: -180, z: -120, w: 180, d: 180 },
      { x: -30, z: 100, w: 380, d: 180 }
    ];
    pads.forEach(p => {
      ctx.strokeRect(toPx(p.x - p.w / 2), toPx(p.z - p.d / 2), toSpan(p.w), toSpan(p.d));
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
    return texture;

  } else if (type === 'tactical' || type === 'BENCH-01') {
    // Raised runway asphalt edges and taxiway shoulder seams
    const toPx = (wc: number) => 256 + wc * (512 / 1600);
    const toSpan = (w: number) => w * (512 / 1600);
    ctx.strokeStyle = '#a6a6a6';
    ctx.lineWidth = 2;
    // Runway border lips
    ctx.strokeRect(toPx(-600), toPx(-26), toSpan(1200), toSpan(52));
    ctx.strokeRect(toPx(-550), toPx(-93), toSpan(1100), toSpan(26));
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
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
    const streetW = 28 * (512 / 1600);
    const sidewalkW = 6 * (512 / 1600);
    const avenues = [-380, -200, -50, 130, 310, 470];
    const streets = [-390, -220, -60, 110, 270, 420];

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
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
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

    const whiteBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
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
      // OFFSHORE MARINE COMPLEX: Deepwater Drilling Platform, Support Vessel, Kinetic Wind Turbines & Navigation Buoys
      const yellowRigMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.6, roughness: 0.35 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.4 });
      const vesselHullMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
      const flameMat = new THREE.MeshStandardMaterial({ color: 0xff7700, emissive: 0xff5500, emissiveIntensity: 5.0 });
      const greenLightMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 4.0 });
      const turbineMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.4, roughness: 0.3 });

      obstacles.forEach((obs) => {
        const obsGroup = new THREE.Group();
        obsGroup.position.set(obs.position.x, 0, obs.position.z);

        const style = obs.style || 'wind_turbine';

        if (style === 'oil_rig_platform') {
          // Semi-Submersible Oil Drilling Platform: 4 jacket columns, cross-trusses, decks, drilling derrick, helipad, flare boom
          const colRadius = 3.6;
          const colH = 40;
          const colSpan = 26;

          // 4 massive jacket legs extending into ocean
          [-colSpan, colSpan].forEach((lx) => {
            [-colSpan, colSpan].forEach((lz) => {
              const leg = new THREE.Mesh(new THREE.CylinderGeometry(colRadius, colRadius, colH, 16), yellowRigMat);
              leg.position.set(lx, colH / 2 - 4, lz);
              leg.castShadow = true;
              obsGroup.add(leg);
            });
          });

          // Horizontal & cross-diagonal structural tubular steel trusses
          [-colSpan, colSpan].forEach((lx) => {
            const beamGeo = new THREE.BoxGeometry(2.2, 2.2, colSpan * 2);
            const beam = new THREE.Mesh(beamGeo, darkSteelMat);
            beam.position.set(lx, 16, 0);
            obsGroup.add(beam);
          });
          [-colSpan, colSpan].forEach((lz) => {
            const beamGeo = new THREE.BoxGeometry(colSpan * 2, 2.2, 2.2);
            const beam = new THREE.Mesh(beamGeo, darkSteelMat);
            beam.position.set(0, 16, lz);
            obsGroup.add(beam);
          });

          // Lower Cellar Deck
          const cellarDeck = new THREE.Mesh(new THREE.BoxGeometry(colSpan * 2 + 10, 2.5, colSpan * 2 + 10), darkSteelMat);
          cellarDeck.position.set(0, 24, 0);
          cellarDeck.castShadow = true;
          cellarDeck.receiveShadow = true;
          obsGroup.add(cellarDeck);

          // Main Production Deck
          const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(colSpan * 2 + 16, 3.5, colSpan * 2 + 16), yellowRigMat);
          mainDeck.position.set(0, 31, 0);
          mainDeck.castShadow = true;
          mainDeck.receiveShadow = true;
          obsGroup.add(mainDeck);

          // Living Quarters & Radio Module on deck
          const lq = new THREE.Mesh(new THREE.BoxGeometry(20, 14, 18), darkSteelMat);
          lq.position.set(-14, 38, -14);
          lq.castShadow = true;
          obsGroup.add(lq);

          // Tall Yellow Drilling Derrick (34m lattice tower)
          const derrick = new THREE.Group();
          derrick.position.set(4, 33, 4);
          const derrickBase = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 9.0, 34, 4), yellowRigMat);
          derrickBase.position.y = 17;
          derrickBase.rotation.y = Math.PI / 4;
          derrickBase.castShadow = true;
          derrick.add(derrickBase);

          const crownBlock = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.0, 3.5), darkSteelMat);
          crownBlock.position.y = 35;
          derrick.add(crownBlock);

          const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(1.0, 8, 8), beaconMat);
          topBeacon.position.y = 37.5;
          derrick.add(topBeacon);
          obsGroup.add(derrick);

          // Cantilevered Octagonal Helideck extending Northwest
          const helideckGroup = new THREE.Group();
          helideckGroup.position.set(-28, 36, 18);

          const heliDeckMesh = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 1.2, 8), helipadDeckMat);
          heliDeckMesh.castShadow = true;
          heliDeckMesh.receiveShadow = true;
          helideckGroup.add(heliDeckMesh);

          // Helideck 'H' Marking & Boundary Ring
          const hRing = new THREE.Mesh(new THREE.RingGeometry(8, 9, 24), helipadYellowMat);
          hRing.rotation.x = -Math.PI / 2;
          hRing.position.y = 0.65;
          helideckGroup.add(hRing);

          // Helideck perimeter safety green LED lights
          for (let a = 0; a < 8; a++) {
            const rad = (Math.PI / 4) * a;
            const led = new THREE.Mesh(new THREE.SphereGeometry(0.4, 6, 6), helipadGreenLightMat);
            led.position.set(13.8 * Math.cos(rad), 0.7, 13.8 * Math.sin(rad));
            helideckGroup.add(led);
          }
          obsGroup.add(helideckGroup);

          // Articulated Pedestal Crane on deck
          const crane = new THREE.Group();
          crane.position.set(22, 33, -16);
          const cranePost = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 7, 8), yellowRigMat);
          cranePost.position.y = 3.5;
          crane.add(cranePost);
          const craneCab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 4.0), yellowRigMat);
          craneCab.position.set(0, 7.5, 0);
          crane.add(craneCab);
          const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 26), yellowRigMat);
          craneBoom.position.set(0, 14, 10);
          craneBoom.rotation.x = -Math.PI / 6;
          crane.add(craneBoom);
          obsGroup.add(crane);

          // 45-degree Angled Emergency Gas Flare Boom extending Southeast over water
          const flareBoom = new THREE.Group();
          flareBoom.position.set(20, 31, 20);
          const boomBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.4, 38, 6), darkSteelMat);
          boomBeam.rotation.z = -Math.PI / 4;
          boomBeam.rotation.y = Math.PI / 4;
          boomBeam.position.set(13, 13, 13);
          flareBoom.add(boomBeam);

          const flareBurner = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4.5, 8), flameMat);
          flareBurner.position.set(26.5, 27, 26.5);
          flareBurner.rotation.x = Math.PI;
          flareBoom.add(flareBurner);
          obsGroup.add(flareBoom);

        } else if (style === 'support_vessel') {
          // Platform Supply Vessel (PSV): Hull, superstructure bridge, radar mast, containers on aft cargo deck
          const w = obs.size.x;
          const d = obs.size.z;

          // Main ship hull with raked bow
          const hull = new THREE.Mesh(new THREE.BoxGeometry(w, 8, d), vesselHullMat);
          hull.position.y = 4;
          hull.castShadow = true;
          obsGroup.add(hull);

          // Bow bulb / raked forecastle
          const bowCap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.48, 18, 4), vesselHullMat);
          bowCap.rotation.x = Math.PI / 2;
          bowCap.rotation.z = Math.PI / 4;
          bowCap.position.set(0, 4, -d / 2 - 8);
          obsGroup.add(bowCap);

          // Forward Wheelhouse / Navigation Bridge
          const bridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 11, 24), yellowRigMat);
          bridge.position.set(0, 13.5, -d * 0.22);
          bridge.castShadow = true;
          obsGroup.add(bridge);

          // Navigation windows band
          const winBand = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 2.2, 22), darkSteelMat);
          winBand.position.set(0, 16.5, -d * 0.22);
          obsGroup.add(winBand);

          // Mast with radar
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 10, 6), darkSteelMat);
          mast.position.set(0, 24, -d * 0.22);
          obsGroup.add(mast);

          const radarScanner = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.4, 0.8), turbineMat);
          radarScanner.position.set(0, 28, -d * 0.22);
          obsGroup.add(radarScanner);

          // Aft Cargo Deck Loaded with Intermodal Containers
          const containerColors = [0x2563eb, 0xdc2626, 0xf59e0b, 0x16a34a, 0x0284c7, 0x9333ea];
          let cIdx = 0;
          [-5, 5].forEach((cx) => {
            [-12, 6, 24].forEach((cz) => {
              const cMat = new THREE.MeshStandardMaterial({ color: containerColors[cIdx % containerColors.length], roughness: 0.5 });
              const container = new THREE.Mesh(new THREE.BoxGeometry(7, 6.2, 15), cMat);
              container.position.set(cx, 11, cz);
              container.castShadow = true;
              obsGroup.add(container);
              cIdx++;
            });
          });

        } else if (style === 'channel_buoy_port' || style === 'channel_buoy_stbd') {
          const isPort = style === 'channel_buoy_port';
          const buoyMat = new THREE.MeshStandardMaterial({
            color: isPort ? 0xef4444 : 0x22c55e,
            metalness: 0.4,
            roughness: 0.35
          });

          // Conical buoy body
          const body = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.8, 8, 12), buoyMat);
          body.position.y = 4;
          body.castShadow = true;
          obsGroup.add(body);

          // Superstructure daymark cage
          const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 4.5, 6), darkSteelMat);
          cage.position.y = 9.5;
          obsGroup.add(cage);

          // LED Marine Warning Beacon
          const beaconLed = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), isPort ? beaconMat : greenLightMat);
          beaconLed.position.y = 12.2;
          obsGroup.add(beaconLed);

        } else {
          // Offshore Kinetic Wind Turbine
          // Yellow water-level transition piece
          const baseTrans = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 14, 16), yellowRigMat);
          baseTrans.position.y = 7;
          baseTrans.castShadow = true;
          obsGroup.add(baseTrans);

          // Maintenance access ladder & platform
          const platform = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 1.0, 16), darkSteelMat);
          platform.position.y = 14;
          obsGroup.add(platform);

          // Slender white tubular steel tower (125m)
          const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.6, 111, 16), turbineMat);
          tower.position.y = 69.5;
          tower.castShadow = true;
          obsGroup.add(tower);

          // Nacelle housing
          const nacelle = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.2, 16), turbineMat);
          nacelle.position.set(0, 125, 0);
          nacelle.castShadow = true;
          obsGroup.add(nacelle);

          // Rotor Hub
          const hub = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 16), turbineMat);
          hub.position.set(0, 125, 8.5);
          obsGroup.add(hub);

          // 3 Aerodynamic blades
          const bladeGeo = new THREE.BoxGeometry(1.4, 48, 0.4);
          [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((angle) => {
            const blade = new THREE.Mesh(bladeGeo, turbineMat);
            blade.position.set(Math.sin(angle) * 24, 125 + Math.cos(angle) * 24, 8.5);
            blade.rotation.z = -angle;
            blade.castShadow = true;
            obsGroup.add(blade);
          });

          // Top red aviation beacon
          const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), beaconMat);
          topBeacon.position.set(0, 128.5, 0);
          obsGroup.add(topBeacon);
        }

        obstacleMeshes.add(obsGroup);
      });

    } else if (scId === 'IND-TF3') {
      // PETROCHEMICAL REFINERY & INDUSTRIAL LOGISTICS COMPLEX
      const tankSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
      const pipeSteelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.25 });
      const flameMat = new THREE.MeshStandardMaterial({ color: 0xff7700, emissive: 0xff5500, emissiveIntensity: 5.0 });
      const bundWallMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.15, roughness: 0.85 });
      const sphereMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.4 });

      obstacles.forEach((obs) => {
        const indGroup = new THREE.Group();
        indGroup.position.set(obs.position.x, 0, obs.position.z);

        const style = obs.style || 'storage_tank';
        const h = obs.size.y;
        const rad = obs.radius || 18;

        if (style === 'flare_stack') {
          // High-Pressure Gas Flare Stack: 4-leg structural lattice tower, gas riser pipe, catwalks, emissive flare flame
          const latticeTower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 4.8, h, 4), industrialMat);
          latticeTower.position.y = h / 2;
          latticeTower.rotation.y = Math.PI / 4;
          latticeTower.castShadow = true;
          indGroup.add(latticeTower);

          // Central gas exhaust pipe
          const riserPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, h + 3, 12), pipeSteelMat);
          riserPipe.position.y = (h + 3) / 2;
          indGroup.add(riserPipe);

          // Inspection platform catwalk at 65% height
          const platform = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.8, 12), industrialMat);
          platform.position.y = h * 0.65;
          indGroup.add(platform);

          // Active Gas Flare Burner Flame
          const flameCone = new THREE.Mesh(new THREE.ConeGeometry(2.4, 7.5, 10), flameMat);
          flameCone.position.y = h + 5.5;
          flameCone.rotation.x = Math.PI;
          indGroup.add(flameCone);

          // Red aviation warning beacon
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
          beacon.position.set(2.2, h + 1, 0);
          indGroup.add(beacon);

        } else if (style === 'distillation_col') {
          // Fractionating Distillation Column: Vertical steel tower with multiple circular catwalks, external piping, domed cap
          const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h - 6, 24), tankSteelMat);
          colMesh.position.y = (h - 6) / 2;
          colMesh.castShadow = true;
          colMesh.receiveShadow = true;
          indGroup.add(colMesh);

          // Top domed head
          const dome = new THREE.Mesh(new THREE.SphereGeometry(rad, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), tankSteelMat);
          dome.position.y = h - 6;
          indGroup.add(dome);

          // Multiple circular railed catwalk rings
          const catwalkLevels = [0.25, 0.5, 0.75, 0.92];
          catwalkLevels.forEach((pct) => {
            const ring = new THREE.Mesh(new THREE.RingGeometry(rad * 1.02, rad * 1.25, 20), industrialMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = h * pct;
            indGroup.add(ring);
          });

          // Vertical external conduits
          [-1, 1].forEach((dir) => {
            const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, h, 8), pipeSteelMat);
            conduit.position.set(dir * (rad + 0.8), h / 2, 0);
            indGroup.add(conduit);
          });

          // Top beacon
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
          beacon.position.set(0, h + 2, 0);
          indGroup.add(beacon);

        } else if (style === 'hortonsphere') {
          // Pressurized Gas Hortonsphere: Spherical vessel elevated on 8 diagonal tubular support legs
          const sphereCenterY = rad + 5.0;
          const sphereMesh = new THREE.Mesh(new THREE.SphereGeometry(rad, 24, 20), sphereMat);
          sphereMesh.position.y = sphereCenterY;
          sphereMesh.castShadow = true;
          sphereMesh.receiveShadow = true;
          indGroup.add(sphereMesh);

          // Equator inspection walkway ring
          const ring = new THREE.Mesh(new THREE.RingGeometry(rad * 1.02, rad * 1.18, 24), industrialMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = sphereCenterY;
          indGroup.add(ring);

          // 8 diagonal tubular support legs
          for (let i = 0; i < 8; i++) {
            const ang = (Math.PI / 4) * i;
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, sphereCenterY + 2, 8), industrialMat);
            leg.position.set(Math.cos(ang) * (rad * 0.85), (sphereCenterY + 2) / 2, Math.sin(ang) * (rad * 0.85));
            leg.castShadow = true;
            indGroup.add(leg);
          }

        } else if (style === 'storage_tank') {
          // Bulk Hydrocarbon Storage Tank: Cylindrical tank, floating roof, spiral staircase, reinforced concrete bund wall
          const tankMesh = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 28), tankSteelMat);
          tankMesh.position.y = h / 2;
          tankMesh.castShadow = true;
          tankMesh.receiveShadow = true;
          indGroup.add(tankMesh);

          // Low-pitch conical roof
          const roof = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.02, 3.5, 28), roofMat);
          roof.position.y = h + 1.75;
          indGroup.add(roof);

          // Perimeter Concrete Containment Bund Dike Wall (Berm)
          const bundRad = rad * 1.28;
          const bundGeo = new THREE.CylinderGeometry(bundRad, bundRad + 1.2, 3.6, 28, 1, true);
          const bund = new THREE.Mesh(bundGeo, bundWallMat);
          bund.position.y = 1.8;
          bund.castShadow = true;
          indGroup.add(bund);

        } else if (style === 'compressor_bld') {
          // Industrial Compressor Hall: Corrugated structure with rooftop exhaust vents & roll-up bay doors
          const w = obs.size.x;
          const d = obs.size.z;

          const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), industrialMat);
          hall.position.y = h / 2;
          hall.castShadow = true;
          hall.receiveShadow = true;
          indGroup.add(hall);

          // Rooftop exhaust chimneys
          [-w * 0.28, 0, w * 0.28].forEach((cx) => {
            const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 9, 12), pipeSteelMat);
            stack.position.set(cx, h + 4.5, 0);
            indGroup.add(stack);
          });

        } else {
          // Electrical Substation & Switchgear
          const w = obs.size.x;
          const d = obs.size.z;

          const subBuilding = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, h, d * 0.6), industrialMat);
          subBuilding.position.set(-w * 0.2, h / 2, 0);
          subBuilding.castShadow = true;
          indGroup.add(subBuilding);

          // Transformer Banks with cooling radiators
          [-6, 6].forEach((tz) => {
            const trans = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 8), darkSteelMat);
            trans.position.set(w * 0.22, 4, tz);
            indGroup.add(trans);
          });
        }

        obstacleMeshes.add(indGroup);
      });

    } else if (scId === 'BENCH-01') {
      // TACTICAL MILITARY AIRBASE & AUTONOMOUS DRONE PROVING GROUND
      const atcGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.9, roughness: 0.1, transparent: true, opacity: 0.85 });
      const radomeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.05 });
      const hangarConcreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.15 });
      const hazardYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4 });

      obstacles.forEach((obs) => {
        const baseGroup = new THREE.Group();
        baseGroup.position.set(obs.position.x, 0, obs.position.z);

        const style = obs.style || 'hardened_hangar';
        const h = obs.size.y;
        const rad = obs.radius || 13;

        if (style === 'atc_tower') {
          // Air Traffic Control Tower: Hexagonal concrete shaft (48m), cantilevered glass cab, wrap-around catwalk, radar dish
          const towerH = 44;
          const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 7.8, towerH, 6), industrialMat);
          shaft.position.y = towerH / 2;
          shaft.castShadow = true;
          baseGroup.add(shaft);

          // Cantilevered Observation Glass Cab
          const cabGeo = new THREE.CylinderGeometry(8.8, 6.2, 7.5, 6);
          const cabMesh = new THREE.Mesh(cabGeo, atcGlassMat);
          cabMesh.position.y = towerH + 3.75;
          baseGroup.add(cabMesh);

          // Wrap-around exterior catwalk balcony
          const balcony = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, 0.8, 6), industrialMat);
          balcony.position.y = towerH;
          baseGroup.add(balcony);

          // Roof Flat Deck & Spinning Surveillance Radar
          const roof = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.8, 1.2, 6), industrialMat);
          roof.position.y = towerH + 8.1;
          baseGroup.add(roof);

          const radarDish = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 4.0, 6), industrialMat);
          radarDish.position.y = towerH + 10.1;
          baseGroup.add(radarDish);

          const antennaMesh = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.2, 0.6), radomeWhiteMat);
          antennaMesh.position.y = towerH + 12.1;
          baseGroup.add(antennaMesh);

          // Dual red aviation beacons
          [-4, 4].forEach((bx) => {
            const b = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8), beaconMat);
            b.position.set(bx, towerH + 9, 0);
            baseGroup.add(b);
          });

        } else if (style === 'hardened_hangar') {
          // Bomb-Resistant Hardened Aircraft Shelter (HAS): Reinforced curved concrete arch with sliding blast doors
          const w = obs.size.x;
          const h = obs.size.y;
          const d = obs.size.z;

          // Arched reinforced concrete vault
          const archGeo = new THREE.CylinderGeometry(w / 2, w / 2, d, 20, 1, false, 0, Math.PI);
          archGeo.rotateZ(Math.PI / 2);
          const archMesh = new THREE.Mesh(archGeo, hangarConcreteMat);
          archMesh.position.y = 0;
          archMesh.castShadow = true;
          archMesh.receiveShadow = true;
          baseGroup.add(archMesh);

          // Front sliding blast doors with yellow hazard chevron warning border
          const door = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.75, 1.5), industrialMat);
          door.position.set(0, (h * 0.75) / 2, d / 2 + 0.5);
          door.castShadow = true;
          baseGroup.add(door);

          const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 1.0, 1.8), hazardYellowMat);
          doorTrim.position.set(0, h * 0.75 + 0.5, d / 2 + 0.5);
          baseGroup.add(doorTrim);

          // Exterior apron floodlight poles
          [-w * 0.45, w * 0.45].forEach((lx) => {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 18, 6), industrialMat);
            pole.position.set(lx, 9, d / 2 + 4);
            baseGroup.add(pole);

            const lightHead = new THREE.Mesh(new THREE.SphereGeometry(0.6, 6, 6), lampGlowMat);
            lightHead.position.set(lx, 18, d / 2 + 4);
            baseGroup.add(lightHead);
          });

        } else if (style === 'radar_radome') {
          // Tactical SATCOM Radar Radome: Fortified hexagonal command bunker base + gleaming white geodesic radome
          const baseH = 10;
          const bunker = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.1, rad * 1.25, baseH, 6), industrialMat);
          bunker.position.y = baseH / 2;
          bunker.castShadow = true;
          bunker.receiveShadow = true;
          baseGroup.add(bunker);

          // Geodesic Radome Sphere
          const radomeMesh = new THREE.Mesh(new THREE.SphereGeometry(rad, 24, 20), radomeWhiteMat);
          radomeMesh.position.y = baseH + rad * 0.85;
          radomeMesh.castShadow = true;
          baseGroup.add(radomeMesh);

          // Secondary parabolic dish antenna
          const dish = new THREE.Mesh(new THREE.SphereGeometry(3.5, 12, 12, 0, Math.PI, 0, Math.PI), radomeWhiteMat);
          dish.position.set(rad * 0.85, baseH + 4, 0);
          dish.rotation.x = Math.PI / 4;
          dish.rotation.y = Math.PI / 3;
          baseGroup.add(dish);

        } else {
          // Avionics Drone Calibration Complex
          const w = obs.size.x;
          const d = obs.size.z;

          const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), industrialMat);
          hall.position.y = h / 2;
          hall.castShadow = true;
          hall.receiveShadow = true;
          baseGroup.add(hall);

          // Staging bay doors
          [-w * 0.25, w * 0.25].forEach((bx) => {
            const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(14, h * 0.7, 1.2), decoPodiumMat);
            bayDoor.position.set(bx, (h * 0.7) / 2, d / 2 + 0.2);
            baseGroup.add(bayDoor);
          });
        }

        obstacleMeshes.add(baseGroup);
      });

      // Runway threshold approach strobe bars (PAPI units)
      [-610, 610].forEach((px) => {
        const papi = new THREE.Group();
        papi.position.set(px, 0, 0);
        for (let l = -18; l <= 18; l += 9) {
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), whiteBeaconMat);
          lamp.position.set(0, 1.2, l);
          papi.add(lamp);
        }
        obstacleMeshes.add(papi);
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
      // Central City Park (Quadrant X: -25 to 105, Z: -35 to 85)
      for (let i = 0; i < 34; i++) {
        const tx = -18 + Math.random() * 115;
        const tz = -28 + Math.random() * 105;
        // Keep clear of central fountain (center: 40, 25)
        if (Math.hypot(tx - 40, tz - 25) < 16) continue;

        const tree = createDeciduousTree(0.9 + Math.random() * 0.4);
        tree.position.set(tx, 0, tz);
        propsGroup.add(tree);
      }

      // Central Fountain Monument in the Park (Center: 40, 0, 25)
      const fountainGroup = new THREE.Group();
      fountainGroup.position.set(40, 0, 25);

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
      const avenueTreeCoords = [-380, -200, -50, 130, 310, 470];
      const streetCoords = [-390, -220, -60, 110, 270, 420];
      avenueTreeCoords.forEach((ax) => {
        for (let z = -350; z <= 380; z += 48) {
          if (streetCoords.some((sz) => Math.abs(z - sz) < 22)) continue; // Crossroad clearance
          if (ax >= -35 && ax <= 115 && z >= -45 && z <= 95) continue; // Park block clearance

          [-17, 17].forEach((sideOffset) => {
            const tree = createDeciduousTree(0.75 + Math.random() * 0.25);
            tree.position.set(ax + sideOffset, 0, z);
            propsGroup.add(tree);
          });
        }
      });

      // Cast-Iron Street Lamps along sidewalks and avenue intersections
      avenueTreeCoords.forEach((ax) => {
        for (let z = -350; z <= 380; z += 64) {
          if (ax >= -35 && ax <= 115 && z >= -45 && z <= 95) continue; // Park block clearance
          [-17, 17].forEach((sideOffset) => {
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
      // Industrial Pipe Racks & Overhead Utility Bridges connecting chemical storage tanks
      const pipeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.25 });
      const pipeTrestleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.6 });

      // Major pipe rack running along X axis connecting distillation units to storage farm
      for (let r = 0; r < 3; r++) {
        const py = 6 + r * 2.5;
        const pipeGeo = new THREE.CylinderGeometry(0.5, 0.5, 520, 12);
        pipeGeo.rotateZ(Math.PI / 2);
        const pipe = new THREE.Mesh(pipeGeo, pipeMat);
        pipe.position.set(0, py, -40);
        propsGroup.add(pipe);
      }

      // Trestle support bents
      for (let px = -240; px <= 240; px += 40) {
        const bent = new THREE.Mesh(new THREE.BoxGeometry(1.6, 12, 4.0), pipeTrestleMat);
        bent.position.set(px, 6, -40);
        propsGroup.add(bent);
      }

    } else if (scId === 'MAR-16') {
      // Subsea Wellhead Templates & Floating Warning Markers
      const subseaMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.3 });
      [-1, 1].forEach((dir) => {
        const wellhead = new THREE.Mesh(new THREE.BoxGeometry(12, 4, 12), subseaMat);
        wellhead.position.set(dir * 50, 2, dir * 45);
        propsGroup.add(wellhead);
      });

    } else if (scId === 'BENCH-01') {
      // Runway Edge Lights: White omnidirectional runway edge fixtures along north & south borders, green threshold bars
      const whiteLightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 3.5 });
      const greenThresholdMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 4.0 });

      // North and South edge lights along 1200m runway
      for (let rx = -580; rx <= 580; rx += 40) {
        [-26.5, 26.5].forEach((rz) => {
          const fixture = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 6), whiteLightMat);
          fixture.position.set(rx, 0.4, rz);
          propsGroup.add(fixture);
        });
      }

      // Green threshold end lights across runway ends
      [-600, 600].forEach((rx) => {
        for (let rz = -25; rz <= 25; rz += 5) {
          const tLight = new THREE.Mesh(new THREE.SphereGeometry(0.4, 6, 6), greenThresholdMat);
          tLight.position.set(rx, 0.4, rz);
          propsGroup.add(tLight);
        }
      });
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
      if (terrainMat.map) terrainMat.map.needsUpdate = true;
      if (terrainMat.roughnessMap) terrainMat.roughnessMap.needsUpdate = true;
      if (terrainMat.bumpMap) terrainMat.bumpMap.needsUpdate = true;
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
