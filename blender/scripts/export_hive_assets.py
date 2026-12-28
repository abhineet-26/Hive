#!/usr/bin/env python3
"""Blender authoring & export pipeline for HIVE full-world glTF 2.0 (.glb) assets.

Use this script inside Blender (3.6 LTS or 4.x) to validate collections, apply
transforms, enforce triangle budgets from public/assets/models/manifest.json
across all 40 modular scene & weather assets, and export Y-up, +Z-forward, real-world SI
meter binary glTF (.glb) assets.

Usage (inside Blender headless):
    blender --background blender/models/hive_drone_leader.blend \\
        --python blender/scripts/export_hive_assets.py -- \\
        --asset hive_drone_leader

    blender --background blender/models/hive_fleet.blend \\
        --python blender/scripts/export_hive_assets.py -- \\
        --all --output-dir public/assets/models --apply-transforms

    blender --background --python blender/scripts/export_hive_assets.py -- \\
        --help

Note: When Blender is not installed, generate valid PBR .glb assets directly
with pure Python 3 stdlib:
    python3 blender/scripts/generate_glb_assets.py
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Dict, List, Optional, Sequence

try:
    import bpy  # type: ignore
    from mathutils import Vector  # type: ignore
    IN_BLENDER = True
except ImportError:
    bpy = None
    Vector = None
    IN_BLENDER = False


REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MANIFEST = REPO_ROOT / "public" / "assets" / "models" / "manifest.json"
DEFAULT_OUTPUT_DIR = REPO_ROOT / "public" / "assets" / "models"
MAX_FILE_BYTES = 100 * 1024

# Canonical 40-asset specification shared with generate_glb_assets.py and manifest.json.
# Artists replacing any GLB must name the Blender Collection after its `id`.
ASSET_SPECS: List[Dict] = [
    {"id": "hive_drone_leader", "category": "drone", "targetWingspanMeters": 1.6, "triangleBudget": 1500},
    {"id": "hive_drone_scout", "category": "drone", "targetWingspanMeters": 1.1, "triangleBudget": 1000},
    {"id": "hive_drone_heavy", "category": "drone", "targetWingspanMeters": 2.2, "triangleBudget": 1800},
    {"id": "hive_landing_pad", "category": "environment", "targetWingspanMeters": 8.0, "triangleBudget": 800},
    {"id": "hive_relay_tower", "category": "environment", "targetHeightMeters": 18.0, "triangleBudget": 1200},
    {"id": "hive_building_skyscraper", "category": "environment", "targetHeightMeters": 80.0, "triangleBudget": 1000},
    {"id": "hive_building_deco", "category": "environment", "targetHeightMeters": 65.0, "triangleBudget": 1000},
    {"id": "hive_building_helipad", "category": "environment", "targetHeightMeters": 40.0, "triangleBudget": 1000},
    {"id": "hive_building_rotunda", "category": "environment", "targetHeightMeters": 55.0, "triangleBudget": 1200},
    {"id": "hive_tree_deciduous", "category": "environment", "targetHeightMeters": 7.5, "triangleBudget": 600},
    {"id": "hive_tree_conifer", "category": "environment", "targetHeightMeters": 12.0, "triangleBudget": 500},
    {"id": "hive_grass_tuft", "category": "environment", "targetHeightMeters": 0.7, "triangleBudget": 200},
    {"id": "hive_street_lamp", "category": "environment", "targetHeightMeters": 5.5, "triangleBudget": 400},
    {"id": "hive_park_fountain", "category": "environment", "targetWingspanMeters": 18.0, "triangleBudget": 900},
    {"id": "hive_rock_boulder", "category": "environment", "targetWingspanMeters": 4.0, "triangleBudget": 400},
    {"id": "hive_mountain_peak", "category": "environment", "targetHeightMeters": 60.0, "triangleBudget": 900},
    {"id": "hive_industrial_tank", "category": "environment", "targetHeightMeters": 20.0, "triangleBudget": 800},
    {"id": "hive_wind_turbine", "category": "environment", "targetHeightMeters": 125.0, "triangleBudget": 1000},
    {"id": "hive_radar_radome", "category": "environment", "targetHeightMeters": 26.0, "triangleBudget": 900},
    {"id": "hive_rescue_tent", "category": "environment", "targetHeightMeters": 4.0, "triangleBudget": 300},
    {"id": "hive_flare_stack", "category": "environment", "targetHeightMeters": 88.0, "triangleBudget": 900},
    {"id": "hive_distillation_col", "category": "environment", "targetHeightMeters": 80.0, "triangleBudget": 1000},
    {"id": "hive_hortonsphere", "category": "environment", "targetHeightMeters": 34.0, "triangleBudget": 900},
    {"id": "hive_compressor_hall", "category": "environment", "targetHeightMeters": 24.0, "triangleBudget": 800},
    {"id": "hive_substation", "category": "environment", "targetHeightMeters": 16.0, "triangleBudget": 800},
    {"id": "hive_pipe_rack", "category": "environment", "targetHeightMeters": 12.0, "triangleBudget": 600},
    {"id": "hive_oil_rig", "category": "environment", "targetHeightMeters": 72.0, "triangleBudget": 1600},
    {"id": "hive_support_vessel", "category": "environment", "targetHeightMeters": 28.0, "triangleBudget": 1200},
    {"id": "hive_channel_buoy_port", "category": "environment", "targetHeightMeters": 12.5, "triangleBudget": 400},
    {"id": "hive_channel_buoy_stbd", "category": "environment", "targetHeightMeters": 12.5, "triangleBudget": 400},
    {"id": "hive_subsea_wellhead", "category": "environment", "targetHeightMeters": 4.0, "triangleBudget": 400},
    {"id": "hive_atc_tower", "category": "environment", "targetHeightMeters": 58.0, "triangleBudget": 1100},
    {"id": "hive_hardened_hangar", "category": "environment", "targetHeightMeters": 16.0, "triangleBudget": 900},
    {"id": "hive_avionics_complex", "category": "environment", "targetHeightMeters": 18.0, "triangleBudget": 800},
    {"id": "hive_runway_light", "category": "environment", "targetHeightMeters": 0.8, "triangleBudget": 200},
    {"id": "hive_weather_cloud_fair", "category": "environment", "targetWingspanMeters": 55.0, "triangleBudget": 400},
    {"id": "hive_weather_cloud_storm", "category": "environment", "targetWingspanMeters": 75.0, "triangleBudget": 450},
    {"id": "hive_weather_fog_bank", "category": "environment", "targetWingspanMeters": 60.0, "triangleBudget": 300},
    {"id": "hive_weather_rain_drop", "category": "environment", "targetHeightMeters": 3.2, "triangleBudget": 120},
    {"id": "hive_weather_lightning_bolt", "category": "environment", "targetHeightMeters": 110.0, "triangleBudget": 250},
]


def extract_blender_args(argv: Sequence[str]) -> List[str]:
    """Return script arguments after Blender's '--' separator if present."""
    if "--" in argv:
        return list(argv[argv.index("--") + 1:])
    return list(argv[1:])


def parse_args(argv: Sequence[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="export_hive_assets.py",
        description="Validate and export HIVE Blender collections to binary glTF 2.0 (.glb).",
        epilog=(
            "Examples:\n"
            "  blender --background scene.blend --python blender/scripts/export_hive_assets.py -- --asset hive_drone_leader\n"
            "  blender --background scene.blend --python blender/scripts/export_hive_assets.py -- --all --dry-run"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--manifest",
        type=Path,
        default=DEFAULT_MANIFEST,
        help="Path to HIVE asset manifest JSON (default: %(default)s)",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Directory for exported .glb files (default: %(default)s)",
    )
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument(
        "--asset",
        action="append",
        dest="assets",
        help="Asset ID (matching a Blender Collection name and manifest entry). Repeatable.",
    )
    target.add_argument(
        "--all",
        action="store_true",
        help="Export every manifest asset whose matching Collection exists in the open .blend file.",
    )
    parser.add_argument(
        "--apply-transforms",
        action="store_true",
        default=True,
        help="Apply object scale and rotation before export (default: enabled).",
    )
    parser.add_argument(
        "--no-apply-transforms",
        action="store_false",
        dest="apply_transforms",
        help="Keep unapplied object transforms as-is.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate collections, bounds, and triangle budgets without writing .glb files.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit machine-readable JSON summary to stdout.",
    )
    return parser.parse_args(argv)


def load_manifest(path: Path) -> Dict[str, Dict]:
    if not path.is_file():
        raise FileNotFoundError(
            f"Manifest not found at '{path}'.\n"
            "Fix: run from the HIVE repository root or pass --manifest <path>."
        )
    data = json.loads(path.read_text(encoding="utf-8"))
    entries: Dict[str, Dict] = {}
    for item in data.get("assets", []):
        entries[item["id"]] = item
    return entries


def collect_mesh_objects(collection) -> List:
    objs = []
    seen = set()
    for obj in collection.all_objects:
        if obj.type == "MESH" and obj.name not in seen:
            seen.add(obj.name)
            objs.append(obj)
    return objs


def evaluated_triangle_count(mesh_objs: Sequence) -> int:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in mesh_objs:
        eval_obj = obj.evaluated_get(depsgraph)
        temp_mesh = eval_obj.to_mesh()
        try:
            temp_mesh.calc_loop_triangles()
            total += len(temp_mesh.loop_triangles)
        finally:
            eval_obj.to_mesh_clear()
    return total


def world_bbox_span(mesh_objs: Sequence) -> Dict[str, List[float]]:
    xs, ys, zs = [], [], []
    for obj in mesh_objs:
        mat = obj.matrix_world
        for corner in obj.bound_box:
            wc = mat @ Vector(corner)
            xs.append(float(wc.x))
            ys.append(float(wc.y))
            zs.append(float(wc.z))
    if not xs:
        return {"min": [0.0, 0.0, 0.0], "max": [0.0, 0.0, 0.0], "span": [0.0, 0.0, 0.0]}
    bmin = [min(xs), min(ys), min(zs)]
    bmax = [max(xs), max(ys), max(zs)]
    # In Blender Z-up, horizontal span is (X, Y) and vertical height is Z.
    return {
        "min": [round(v, 4) for v in bmin],
        "max": [round(v, 4) for v in bmax],
        "spanBlenderZUp": [round(bmax[i] - bmin[i], 4) for i in range(3)],
    }


def export_collection_glb(mesh_objs: Sequence, out_path: Path, apply_transforms: bool) -> int:
    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]

    if apply_transforms:
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Support Blender 3.6 LTS and 4.x glTF exporter kwargs cleanly.
    export_kwargs = {
        "filepath": str(out_path),
        "export_format": "GLB",
        "use_selection": True,
        "export_yup": True,
        "export_apply": apply_transforms,
        "export_materials": "EXPORT",
        "export_normals": True,
        "export_tangents": False,
        "export_texcoords": True,
        "export_cameras": False,
        "export_lights": False,
    }
    # Blender 4.x removed/renamed some legacy flags; pass only supported properties.
    supported = {
        prop.identifier
        for prop in bpy.ops.export_scene.gltf.get_rna_type().properties
    }
    filtered_kwargs = {k: v for k, v in export_kwargs.items() if k in supported}
    bpy.ops.export_scene.gltf(**filtered_kwargs)
    return out_path.stat().st_size


def main(argv: Optional[Sequence[str]] = None) -> int:
    raw_argv = list(sys.argv if argv is None else argv)
    args = parse_args(extract_blender_args(raw_argv))

    if not IN_BLENDER:
        print(
            "Error: 'bpy' is not available because this script was launched outside Blender.\n"
            "Fix (Blender artists): run via:\n"
            "  blender --background <file.blend> --python blender/scripts/export_hive_assets.py -- --all\n"
            "Fix (headless / no Blender): generate valid .glb assets directly with:\n"
            "  python3 blender/scripts/generate_glb_assets.py",
            file=sys.stderr,
        )
        return 1

    try:
        manifest = load_manifest(args.manifest)
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    if args.all:
        asset_ids = [aid for aid in manifest if aid in bpy.data.collections]
        if not asset_ids:
            print(
                "Error: no manifest collections found in the open .blend file.\n"
                f"Expected collection names from {list(manifest.keys())}.\n"
                "Fix: name each asset collection to match its manifest ID and re-run.",
                file=sys.stderr,
            )
            return 1
    else:
        asset_ids = list(args.assets)

    if not args.dry_run:
        args.output_dir.mkdir(parents=True, exist_ok=True)

    results: List[Dict] = []
    for aid in asset_ids:
        if aid not in manifest:
            print(
                f"Error: asset ID '{aid}' is not declared in {args.manifest}.\n"
                f"Fix: choose one of {sorted(manifest.keys())} or update manifest.json.",
                file=sys.stderr,
            )
            return 1
        coll = bpy.data.collections.get(aid)
        if coll is None:
            print(
                f"Error: Blender collection '{aid}' not found in '{bpy.data.filepath}'.\n"
                f"Fix: place all meshes for '{aid}' inside a collection named '{aid}'.",
                file=sys.stderr,
            )
            return 1
        mesh_objs = collect_mesh_objects(coll)
        if not mesh_objs:
            print(
                f"Error: Blender collection '{aid}' contains no mesh objects.\n"
                "Fix: add mesh geometry to the collection or remove it from --asset.",
                file=sys.stderr,
            )
            return 1

        tris = evaluated_triangle_count(mesh_objs)
        budget = int(manifest[aid]["triangleBudget"])
        if tris > budget:
            print(
                f"Error: '{aid}' has {tris} triangles, exceeding budget {budget}.\n"
                "Fix: add a Decimate modifier or simplify geometry before exporting.",
                file=sys.stderr,
            )
            return 1

        bbox = world_bbox_span(mesh_objs)
        out_path = args.output_dir / f"{aid}.glb"
        size_bytes = 0
        if not args.dry_run:
            size_bytes = export_collection_glb(mesh_objs, out_path, args.apply_transforms)
            if size_bytes > MAX_FILE_BYTES:
                print(
                    f"Warning: '{out_path}' is {size_bytes / 1024:.1f} KB "
                    f"(recommended limit < {MAX_FILE_BYTES / 1024:.0f} KB).",
                    file=sys.stderr,
                )

        results.append({
            "id": aid,
            "path": str(out_path),
            "written": not args.dry_run,
            "bytes": size_bytes,
            "triangles": tris,
            "triangleBudget": budget,
            **bbox,
        })

    if args.json:
        print(json.dumps({"ok": True, "dryRun": args.dry_run, "assets": results}, indent=2))
    else:
        verb = "Validated (dry-run)" if args.dry_run else "Exported"
        print(f"HIVE Blender Exporter — {verb} {len(results)} asset(s)")
        for r in results:
            print(
                f"  OK {r['id']:<18} tris={r['triangles']:4d}/{r['triangleBudget']:<4d}  "
                f"bytes={r['bytes']}  blenderSpan={r['spanBlenderZUp']}"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
