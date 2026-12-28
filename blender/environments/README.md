# HIVE Environment & Infrastructure Source Models (`blender/environments/`)

Store hand-authored `.blend` source files for ground infrastructure and environmental props here (vertiport landing pads, RF relay towers, perimeter markers, obstacles).

## Authoring Standards

- **Blender scene units**: Metric (`Unit Scale = 1.0`, `Length = Meters`).
- **Ground contact**: Seat the lowest vertex of every ground-placed prop cleanly at `y = 0.0` in exported glTF space (`z = 0.0` in Blender Z-up) so instances sit flush on the simulation ground plane with zero floating or z-fighting.
- **Collection naming**: Match the manifest ID exactly (`hive_landing_pad`, `hive_relay_tower`).
- **Markings & beacons**: Use clean raised geometry (offset by `>= 0.004 m` above supporting slabs) for painted markings like the landing pad `H` and hazard rings to avoid z-fighting at long camera distances.
- **Budget**: Keep each exported `.glb` under `100 KB` and within its `triangleBudget` in `public/assets/models/manifest.json`:
  - `hive_landing_pad`: `8.0 m` diameter, base at `y = 0.0`, `<= 800` triangles, 8 amber (`#F5B84B`) perimeter marker lights
  - `hive_relay_tower`: `18.0 m` height, base at `y = 0.0`, `<= 1200` triangles, top aviation warning strobe (`#FF453A`)

## Exporting

```bash
blender --background blender/environments/hive_site_props.blend \
  --python blender/scripts/export_hive_assets.py -- \
  --asset hive_landing_pad --asset hive_relay_tower
```

Without Blender installed, regenerate the baseline procedural PBR `.glb` models via:

```bash
python3 blender/scripts/generate_glb_assets.py
```
