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
    // Realistic Urban City Layout with Defined Street Corridors and Architecture
    // Blocks sit within street grid: Avenues at X = ±280, ±140, 0; Streets at Z = ±280, ±140, 0
    const cityBuildings: Array<{
      id: string;
      name: string;
      type: 'box' | 'cylinder';
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      radius?: number;
      style: string;
    }> = [
      // Core Inner Ring Buildings (surrounding Central Park at X: 15..125, Z: 15..125)
      { id: 'BLD-GLS-01', name: 'Apex Glass Tower', type: 'box', x: -70, z: 70, w: 54, h: 120, d: 54, style: 'glass_skyscraper' },
      { id: 'BLD-DEC-01', name: 'Metropolitan Art-Deco', type: 'box', x: 70, z: -70, w: 52, h: 96, d: 52, style: 'stepped_deco' },
      { id: 'BLD-HLP-01', name: 'Civic Center & Helipad', type: 'box', x: -70, z: -70, w: 54, h: 46, d: 54, style: 'helipad_commercial' },

      // East Corporate District
      { id: 'BLD-BEV-01', name: 'Prism Financial Tower', type: 'box', x: 210, z: 70, w: 50, h: 84, d: 50, style: 'beveled_tower' },
      { id: 'BLD-TWN-01', name: 'Solaris Skybridge North', type: 'box', x: 210, z: -92, w: 34, h: 88, d: 34, style: 'twin_tower_north' },
      { id: 'BLD-TWN-02', name: 'Solaris Skybridge South', type: 'box', x: 210, z: -48, w: 34, h: 88, d: 34, style: 'twin_tower_south' },

      // West District
      { id: 'BLD-ROT-01', name: 'Grand Horizon Rotunda', type: 'cylinder', x: -210, z: 70, w: 50, h: 78, d: 50, radius: 25, style: 'cylindrical_rotunda' },
      { id: 'BLD-DEC-02', name: 'Vanguard Headquarters', type: 'box', x: -210, z: -70, w: 52, h: 88, d: 52, style: 'stepped_deco' },

      // North Avenue Skyscraper Corridor (Z = 210)
      { id: 'BLD-GLS-02', name: 'Cyberdyne Plaza', type: 'box', x: -210, z: 210, w: 52, h: 105, d: 52, style: 'glass_skyscraper' },
      { id: 'BLD-HLP-02', name: 'St. Jude Medical Wing', type: 'box', x: -70, z: 210, w: 54, h: 52, d: 54, style: 'helipad_commercial' },
      { id: 'BLD-DEC-03', name: 'Northgate Spire', type: 'box', x: 70, z: 210, w: 48, h: 92, d: 48, style: 'stepped_deco' },
      { id: 'BLD-BEV-02', name: 'Vertex Corporate Center', type: 'box', x: 210, z: 210, w: 50, h: 76, d: 50, style: 'beveled_tower' },

      // South Avenue District (Z = -210)
      { id: 'BLD-ROT-02', name: 'Emperor Hotel Tower', type: 'cylinder', x: -210, z: -210, w: 46, h: 70, d: 46, radius: 23, style: 'cylindrical_rotunda' },
      { id: 'BLD-GLS-03', name: 'Nexus Telecom Tower', type: 'box', x: -70, z: -210, w: 50, h: 110, d: 50, style: 'glass_skyscraper' },
      { id: 'BLD-HLP-03', name: 'Federal Maritime Office', type: 'box', x: 70, z: -210, w: 56, h: 44, d: 56, style: 'helipad_commercial' },
      { id: 'BLD-DEC-04', name: 'Southgate Landmark', type: 'box', x: 210, z: -210, w: 48, h: 82, d: 48, style: 'stepped_deco' },

      // Outer Perimeter Supporting Blocks
      { id: 'BLD-MID-01', name: 'Westfield Commerce', type: 'box', x: -330, z: 70, w: 42, h: 38, d: 42, style: 'helipad_commercial' },
      { id: 'BLD-MID-02', name: 'Eastside Innovation Hub', type: 'box', x: 330, z: 70, w: 42, h: 42, d: 42, style: 'beveled_tower' },
      { id: 'BLD-MID-03', name: 'North Pier Highrise', type: 'box', x: 70, z: 330, w: 44, h: 62, d: 44, style: 'glass_skyscraper' },
      { id: 'BLD-MID-04', name: 'South Rail Logistics', type: 'box', x: -70, z: -330, w: 46, h: 36, d: 46, style: 'helipad_commercial' }
    ];

    cityBuildings.forEach((b) => {
      obstacles.push({
        id: b.id,
        name: b.name,
        type: b.type,
        position: { x: b.x, y: b.h / 2, z: b.z },
        size: { x: b.w, y: b.h, z: b.d },
        radius: b.radius,
        repulsionBuffer: 12.0,
        hazardColor: '#45b9f4',
        style: b.style
      });
    });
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
