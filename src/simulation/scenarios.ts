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
    // Blocks sit strictly between street corridors:
    // Avenues (X): [-380, -200, -50, 130, 310, 470]
    // Streets (Z): [-390, -220, -60, 110, 270, 420]
    // All buildings have 25m-45m setback from all surrounding roadways and crossroads.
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
      // Core Inner Ring Blocks (surrounding Central Park at X: -25..105, Z: -35..85)
      { id: 'BLD-GLS-01', name: 'Apex Glass Tower', type: 'box', x: -125, z: 25, w: 58, h: 130, d: 70, style: 'glass_skyscraper' },
      { id: 'BLD-DEC-01', name: 'Metropolitan Art-Deco Spire', type: 'box', x: 40, z: 190, w: 56, h: 114, d: 68, style: 'stepped_deco' },
      { id: 'BLD-HLP-01', name: 'Civic Center & Helipad', type: 'box', x: -125, z: -140, w: 70, h: 48, d: 58, style: 'helipad_commercial' },
      { id: 'BLD-GLS-03', name: 'Nexus Telecom Tower', type: 'box', x: 40, z: -140, w: 52, h: 122, d: 66, style: 'glass_skyscraper' },

      // East Corporate District Blocks
      { id: 'BLD-BEV-01', name: 'Prism Financial Tower', type: 'box', x: 220, z: 190, w: 66, h: 92, d: 58, style: 'beveled_tower' },
      { id: 'BLD-TWN-01', name: 'Solaris Skybridge North', type: 'box', x: 220, z: 5, w: 38, h: 96, d: 38, style: 'twin_tower_north' },
      { id: 'BLD-TWN-02', name: 'Solaris Skybridge South', type: 'box', x: 220, z: 49, w: 38, h: 96, d: 38, style: 'twin_tower_south' },
      { id: 'BLD-DEC-02', name: 'Vanguard Headquarters', type: 'box', x: 220, z: -140, w: 68, h: 86, d: 54, style: 'stepped_deco' },

      // West District Blocks
      { id: 'BLD-ROT-01', name: 'Grand Horizon Rotunda', type: 'cylinder', x: -290, z: 25, w: 56, h: 82, d: 56, radius: 28, style: 'cylindrical_rotunda' },
      { id: 'BLD-GLS-02', name: 'Cyberdyne Tech Plaza', type: 'box', x: -290, z: 190, w: 64, h: 112, d: 54, style: 'glass_skyscraper' },
      { id: 'BLD-ROT-02', name: 'Emperor Grand Hotel', type: 'cylinder', x: -290, z: -140, w: 52, h: 74, d: 52, radius: 26, style: 'cylindrical_rotunda' },

      // North Avenue District Blocks
      { id: 'BLD-HLP-02', name: 'St. Jude Medical Wing & Trauma Center', type: 'box', x: -125, z: 190, w: 68, h: 52, d: 62, style: 'helipad_commercial' },
      { id: 'BLD-DEC-03', name: 'Northgate Spire', type: 'box', x: -125, z: 345, w: 52, h: 106, d: 60, style: 'stepped_deco' },
      { id: 'BLD-MID-03', name: 'North Pier Highrise', type: 'box', x: 40, z: 345, w: 60, h: 68, d: 56, style: 'glass_skyscraper' },

      // East Perimeter Blocks
      { id: 'BLD-MID-02', name: 'Eastside Innovation Hub', type: 'box', x: 390, z: 25, w: 62, h: 48, d: 52, style: 'beveled_tower' },
      { id: 'BLD-BEV-02', name: 'Vertex Media Tower', type: 'box', x: 390, z: 190, w: 58, h: 84, d: 62, style: 'beveled_tower' },
      { id: 'BLD-DEC-04', name: 'Southgate Landmark', type: 'box', x: 390, z: -140, w: 58, h: 88, d: 58, style: 'stepped_deco' },
      { id: 'BLD-MID-05', name: 'East Port Logistics', type: 'box', x: 390, z: -305, w: 64, h: 36, d: 50, style: 'helipad_commercial' },

      // South Rail & Perimeter Blocks
      { id: 'BLD-MID-04', name: 'South Rail Central Hub', type: 'box', x: -125, z: -305, w: 72, h: 40, d: 52, style: 'helipad_commercial' },
      { id: 'BLD-HLP-03', name: 'Federal Maritime Administration', type: 'box', x: 40, z: -305, w: 68, h: 46, d: 54, style: 'helipad_commercial' },
      { id: 'BLD-MID-01', name: 'Westfield Commerce Center', type: 'box', x: -290, z: -305, w: 62, h: 42, d: 52, style: 'helipad_commercial' }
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
    // Petrochemical Refinery & Industrial Logistics Complex
    const industrialUnits: Array<{
      id: string;
      name: string;
      type: 'box' | 'cylinder' | 'tower';
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      radius?: number;
      style: string;
      color: string;
    }> = [
      // Flare Stacks (Tall illuminated gas emission towers)
      { id: 'IND-FLARE-01', name: 'High-Pressure Flare Stack Alpha', type: 'tower', x: -240, z: 220, w: 10, h: 88, d: 10, radius: 5, style: 'flare_stack', color: '#f59e0b' },
      { id: 'IND-FLARE-02', name: 'Auxiliary Steam Flare Bravo', type: 'tower', x: 260, z: 240, w: 10, h: 76, d: 10, radius: 5, style: 'flare_stack', color: '#f59e0b' },

      // Distillation Fractionating Columns (Tall vertical refinery towers with catwalks)
      { id: 'IND-COL-01', name: 'Crude Vacuum Distillation Column', type: 'cylinder', x: -80, z: 120, w: 18, h: 82, d: 18, radius: 9, style: 'distillation_col', color: '#60a5fa' },
      { id: 'IND-COL-02', name: 'Fluid Catalytic Cracker Unit', type: 'cylinder', x: -140, z: 80, w: 22, h: 72, d: 22, radius: 11, style: 'distillation_col', color: '#60a5fa' },
      { id: 'IND-COL-03', name: 'Hydrotreater Fractionator', type: 'cylinder', x: 120, z: 110, w: 16, h: 68, d: 16, radius: 8, style: 'distillation_col', color: '#60a5fa' },

      // Hortonspheres (Spherical pressurized gas storage)
      { id: 'IND-SPH-01', name: 'Pressurized Butane Hortonsphere 1', type: 'cylinder', x: -220, z: -80, w: 32, h: 36, d: 32, radius: 16, style: 'hortonsphere', color: '#93c5fd' },
      { id: 'IND-SPH-02', name: 'Pressurized Butane Hortonsphere 2', type: 'cylinder', x: -220, z: -160, w: 32, h: 36, d: 32, radius: 16, style: 'hortonsphere', color: '#93c5fd' },
      { id: 'IND-SPH-03', name: 'Liquid Propane Storage Sphere 3', type: 'cylinder', x: -140, z: -120, w: 28, h: 32, d: 28, radius: 14, style: 'hortonsphere', color: '#93c5fd' },

      // Heavy Crude Storage Tanks with Containment Dikes
      { id: 'IND-TNK-01', name: 'Crude Oil Bulk Tank A1', type: 'cylinder', x: 60, z: -90, w: 56, h: 32, d: 56, radius: 28, style: 'storage_tank', color: '#f5b84b' },
      { id: 'IND-TNK-02', name: 'Crude Oil Bulk Tank A2', type: 'cylinder', x: 160, z: -90, w: 56, h: 32, d: 56, radius: 28, style: 'storage_tank', color: '#f5b84b' },
      { id: 'IND-TNK-03', name: 'Refined Diesel Storage B1', type: 'cylinder', x: 60, z: -190, w: 48, h: 28, d: 48, radius: 24, style: 'storage_tank', color: '#f5b84b' },
      { id: 'IND-TNK-04', name: 'Refined Kerosene Storage B2', type: 'cylinder', x: 160, z: -190, w: 48, h: 28, d: 48, radius: 24, style: 'storage_tank', color: '#f5b84b' },
      { id: 'IND-TNK-05', name: 'Jet Fuel Storage C1', type: 'cylinder', x: 260, z: -140, w: 50, h: 30, d: 50, radius: 25, style: 'storage_tank', color: '#f5b84b' },

      // Central Processing & Compressor Facility
      { id: 'IND-BLD-01', name: 'Central Compressor Station', type: 'box', x: 0, z: 20, w: 68, h: 24, d: 46, style: 'compressor_bld', color: '#38bdf8' },
      { id: 'IND-BLD-02', name: 'Substation & Electrical Switchyard', type: 'box', x: -60, z: -20, w: 42, h: 16, d: 38, style: 'substation', color: '#64748b' }
    ];

    industrialUnits.forEach((u) => {
      obstacles.push({
        id: u.id,
        name: u.name,
        type: u.type,
        position: { x: u.x, y: u.h / 2, z: u.z },
        size: { x: u.w, y: u.h, z: u.d },
        radius: u.radius,
        repulsionBuffer: 16.0,
        hazardColor: u.color,
        style: u.style
      });
    });

  } else if (scenarioId === 'MAR-16') {
    // Offshore Marine Energy & Deepwater Drilling Platform Complex
    const marineUnits: Array<{
      id: string;
      name: string;
      type: 'box' | 'cylinder' | 'tower';
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      radius?: number;
      style: string;
      color: string;
    }> = [
      // Central Semi-Submersible Oil Drilling Platform with Helipad & Flare Boom
      { id: 'OFFSHORE-RIG-ALPHA', name: 'Oceanic Horizon Production Platform', type: 'box', x: 0, z: 0, w: 74, h: 68, d: 74, style: 'oil_rig_platform', color: '#f59e0b' },

      // Support Tender & Supply Vessel
      { id: 'VESSEL-AEGIS', name: 'Platform Support Vessel "Aegis Sea"', type: 'box', x: 130, z: -60, w: 22, h: 18, d: 82, style: 'support_vessel', color: '#38bdf8' },

      // Offshore Wind Energy Array
      { id: 'TURB-01', name: 'Offshore Wind Turbine Alpha 1', type: 'tower', x: -280, z: -220, w: 14, h: 125, d: 14, radius: 14, style: 'wind_turbine', color: '#51dea3' },
      { id: 'TURB-02', name: 'Offshore Wind Turbine Alpha 2', type: 'tower', x: -280, z: 80, w: 14, h: 125, d: 14, radius: 14, style: 'wind_turbine', color: '#51dea3' },
      { id: 'TURB-03', name: 'Offshore Wind Turbine Alpha 3', type: 'tower', x: -160, z: 260, w: 14, h: 125, d: 14, radius: 14, style: 'wind_turbine', color: '#51dea3' },
      { id: 'TURB-04', name: 'Offshore Wind Turbine Bravo 1', type: 'tower', x: 260, z: 180, w: 14, h: 125, d: 14, radius: 14, style: 'wind_turbine', color: '#51dea3' },
      { id: 'TURB-05', name: 'Offshore Wind Turbine Bravo 2', type: 'tower', x: 280, z: -160, w: 14, h: 125, d: 14, radius: 14, style: 'wind_turbine', color: '#51dea3' },

      // Navigational Channel Buoys with Warning Beacons
      { id: 'BUOY-PORT-01', name: 'Navigational Channel Buoy (Port)', type: 'cylinder', x: -70, z: -180, w: 8, h: 12, d: 8, radius: 4, style: 'channel_buoy_port', color: '#ef4444' },
      { id: 'BUOY-STBD-01', name: 'Navigational Channel Buoy (Stbd)', type: 'cylinder', x: 70, z: -180, w: 8, h: 12, d: 8, radius: 4, style: 'channel_buoy_stbd', color: '#22c55e' },
      { id: 'BUOY-PORT-02', name: 'Outer Shoal Warning Beacon', type: 'cylinder', x: 210, z: 20, w: 8, h: 14, d: 8, radius: 4, style: 'channel_buoy_port', color: '#ef4444' }
    ];

    marineUnits.forEach((u) => {
      obstacles.push({
        id: u.id,
        name: u.name,
        type: u.type,
        position: { x: u.x, y: u.h / 2, z: u.z },
        size: { x: u.w, y: u.h, z: u.d },
        radius: u.radius,
        repulsionBuffer: 20.0,
        hazardColor: u.color,
        style: u.style
      });
    });

  } else if (scenarioId === 'BENCH-01') {
    // Tactical Military Airbase & Autonomous Drone Proving Ground
    const baseUnits: Array<{
      id: string;
      name: string;
      type: 'box' | 'cylinder' | 'tower';
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      radius?: number;
      style: string;
      color: string;
    }> = [
      // Air Traffic Control (ATC) Observation Tower
      { id: 'BASE-ATC', name: 'Airbase Control & Telemetry Tower', type: 'tower', x: -160, z: 40, w: 16, h: 54, d: 16, radius: 8, style: 'atc_tower', color: '#38bdf8' },

      // Hardened Aircraft Shelter Hangars
      { id: 'HANGAR-01', name: 'Hardened Drone Hangar Alpha', type: 'box', x: -160, z: -80, w: 48, h: 20, d: 66, style: 'hardened_hangar', color: '#64748b' },
      { id: 'HANGAR-02', name: 'Hardened Drone Hangar Bravo', type: 'box', x: -160, z: -180, w: 48, h: 20, d: 66, style: 'hardened_hangar', color: '#64748b' },

      // Satellite Communications & Radar Radome Station
      { id: 'RADOME-01', name: 'Tactical SATCOM Radar Radome', type: 'cylinder', x: 150, z: 110, w: 26, h: 28, d: 26, radius: 13, style: 'radar_radome', color: '#51dea3' },

      // Drone Swarm Launch & Maintenance Bay
      { id: 'MAINT-BAY', name: 'Avionics Calibration Complex', type: 'box', x: 150, z: -80, w: 52, h: 18, d: 42, style: 'compressor_bld', color: '#38bdf8' }
    ];

    baseUnits.forEach((u) => {
      obstacles.push({
        id: u.id,
        name: u.name,
        type: u.type,
        position: { x: u.x, y: u.h / 2, z: u.z },
        size: { x: u.w, y: u.h, z: u.d },
        radius: u.radius,
        repulsionBuffer: 16.0,
        hazardColor: u.color,
        style: u.style
      });
    });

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
