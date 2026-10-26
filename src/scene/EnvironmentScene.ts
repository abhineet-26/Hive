import * as THREE from 'three';
import { ObstacleObject, Vec3D } from '../types/simulation';

// Procedural Canvas Texture for Terrain Grid & Airfield Runway Surface
function createProceduralTerrainTexture(type: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  if (type === 'mountain') {
    // Rich alpine rock and mossy earth with contours
    ctx.fillStyle = '#18241e';
    ctx.fillRect(0, 0, 1024, 1024);

    // Granite speckling
    for (let i = 0; i < 24000; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 1024;
      const gray = Math.floor(35 + Math.random() * 45);
      ctx.fillStyle = `rgb(${gray}, ${gray + 6}, ${gray - 2})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Topographical contour lines
    ctx.strokeStyle = 'rgba(75, 120, 95, 0.22)';
    ctx.lineWidth = 1.2;
    for (let r = 80; r <= 500; r += 55) {
      ctx.beginPath();
      ctx.arc(512, 512, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (type === 'industrial') {
    // Concrete industrial logistics park with caution zones
    ctx.fillStyle = '#151d28';
    ctx.fillRect(0, 0, 1024, 1024);

    // Fine concrete grain
    for (let i = 0; i < 15000; i++) {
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
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }

    // Yellow hazard diagonal safety hatch marks
    ctx.fillStyle = '#f5b84b';
    for (let i = 380; i < 644; i += 40) {
      ctx.beginPath();
      ctx.moveTo(i, 480);
      ctx.lineTo(i + 20, 480);
      ctx.lineTo(i + 10, 544);
      ctx.lineTo(i - 10, 544);
      ctx.fill();
    }
  } else {
    // Urban & Strategic Airbase Grid (GRID-07): Realistic Asphalt Runway & Drone Launch Pads
    ctx.fillStyle = '#0f1620';
    ctx.fillRect(0, 0, 1024, 1024);

    // Asphalt aggregate speckling
    for (let i = 0; i < 30000; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 1024;
      const tone = Math.floor(20 + Math.random() * 25);
      ctx.fillStyle = `rgb(${tone}, ${tone + 2}, ${tone + 4})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Coordinate grid overlay
    ctx.strokeStyle = '#1b2533';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 1024; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }

    // Major tactical sector boundaries
    ctx.strokeStyle = 'rgba(69, 185, 244, 0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 1024; i += 256) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }

    // Central Drone Flight Strip & Runway (X-corridor)
    ctx.fillStyle = '#172230';
    ctx.fillRect(128, 460, 768, 104);

    // Runway threshold white stripes (piano keys)
    ctx.fillStyle = '#eaf1f8';
    for (let x = 140; x < 240; x += 14) {
      ctx.fillRect(x, 470, 7, 84);
      ctx.fillRect(1024 - x - 7, 470, 7, 84);
    }

    // Centerline dashed runway guide
    ctx.fillStyle = '#f5b84b';
    for (let x = 270; x < 750; x += 48) {
      ctx.fillRect(x, 508, 28, 8);
    }

    // Runway designation identifiers
    ctx.font = 'bold 32px monospace';
    ctx.fillStyle = '#eaf1f8';
    ctx.fillText('09L', 260, 520);
    ctx.fillText('27R', 710, 520);

    // Circular Helipad Launch Pad 1 (West)
    ctx.strokeStyle = '#51dea3';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(320, 280, 85, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#8ad2ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(320, 280, 95, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = 'bold 64px sans-serif';
    ctx.fillStyle = '#51dea3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', 320, 280);

    // Circular Helipad Launch Pad 2 (East)
    ctx.strokeStyle = '#8ad2ff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(704, 280, 85, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#51dea3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(704, 280, 95, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#8ad2ff';
    ctx.fillText('H', 704, 280);

    // Reset alignment
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(type === 'mountain' ? 12 : 8, type === 'mountain' ? 12 : 8);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Procedural Architectural Facade Texture with illuminated window grids
function createBuildingFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Dark architectural structural facade panels
  ctx.fillStyle = '#141d27';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 16;
  const rows = 16;
  const padX = 5;
  const padY = 8;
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
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 4);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function getTerrainElevation(x: number, z: number, terrainType: string): number {
  if (terrainType === 'tactical' || terrainType === 'marine') {
    return 0;
  }
  if (terrainType === 'mountain' || terrainType === 'VAL-B9') {
    // Mountain peaks and valleys (0 to 140m)
    const d1 = Math.sin(x * 0.005) * Math.cos(z * 0.005) * 55.0;
    const d2 = Math.cos(x * 0.012 + z * 0.008) * 28.0;
    const d3 = Math.sin(x * 0.02) * 12.0;
    const r = Math.sqrt(x * x + z * z);
    // valley in center (campsite)
    const valleyFactor = Math.min(1.0, Math.max(0.1, r / 220));
    return Math.max(0, (d1 + d2 + d3 + 40) * valleyFactor);
  }
  if (terrainType === 'urban' || terrainType === 'GRID-07') {
    // Subtle undulation with road corridors
    return Math.max(0, Math.sin(x * 0.008) * Math.cos(z * 0.008) * 8.0);
  }
  return Math.max(0, Math.sin(x * 0.005) * 4.0);
}

export interface Environment3DSystem {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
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
    geo.computeVertexNormals();
  };

  applyHeightmap(terrainGeo, scenarioId);

  const terrainMat = new THREE.MeshStandardMaterial({
    map: createProceduralTerrainTexture(scenarioId === 'VAL-B9' ? 'mountain' : 'urban'),
    roughness: 0.85,
    metalness: 0.15,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Obstacle Hulls Group
  const obstacleMeshes = new THREE.Group();
  group.add(obstacleMeshes);

  // 3. Conifer Trees & Props for mountain / valley scenarios
  const propsGroup = new THREE.Group();
  group.add(propsGroup);

  function buildObstaclesAndProps(scId: string, obstacles: ObstacleObject[]) {
    // Clear old
    while (obstacleMeshes.children.length > 0) {
      obstacleMeshes.remove(obstacleMeshes.children[0]);
    }
    while (propsGroup.children.length > 0) {
      propsGroup.remove(propsGroup.children[0]);
    }

    // Material for obstacles
    const facadeTex = createBuildingFacadeTexture();
    const buildingMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      color: 0xffffff,
      metalness: 0.85,
      roughness: 0.25,
    });

    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x16202c,
      metalness: 0.7,
      roughness: 0.6,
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
      emissiveIntensity: 3.5,
      roughness: 0.1,
    });

    // Generate 3D hulls
    obstacles.forEach((obs) => {
      const groundY = getTerrainElevation(obs.position.x, obs.position.z, scId);
      const bldgGroup = new THREE.Group();
      bldgGroup.position.set(obs.position.x, groundY, obs.position.z);

      if (obs.type === 'cylinder') {
        const rad = obs.radius || 15;
        const geo = new THREE.CylinderGeometry(rad, rad, obs.size.y, 20);
        const mesh = new THREE.Mesh(geo, industrialMat);
        mesh.position.y = obs.size.y / 2;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        bldgGroup.add(mesh);

        // Top dome
        const domeGeo = new THREE.SphereGeometry(rad, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        const dome = new THREE.Mesh(domeGeo, roofMat);
        dome.position.y = obs.size.y;
        bldgGroup.add(dome);

        // Catwalk ring
        const catwalkGeo = new THREE.RingGeometry(rad * 1.02, rad * 1.15, 20);
        catwalkGeo.rotateX(-Math.PI / 2);
        const catwalk = new THREE.Mesh(catwalkGeo, industrialMat);
        catwalk.position.y = obs.size.y * 0.7;
        bldgGroup.add(catwalk);

        const edges = new THREE.EdgesGeometry(geo);
        const wireframe = new THREE.LineSegments(edges, hazardEdgeMat);
        mesh.add(wireframe);
      } else if (obs.type === 'tower') {
        const geo = new THREE.CylinderGeometry(1.5, 4.5, obs.size.y, 8);
        const mesh = new THREE.Mesh(geo, industrialMat);
        mesh.position.y = obs.size.y / 2;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        bldgGroup.add(mesh);

        // Aviation Beacon at tower peak
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
        beacon.position.y = obs.size.y + 0.5;
        bldgGroup.add(beacon);

        const edges = new THREE.EdgesGeometry(geo);
        const wireframe = new THREE.LineSegments(edges, hazardEdgeMat);
        mesh.add(wireframe);
      } else {
        // Multi-part Architectural Building
        const geo = new THREE.BoxGeometry(obs.size.x, obs.size.y, obs.size.z);
        const mesh = new THREE.Mesh(geo, scId === 'IND-TF3' ? industrialMat : buildingMat);
        mesh.position.y = obs.size.y / 2;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        bldgGroup.add(mesh);

        // Roof Utility Penthouse
        const pentW = obs.size.x * 0.45;
        const pentD = obs.size.z * 0.45;
        const pentH = Math.min(8, obs.size.y * 0.12);
        const penthouse = new THREE.Mesh(new THREE.BoxGeometry(pentW, pentH, pentD), roofMat);
        penthouse.position.set(0, obs.size.y + pentH / 2, 0);
        penthouse.castShadow = true;
        bldgGroup.add(penthouse);

        // Rooftop AC Chiller units
        const chillerGeo = new THREE.BoxGeometry(pentW * 0.35, 2.5, pentD * 0.3);
        const chiller1 = new THREE.Mesh(chillerGeo, industrialMat);
        chiller1.position.set(pentW * 0.5, obs.size.y + 1.25, -pentD * 0.3);
        bldgGroup.add(chiller1);

        // Antenna Mast with Aviation Warning Red Light
        if (obs.size.y > 45) {
          const mastH = 14;
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, mastH, 6), industrialMat);
          mast.position.set(-pentW * 0.3, obs.size.y + pentH + mastH / 2, 0);
          bldgGroup.add(mast);

          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), beaconMat);
          beacon.position.set(-pentW * 0.3, obs.size.y + pentH + mastH + 0.3, 0);
          bldgGroup.add(beacon);
        }

        // Bounding hazard edge highlights
        const edges = new THREE.EdgesGeometry(geo);
        const wireframe = new THREE.LineSegments(edges, hazardEdgeMat);
        mesh.add(wireframe);
      }

      obstacleMeshes.add(bldgGroup);
    });

    // Add Airfield Runway Edge Light fixtures along central takeoff/landing zone
    if (scId === 'GRID-07' || scId === 'IND-TF3') {
      const lightPostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
      const runwayLightMat = new THREE.MeshStandardMaterial({
        color: 0x8ad2ff,
        emissive: 0x8ad2ff,
        emissiveIntensity: 2.5,
      });
      const amberLightMat = new THREE.MeshStandardMaterial({
        color: 0xf5b84b,
        emissive: 0xf5b84b,
        emissiveIntensity: 2.2,
      });

      for (let x = -300; x <= 300; x += 40) {
        [-25, 25].forEach((z, zIdx) => {
          const post = new THREE.Group();
          const gy = getTerrainElevation(x, z, scId);
          post.position.set(x, gy, z);

          const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 6), lightPostMat);
          stalk.position.y = 0.4;
          post.add(stalk);

          const bulbMat = Math.abs(x) > 240 ? amberLightMat : runwayLightMat;
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), bulbMat);
          bulb.position.y = 0.85;
          post.add(bulb);

          propsGroup.add(post);
        });
      }
    }

    // Add Conifer Trees & Campsite if mountain scenario
    if (scId === 'VAL-B9' || scId === 'GRID-07') {
      const treeCount = scId === 'VAL-B9' ? 120 : 35;
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3d2817, roughness: 0.9 });
      const foliageMat = new THREE.MeshStandardMaterial({ color: 0x163824, roughness: 0.7 });

      for (let i = 0; i < treeCount; i++) {
        const tx = (Math.random() - 0.5) * 800;
        const tz = (Math.random() - 0.5) * 800;
        // Avoid center zone
        if (Math.abs(tx) < 60 && Math.abs(tz) < 60) continue;

        const ty = getTerrainElevation(tx, tz, scId);
        const tree = new THREE.Group();
        tree.position.set(tx, ty, tz);

        // Trunk
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, 4, 6), trunkMat);
        trunk.position.y = 2;
        tree.add(trunk);

        // 3-tiered conical canopy (Three.js multi-part composition)
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(3.5, 5, 6), foliageMat);
        c1.position.y = 5.5;
        tree.add(c1);

        const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4, 6), foliageMat);
        c2.position.y = 8.5;
        tree.add(c2);

        const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3, 6), foliageMat);
        c3.position.y = 11.0;
        tree.add(c3);

        const scale = 0.7 + Math.random() * 0.5;
        tree.scale.set(scale, scale, scale);
        propsGroup.add(tree);
      }

      // Add central rescue camp tents & antenna (matching Stitch reference image)
      const tentMat = new THREE.MeshStandardMaterial({ color: 0xe0e6ed, roughness: 0.5 });
      const orangeTentMat = new THREE.MeshStandardMaterial({ color: 0xf5b84b, roughness: 0.4 });

      const tent1 = new THREE.Mesh(new THREE.ConeGeometry(5, 4, 4), tentMat);
      tent1.position.set(15, getTerrainElevation(15, 10, scId) + 2, 10);
      tent1.rotation.y = Math.PI / 4;
      propsGroup.add(tent1);

      const tent2 = new THREE.Mesh(new THREE.ConeGeometry(4, 3.5, 4), orangeTentMat);
      tent2.position.set(28, getTerrainElevation(28, 18, scId) + 1.75, 18);
      tent2.rotation.y = Math.PI / 3;
      propsGroup.add(tent2);

      // Comms mast
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, 18, 6), industrialMat);
      mast.position.set(5, getTerrainElevation(5, -15, scId) + 9, -15);
      propsGroup.add(mast);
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

      // Update or create trail line for each drone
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

        // Fault color
        (line.material as THREE.LineBasicMaterial).color.setHex(d.isFaulted ? 0xf06b72 : 0x45b9f4);
      });
    },
    rebuildEnvironment(scId, newObstacles) {
      applyHeightmap(terrainGeo, scId);
      terrainMat.map = createProceduralTerrainTexture(scId === 'VAL-B9' ? 'mountain' : 'urban');
      terrainMat.needsUpdate = true;
      buildObstaclesAndProps(scId, newObstacles);
    }
  };
}
