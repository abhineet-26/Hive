import { ScenarioConfig, ObstacleObject } from '../types/simulation';

export const SCENARIO_CATALOG: Record<string, ScenarioConfig> = {
  'GRID-07': {
    id: 'GRID-07',
    name: 'Urban Search & Rescue (Grid-07)',
    code: 'GRID-07',
    description: 'Dense concrete canyon, 48 vertical obstacle hulls, high GPS multipath risk, localized thermal updrafts.',
    bounds: { x: 1000, y: 250, z: 1000 },
    obstaclesCount: 48,
    difficulty: 'LVL 4/5',
    rfQuality: '-14 dBm',
    terrainType: 'urban',
    windSpeed: 8.4,
    windBearing: 45,
    fogDensity: 0.003,
    precipitation: 'DRY',
    ambientLux: 82400
  },
  'IND-TF3': {
    id: 'IND-TF3',
    name: 'Industrial Complex & Tank Farm',
    code: 'IND-TF3',
    description: 'Cylindrical chemical tanks, metallic radar bounce, active crane clearance hazards, and pipeline corridors.',
    bounds: { x: 1000, y: 220, z: 1000 },
    obstaclesCount: 32,
    difficulty: 'LVL 3/5',
    rfQuality: '-8.5 dBm',
    terrainType: 'industrial',
    windSpeed: 6.2,
    windBearing: 110,
    fogDensity: 0.004,
    precipitation: 'LIGHT',
    ambientLux: 75000
  },
  'VAL-B9': {
    id: 'VAL-B9',
    name: 'Mountain Disaster & Valley',
    code: 'VAL-B9',
    description: 'Irregular terrain heightmap (0–180m peak), turbulent downdrafts, acute RF occlusion in gorge, dense pine slopes.',
    bounds: { x: 1200, y: 350, z: 1200 },
    obstaclesCount: 24,
    difficulty: 'LVL 5/5',
    rfQuality: '-22 dBm',
    terrainType: 'mountain',
    windSpeed: 14.2,
    windBearing: 270,
    fogDensity: 0.008,
    precipitation: 'LIGHT',
    ambientLux: 68000
  },
  'MAR-16': {
    id: 'MAR-16',
    name: 'Offshore Wind Farm & Marine',
    code: 'MAR-16',
    description: 'Low-friction open sea surface, 16 rotating kinetic turbines, strong continuous shear wind, maritime beacon relay.',
    bounds: { x: 1400, y: 280, z: 1400 },
    obstaclesCount: 16,
    difficulty: 'LVL 4/5',
    rfQuality: '0.0 dBm',
    terrainType: 'marine',
    windSpeed: 18.5,
    windBearing: 315,
    fogDensity: 0.005,
    precipitation: 'DRY',
    ambientLux: 92000
  },
  'BENCH-01': {
    id: 'BENCH-01',
    name: 'Open Tactical Benchmark',
    code: 'BENCH-01',
    description: 'Flat unimpeded 1000m × 1000m planar proving ground, zero collision occlusions, optimal 2.4/5.8GHz line-of-sight propagation.',
    bounds: { x: 1000, y: 200, z: 1000 },
    obstaclesCount: 0,
    difficulty: 'LVL 1/5',
    rfQuality: '+2.4 dBm',
    terrainType: 'tactical',
    windSpeed: 1.5,
    windBearing: 90,
    fogDensity: 0.001,
    precipitation: 'DRY',
    ambientLux: 100000
  }
};

export function generateScenarioObstacles(scenarioId: string): ObstacleObject[] {
  const obstacles: ObstacleObject[] = [];

  if (scenarioId === 'GRID-07') {
    // Urban buildings grid
    const cols = [-260, -130, 0, 130, 260];
    const rows = [-260, -130, 0, 130, 260];
    let idx = 1;
    for (const cx of cols) {
      for (const cz of rows) {
        // Skip central plaza
        if (Math.abs(cx) < 80 && Math.abs(cz) < 80) continue;
        const h = 40 + Math.abs((cx * 13 + cz * 7) % 70);
        const w = 45 + Math.abs((cx * 3) % 25);
        const d = 45 + Math.abs((cz * 5) % 25);
        obstacles.push({
          id: `BLD-CAN-${String(idx).padStart(2, '0')}`,
          name: `Urban Tower #${idx}`,
          type: 'box',
          position: { x: cx, y: h / 2, z: cz },
          size: { x: w, y: h, z: d },
          repulsionBuffer: 12.0,
          hazardColor: '#45b9f4'
        });
        idx++;
        if (obstacles.length >= 48) break;
      }
      if (obstacles.length >= 48) break;
    }
  } else if (scenarioId === 'IND-TF3') {
    // Industrial storage tanks and towers
    let idx = 1;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const cx = (c - 2.5) * 90;
        const cz = (r - 2) * 110;
        const radius = 22 + (idx % 8);
        const height = 35 + (idx % 25);
        obstacles.push({
          id: `TNK-IND-${String(idx).padStart(2, '0')}`,
          name: `Chemical Tank #${idx}`,
          type: 'cylinder',
          position: { x: cx, y: height / 2, z: cz },
          size: { x: radius * 2, y: height, z: radius * 2 },
          radius,
          repulsionBuffer: 15.0,
          hazardColor: '#f5b84b'
        });
        idx++;
      }
    }
  } else if (scenarioId === 'MAR-16') {
    // 16 wind turbines
    let idx = 1;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = (c - 1.5) * 220;
        const cz = (r - 1.5) * 220;
        obstacles.push({
          id: `TRB-MAR-${String(idx).padStart(2, '0')}`,
          name: `Wind Turbine #${idx}`,
          type: 'tower',
          position: { x: cx, y: 65, z: cz },
          size: { x: 12, y: 130, z: 12 },
          radius: 12,
          repulsionBuffer: 25.0,
          hazardColor: '#51dea3'
        });
        idx++;
      }
    }
  } else if (scenarioId === 'VAL-B9') {
    // Mountain ridges and rocky towers
    const peaks = [
      { x: -300, z: -250, h: 140, r: 90 },
      { x: 280, z: -300, h: 170, r: 110 },
      { x: -250, z: 280, h: 130, r: 85 },
      { x: 320, z: 240, h: 180, r: 120 },
      { x: 0, z: -350, h: 150, r: 95 },
      { x: -400, z: 0, h: 160, r: 100 },
      { x: 420, z: 0, h: 155, r: 105 },
      { x: 0, z: 380, h: 145, r: 90 }
    ];
    peaks.forEach((p, i) => {
      obstacles.push({
        id: `MNT-PEAK-${i + 1}`,
        name: `Granite Peak #${i + 1}`,
        type: 'cylinder',
        position: { x: p.x, y: p.h / 2, z: p.z },
        size: { x: p.r * 2, y: p.h, z: p.r * 2 },
        radius: p.r,
        repulsionBuffer: 20.0,
        hazardColor: '#9baabd'
      });
    });
  }

  return obstacles;
}
