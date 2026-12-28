# HIVE Drone & Hero Prop Source Models (`blender/models/`)

Store hand-authored `.blend` source files for HIVE vehicles and close-range props here. Runtime `.glb` binaries are generated or exported into `public/assets/models/` — never load `.blend` files directly from the web app.

## Authoring Standards

- **Blender scene units**: Metric (`Unit Scale = 1.0`, `Length = Meters`).
- **Blender orientation**: **Z-up**, forward along **-Y** (Blender's glTF exporter maps this to Three.js **Y-up**, **+Z forward** when `export_yup=True`).
- **Origin**: Center each aircraft at `(0, 0, 0)` around its flight hub / center of mass so pitch, roll, and yaw rotations feel physically balanced.
- **Collection naming**: Match the manifest ID exactly (e.g., `hive_drone_leader`, `hive_drone_scout`, `hive_drone_heavy`).
- **Animatable rotor nodes**: Keep each rotor assembly as its own child object/node named `Rotor_*` (e.g. `Rotor_FL`, `Rotor_FR`, `Rotor_RL`, `Rotor_RR`, or `Rotor_0`..`Rotor_5`) with its local origin centered on the motor shaft axis.
- **Materials**: Use Principled BSDF (`Base Color`, `Metallic`, `Roughness`, `Emission`). Avoid procedural shader nodes that cannot be exported to glTF 2.0 unless baked into textures.
- **Budget**: Keep each exported `.glb` under `100 KB` and within its `triangleBudget` in `public/assets/models/manifest.json`:
  - `hive_drone_leader`: `1.6 m` wingspan, `<= 1500` triangles, cyan (`#45B9F4`) accents
  - `hive_drone_scout`: `1.1 m` wingspan, `<= 1000` triangles, emerald (`#51DEA3`) accents
  - `hive_drone_heavy`: `2.2 m` wingspan, `<= 1800` triangles, amber (`#F5B84B`) accents

## Exporting

```bash
blender --background blender/models/hive_drone_leader.blend \
  --python blender/scripts/export_hive_assets.py -- \
  --asset hive_drone_leader
```

Without Blender installed, regenerate the baseline procedural PBR `.glb` models via:

```bash
python3 blender/scripts/generate_glb_assets.py
```
