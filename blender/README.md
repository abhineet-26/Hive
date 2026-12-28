# HIVE 3D Asset Pipeline (`blender/`)

This directory holds HIVE's 3D asset authoring conventions, Blender export tooling, and a zero-dependency pure-Python glTF 2.0 (`.glb`) PBR generator used to produce all **40** production runtime assets in `public/assets/models/` — covering all 3 drone classes, all 5 scenes (`GRID-07`, `VAL-B9`, `IND-TF3`, `MAR-16`, `BENCH-01`), and all 3 weather conditions (`clear`, `rainy`, `foggy`).

## Directory Layout

```text
blender/
├── README.md                     # Pipeline overview, 40-asset inventory & artist swap guide
├── ASSET_LICENSES.md             # Provenance and license registry for all 40 shipped assets
├── models/
│   └── README.md                 # Authoring standards for drone & prop .blend files
├── environments/
│   └── README.md                 # Authoring standards for ground props & environment .blend files
└── scripts/
    ├── generate_glb_assets.py    # Pure Python 3 stdlib .glb generator + disk verifier (no Blender needed)
    └── export_hive_assets.py     # Blender 3.6+ / 4.x bpy collection exporter & budget checker
```

## Runtime Convention (glTF 2.0 / Three.js)

All exported `.glb` files conform to:

- **Coordinate system**: Right-handed, **Y-up**, **+Z forward**
- **Units**: Real-world SI **meters** (`1 unit = 1 m`)
- **Grounding**: All `environment` assets sit cleanly at `y = 0.0` (drones are centered vertically at the airframe origin)
- **Format**: Binary glTF 2.0 (`.glb`) with 4-byte aligned `JSON` and `BIN` chunks
- **Materials**: PBR `pbrMetallicRoughness` (linear `baseColorFactor`, `metallicFactor`, `roughnessFactor`, optional `emissiveFactor`)
- **Bounds**: Exact finite `POSITION` accessor `min`/`max` and outward unit-length normals
- **Z-fighting prevention**: Stacked horizontal surfaces separated vertically (`>= 0.04 m` on pads, `>= 0.08 m` on rooftop helipads, `>= 0.12 m` on water basins)
- **Performance target**: `< 100 KB` per `.glb`, strictly within `triangleBudget` declared in `public/assets/models/manifest.json`

## Quickstart — Pure Python Generator (Recommended in CI / Headless)

Regenerate and strictly verify all **40** `.glb` assets with zero external dependencies:

```bash
python3 -B blender/scripts/generate_glb_assets.py --verify
```

Useful flags:

```bash
python3 -B blender/scripts/generate_glb_assets.py --verify --json
python3 -B blender/scripts/generate_glb_assets.py --dry-run
python3 -B blender/scripts/generate_glb_assets.py --asset hive_drone_leader --json
python3 -B blender/scripts/generate_glb_assets.py --output-dir /tmp/hive-models
```

## Artist Drop-In Swap Guide (Blender `bpy` or Any DCC Tool)

Every visual element in the simulator is loaded by ID from `public/assets/models/manifest.json` (`src/scene/AssetPipeline.ts`). To replace any asset with a custom artist-designed model:

1. **Match the exact filename & ID**: Export your replacement as `public/assets/models/<id>.glb` (no code changes required).
2. **Match coordinate conventions**: **Y-up**, **+Z forward**, **1 unit = 1 meter**, applied scale/rotation, grounded at `y = 0` for `environment` assets. (In Blender, work Z-up and let `export_yup=True` convert automatically.)
3. **Preserve named rotor nodes on drones** (optional animation hook): keep separate child nodes named `Rotor_FL`, `Rotor_FR`, `Rotor_RL`, `Rotor_RR` (or `Rotor_0`..`Rotor_5` on the hexacopter) pivoted at each motor shaft.
4. **Stay within budgets**: keep each file `< 100 KB` and within its `triangleBudget` in `manifest.json`.
5. **Run validation**:
   ```bash
   blender --background your_scene.blend \
     --python blender/scripts/export_hive_assets.py -- \
     --all --output-dir public/assets/models --apply-transforms
   npm test
   ```
6. **Update provenance**: record author, SPDX license, and any external attribution in `blender/ASSET_LICENSES.md`.

> If a `.glb` is missing or fails to load at runtime, `AssetPipeline.ts` gracefully falls back to the built-in procedural mesh tagged in `manifest.json`.

## Complete 40-Asset Inventory (`1057.7 KB` total, `20,042` triangles)

| # | ID | Category | Target Size | Tris / Budget | File Size | Output Path |
|---|----|----------|-------------|---------------|-----------|-------------|
| 1 | `hive_drone_leader` | `drone` | `1.6 m` wingspan | `1292 / 1500` | `70.5 KB` | `public/assets/models/hive_drone_leader.glb` |
| 2 | `hive_drone_scout` | `drone` | `1.1 m` wingspan | `968 / 1000` | `53.1 KB` | `public/assets/models/hive_drone_scout.glb` |
| 3 | `hive_drone_heavy` | `drone` | `2.2 m` wingspan | `1368 / 1800` | `74.6 KB` | `public/assets/models/hive_drone_heavy.glb` |
| 4 | `hive_landing_pad` | `environment` | `8.0 m` wingspan | `624 / 800` | `30.5 KB` | `public/assets/models/hive_landing_pad.glb` |
| 5 | `hive_relay_tower` | `environment` | `18.0 m` height | `852 / 1200` | `48.6 KB` | `public/assets/models/hive_relay_tower.glb` |
| 6 | `hive_building_skyscraper` | `environment` | `80.0 m` height | `356 / 1000` | `22.6 KB` | `public/assets/models/hive_building_skyscraper.glb` |
| 7 | `hive_building_deco` | `environment` | `65.0 m` height | `524 / 1000` | `31.1 KB` | `public/assets/models/hive_building_deco.glb` |
| 8 | `hive_building_helipad` | `environment` | `40.0 m` height | `792 / 1000` | `40.1 KB` | `public/assets/models/hive_building_helipad.glb` |
| 9 | `hive_building_rotunda` | `environment` | `55.0 m` height | `1052 / 1200` | `44.1 KB` | `public/assets/models/hive_building_rotunda.glb` |
| 10 | `hive_tree_deciduous` | `environment` | `7.5 m` height | `280 / 600` | `18.7 KB` | `public/assets/models/hive_tree_deciduous.glb` |
| 11 | `hive_tree_conifer` | `environment` | `12.0 m` height | `128 / 500` | `8.6 KB` | `public/assets/models/hive_tree_conifer.glb` |
| 12 | `hive_grass_tuft` | `environment` | `0.7 m` height | `120 / 200` | `8.7 KB` | `public/assets/models/hive_grass_tuft.glb` |
| 13 | `hive_street_lamp` | `environment` | `5.5 m` height | `252 / 400` | `12.2 KB` | `public/assets/models/hive_street_lamp.glb` |
| 14 | `hive_park_fountain` | `environment` | `18.0 m` wingspan | `656 / 900` | `29.7 KB` | `public/assets/models/hive_park_fountain.glb` |
| 15 | `hive_rock_boulder` | `environment` | `4.0 m` wingspan | `224 / 400` | `14.3 KB` | `public/assets/models/hive_rock_boulder.glb` |
| 16 | `hive_mountain_peak` | `environment` | `60.0 m` height | `138 / 900` | `9.4 KB` | `public/assets/models/hive_mountain_peak.glb` |
| 17 | `hive_industrial_tank` | `environment` | `20.0 m` height | `632 / 800` | `30.4 KB` | `public/assets/models/hive_industrial_tank.glb` |
| 18 | `hive_wind_turbine` | `environment` | `125.0 m` height | `336 / 1000` | `17.3 KB` | `public/assets/models/hive_wind_turbine.glb` |
| 19 | `hive_radar_radome` | `environment` | `26.0 m` height | `552 / 900` | `32.2 KB` | `public/assets/models/hive_radar_radome.glb` |
| 20 | `hive_rescue_tent` | `environment` | `4.0 m` height | `276 / 300` | `19.5 KB` | `public/assets/models/hive_rescue_tent.glb` |
| 21 | `hive_flare_stack` | `environment` | `88.0 m` height | `612 / 900` | `34.6 KB` | `public/assets/models/hive_flare_stack.glb` |
| 22 | `hive_distillation_col` | `environment` | `80.0 m` height | `804 / 1000` | `40.8 KB` | `public/assets/models/hive_distillation_col.glb` |
| 23 | `hive_hortonsphere` | `environment` | `34.0 m` height | `700 / 900` | `31.1 KB` | `public/assets/models/hive_hortonsphere.glb` |
| 24 | `hive_compressor_hall` | `environment` | `24.0 m` height | `420 / 800` | `22.8 KB` | `public/assets/models/hive_compressor_hall.glb` |
| 25 | `hive_substation` | `environment` | `16.0 m` height | `704 / 800` | `33.1 KB` | `public/assets/models/hive_substation.glb` |
| 26 | `hive_pipe_rack` | `environment` | `12.0 m` height | `540 / 600` | `28.5 KB` | `public/assets/models/hive_pipe_rack.glb` |
| 27 | `hive_oil_rig` | `environment` | `72.0 m` height | `1052 / 1600` | `53.0 KB` | `public/assets/models/hive_oil_rig.glb` |
| 28 | `hive_support_vessel` | `environment` | `28.0 m` height | `448 / 1200` | `28.6 KB` | `public/assets/models/hive_support_vessel.glb` |
| 29 | `hive_channel_buoy_port` | `environment` | `12.5 m` height | `226 / 400` | `11.9 KB` | `public/assets/models/hive_channel_buoy_port.glb` |
| 30 | `hive_channel_buoy_stbd` | `environment` | `12.5 m` height | `210 / 400` | `11.5 KB` | `public/assets/models/hive_channel_buoy_stbd.glb` |
| 31 | `hive_subsea_wellhead` | `environment` | `4.0 m` height | `264 / 400` | `14.3 KB` | `public/assets/models/hive_subsea_wellhead.glb` |
| 32 | `hive_atc_tower` | `environment` | `58.0 m` height | `740 / 1100` | `38.8 KB` | `public/assets/models/hive_atc_tower.glb` |
| 33 | `hive_hardened_hangar` | `environment` | `16.0 m` height | `580 / 900` | `33.8 KB` | `public/assets/models/hive_hardened_hangar.glb` |
| 34 | `hive_avionics_complex` | `environment` | `18.0 m` height | `292 / 800` | `20.8 KB` | `public/assets/models/hive_avionics_complex.glb` |
| 35 | `hive_runway_light` | `environment` | `0.8 m` height | `90 / 200` | `6.0 KB` | `public/assets/models/hive_runway_light.glb` |
| 36 | `hive_weather_cloud_fair` | `environment` | `55.0 m` wingspan | `270 / 400` | `8.7 KB` | `public/assets/models/hive_weather_cloud_fair.glb` |
| 37 | `hive_weather_cloud_storm` | `environment` | `75.0 m` wingspan | `324 / 450` | `10.8 KB` | `public/assets/models/hive_weather_cloud_storm.glb` |
| 38 | `hive_weather_fog_bank` | `environment` | `60.0 m` wingspan | `184 / 300` | `5.5 KB` | `public/assets/models/hive_weather_fog_bank.glb` |
| 39 | `hive_weather_rain_drop` | `environment` | `3.2 m` height | `30 / 120` | `2.0 KB` | `public/assets/models/hive_weather_rain_drop.glb` |
| 40 | `hive_weather_lightning_bolt` | `environment` | `110.0 m` height | `130 / 250` | `5.0 KB` | `public/assets/models/hive_weather_lightning_bolt.glb` |

See `blender/ASSET_LICENSES.md` for licensing and provenance.
