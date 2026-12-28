#!/usr/bin/env python3
"""Generate low-poly binary glTF 2.0 (.glb) PBR assets for HIVE.

Pure Python 3 standard library implementation (zero external dependencies).
Outputs 40 Y-up, +Z-forward, real-world SI meter .glb meshes with PBR metallic-
roughness materials, emissive beacons, translucent weather volumes, verified
outward normals, finite POSITION min/max bounds, and 4-byte aligned JSON/BIN chunks.

Usage:
    python3 blender/scripts/generate_glb_assets.py
    python3 blender/scripts/generate_glb_assets.py --output-dir public/assets/models --verify
    python3 blender/scripts/generate_glb_assets.py --verify --json
    python3 blender/scripts/generate_glb_assets.py --asset hive_drone_leader
"""

from __future__ import annotations

import argparse
import json
import math
import os
import struct
import sys
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

# glTF 2.0 constants
GLB_MAGIC = b"glTF"
GLB_VERSION = 2
CHUNK_TYPE_JSON = 0x4E4F534A  # b"JSON"
CHUNK_TYPE_BIN = 0x004E4942   # b"BIN\x00"

ARRAY_BUFFER = 34962
ELEMENT_ARRAY_BUFFER = 34963

COMPONENT_FLOAT = 5126
COMPONENT_UNSIGNED_SHORT = 5123
COMPONENT_UNSIGNED_INT = 5125

MODE_TRIANGLES = 4

MAX_FILE_BYTES = 100 * 1024

Vec3 = Tuple[float, float, float]
Vec2 = Tuple[float, float]


# ---------------------------------------------------------------------------
# Color & Vector Math Helpers
# ---------------------------------------------------------------------------

def srgb_channel_to_linear(c: float) -> float:
    """Convert a single sRGB channel in [0, 1] to linear light (IEC 61966-2-1)."""
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgb(hex_color: str) -> Tuple[float, float, float]:
    """Convert '#RRGGBB' sRGB hex string to linear (r, g, b) floats."""
    h = hex_color.lstrip("#")
    if len(h) != 6:
        raise ValueError(f"Expected 6-digit hex color, got {hex_color!r}")
    r = srgb_channel_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_channel_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_channel_to_linear(int(h[4:6], 16) / 255.0)
    return (round(r, 6), round(g, 6), round(b, 6))


def hex_to_linear_rgba(hex_color: str, alpha: float = 1.0) -> Tuple[float, float, float, float]:
    r, g, b = hex_to_linear_rgb(hex_color)
    return (r, g, b, round(alpha, 6))


def v_add(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_scale(a: Vec3, s: float) -> Vec3:
    return (a[0] * s, a[1] * s, a[2] * s)


def v_dot(a: Vec3, b: Vec3) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def v_cross(a: Vec3, b: Vec3) -> Vec3:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_len(a: Vec3) -> float:
    return math.sqrt(v_dot(a, a))


def v_norm(a: Vec3, fallback: Vec3 = (0.0, 1.0, 0.0)) -> Vec3:
    length = v_len(a)
    if length < 1e-8:
        return fallback
    inv = 1.0 / length
    return (a[0] * inv, a[1] * inv, a[2] * inv)


def basis_from_dir(direction: Vec3, up_hint: Vec3 = (0.0, 1.0, 0.0)) -> Tuple[Vec3, Vec3, Vec3]:
    """Return orthonormal right-handed basis (right, up, forward) where forward == norm(direction)."""
    fwd = v_norm(direction, (0.0, 0.0, 1.0))
    hint = up_hint
    if abs(v_dot(fwd, hint)) > 0.98:
        hint = (1.0, 0.0, 0.0) if abs(fwd[0]) < 0.9 else (0.0, 0.0, 1.0)
    right = v_norm(v_cross(hint, fwd))
    up = v_norm(v_cross(fwd, right))
    return right, up, fwd


def rotate_y(p: Vec3, angle_rad: float) -> Vec3:
    c = math.cos(angle_rad)
    s = math.sin(angle_rad)
    return (p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c)


def rotate_x(p: Vec3, angle_rad: float) -> Vec3:
    c = math.cos(angle_rad)
    s = math.sin(angle_rad)
    return (p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c)


def rotate_z(p: Vec3, angle_rad: float) -> Vec3:
    c = math.cos(angle_rad)
    s = math.sin(angle_rad)
    return (p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2])


def xform_point(p: Vec3, right: Vec3, up: Vec3, fwd: Vec3, origin: Vec3) -> Vec3:
    return (
        origin[0] + p[0] * right[0] + p[1] * up[0] + p[2] * fwd[0],
        origin[1] + p[0] * right[1] + p[1] * up[1] + p[2] * fwd[1],
        origin[2] + p[0] * right[2] + p[1] * up[2] + p[2] * fwd[2],
    )


def xform_dir(d: Vec3, right: Vec3, up: Vec3, fwd: Vec3) -> Vec3:
    return v_norm((
        d[0] * right[0] + d[1] * up[0] + d[2] * fwd[0],
        d[0] * right[1] + d[1] * up[1] + d[2] * fwd[1],
        d[0] * right[2] + d[1] * up[2] + d[2] * fwd[2],
    ))


# ---------------------------------------------------------------------------
# Material & Mesh Data Structures
# ---------------------------------------------------------------------------

class Material:
    def __init__(
        self,
        name: str,
        hex_color: str,
        metallic: float = 0.0,
        roughness: float = 0.5,
        emissive_hex: Optional[str] = None,
        emissive_strength: float = 1.0,
        alpha: float = 1.0,
        alpha_mode: str = "OPAQUE",
        double_sided: bool = False,
    ) -> None:
        self.name = name
        self.base_color = hex_to_linear_rgba(hex_color, alpha)
        self.metallic = float(max(0.0, min(1.0, metallic)))
        self.roughness = float(max(0.0, min(1.0, roughness)))
        if emissive_hex is not None:
            er, eg, eb = hex_to_linear_rgb(emissive_hex)
            # glTF 2.0 core emissiveFactor is clamped to [0, 1] per channel.
            self.emissive = (
                round(min(1.0, er * emissive_strength), 6),
                round(min(1.0, eg * emissive_strength), 6),
                round(min(1.0, eb * emissive_strength), 6),
            )
        else:
            self.emissive = None
        self.alpha_mode = alpha_mode
        self.double_sided = double_sided

    def to_gltf(self) -> Dict:
        d: Dict = {
            "name": self.name,
            "pbrMetallicRoughness": {
                "baseColorFactor": list(self.base_color),
                "metallicFactor": self.metallic,
                "roughnessFactor": self.roughness,
            },
        }
        if self.emissive is not None:
            d["emissiveFactor"] = list(self.emissive)
        if self.alpha_mode != "OPAQUE":
            d["alphaMode"] = self.alpha_mode
        if self.double_sided:
            d["doubleSided"] = True
        return d


class PrimitiveBuilder:
    """Indexed triangle primitive sharing one material."""

    def __init__(self, material_name: str) -> None:
        self.material_name = material_name
        self.positions: List[Vec3] = []
        self.normals: List[Vec3] = []
        self.indices: List[int] = []

    def add_vertex(self, pos: Vec3, normal: Vec3) -> int:
        idx = len(self.positions)
        self.positions.append((float(pos[0]), float(pos[1]), float(pos[2])))
        n = v_norm(normal)
        self.normals.append((float(n[0]), float(n[1]), float(n[2])))
        return idx

    def add_tri(self, i0: int, i1: int, i2: int, check_winding: bool = True) -> None:
        if i0 == i1 or i1 == i2 or i0 == i2:
            return
        p0, p1, p2 = self.positions[i0], self.positions[i1], self.positions[i2]
        face_n = v_cross(v_sub(p1, p0), v_sub(p2, p0))
        if v_len(face_n) < 1e-12:
            return
        if check_winding:
            avg_n = v_add(v_add(self.normals[i0], self.normals[i1]), self.normals[i2])
            if v_dot(face_n, avg_n) < 0.0:
                i1, i2 = i2, i1
        self.indices.extend((i0, i1, i2))

    def add_quad_flat(self, a: Vec3, b: Vec3, c: Vec3, d: Vec3, outward_hint: Vec3) -> None:
        """Add a flat-shaded quad oriented so its normal aligns with outward_hint."""
        n = v_cross(v_sub(b, a), v_sub(c, a))
        if v_len(n) < 1e-12:
            n = v_cross(v_sub(c, a), v_sub(d, a))
        n = v_norm(n, outward_hint)
        if v_dot(n, outward_hint) < 0.0:
            n = v_scale(n, -1.0)
            a, b, c, d = a, d, c, b
        ia = self.add_vertex(a, n)
        ib = self.add_vertex(b, n)
        ic = self.add_vertex(c, n)
        id_ = self.add_vertex(d, n)
        self.add_tri(ia, ib, ic, check_winding=True)
        self.add_tri(ia, ic, id_, check_winding=True)

    def add_tri_flat(self, a: Vec3, b: Vec3, c: Vec3, outward_hint: Vec3) -> None:
        n = v_cross(v_sub(b, a), v_sub(c, a))
        if v_len(n) < 1e-12:
            return
        n = v_norm(n, outward_hint)
        if v_dot(n, outward_hint) < 0.0:
            n = v_scale(n, -1.0)
            b, c = c, b
        ia = self.add_vertex(a, n)
        ib = self.add_vertex(b, n)
        ic = self.add_vertex(c, n)
        self.add_tri(ia, ib, ic, check_winding=True)

    @property
    def triangle_count(self) -> int:
        return len(self.indices) // 3


class MeshNode:
    """Named scene node holding one or more material primitives."""

    def __init__(self, name: str, translation: Vec3 = (0.0, 0.0, 0.0)) -> None:
        self.name = name
        self.translation = translation
        self.primitives: Dict[str, PrimitiveBuilder] = {}

    def prim(self, material_name: str) -> PrimitiveBuilder:
        p = self.primitives.get(material_name)
        if p is None:
            p = PrimitiveBuilder(material_name)
            self.primitives[material_name] = p
        return p

    @property
    def triangle_count(self) -> int:
        return sum(p.triangle_count for p in self.primitives.values())

    # -- Solid primitive builders ------------------------------------------

    def add_box(
        self,
        mat: str,
        size: Vec3,
        center: Vec3 = (0.0, 0.0, 0.0),
        rot_y: float = 0.0,
        rot_x: float = 0.0,
    ) -> None:
        hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
        corners = [
            (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
            (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz),
        ]

        def tx(pt: Vec3) -> Vec3:
            p = rotate_x(pt, rot_x) if rot_x else pt
            p = rotate_y(p, rot_y) if rot_y else p
            return v_add(p, center)

        def tn(n: Vec3) -> Vec3:
            d = rotate_x(n, rot_x) if rot_x else n
            return rotate_y(d, rot_y) if rot_y else d

        c = [tx(pt) for pt in corners]
        p = self.prim(mat)
        # +Z front, -Z back, +X right, -X left, +Y top, -Y bottom
        faces = [
            ((4, 5, 6, 7), (0.0, 0.0, 1.0)),
            ((1, 0, 3, 2), (0.0, 0.0, -1.0)),
            ((5, 1, 2, 6), (1.0, 0.0, 0.0)),
            ((0, 4, 7, 3), (-1.0, 0.0, 0.0)),
            ((7, 6, 2, 3), (0.0, 1.0, 0.0)),
            ((0, 1, 5, 4), (0.0, -1.0, 0.0)),
        ]
        for (i0, i1, i2, i3), n_local in faces:
            p.add_quad_flat(c[i0], c[i1], c[i2], c[i3], tn(n_local))

    def add_oriented_box(
        self,
        mat: str,
        p0: Vec3,
        p1: Vec3,
        width: float,
        height: float,
        up_hint: Vec3 = (0.0, 1.0, 0.0),
    ) -> None:
        """Add a rectangular beam spanning from p0 to p1."""
        direction = v_sub(p1, p0)
        length = v_len(direction)
        if length < 1e-6:
            return
        right, up, fwd = basis_from_dir(direction, up_hint)
        hw, hh = width * 0.5, height * 0.5

        def corner(pt: Vec3, sx: float, sy: float) -> Vec3:
            return v_add(pt, v_add(v_scale(right, sx * hw), v_scale(up, sy * hh)))

        b0 = corner(p0, -1, -1)
        b1 = corner(p0, 1, -1)
        b2 = corner(p0, 1, 1)
        b3 = corner(p0, -1, 1)
        f0 = corner(p1, -1, -1)
        f1 = corner(p1, 1, -1)
        f2 = corner(p1, 1, 1)
        f3 = corner(p1, -1, 1)

        pr = self.prim(mat)
        pr.add_quad_flat(b3, b2, b1, b0, v_scale(fwd, -1.0))  # start cap
        pr.add_quad_flat(f0, f1, f2, f3, fwd)                 # end cap
        pr.add_quad_flat(b1, f1, f2, b2, right)               # +right
        pr.add_quad_flat(f0, b0, b3, f3, v_scale(right, -1.0))  # -right
        pr.add_quad_flat(b3, f3, f2, b2, up)                  # +up
        pr.add_quad_flat(b0, b1, f1, f0, v_scale(up, -1.0))   # -up

    def add_tapered_arm(
        self,
        mat: str,
        p0: Vec3,
        p1: Vec3,
        w0: float,
        h0: float,
        w1: float,
        h1: float,
        up_hint: Vec3 = (0.0, 1.0, 0.0),
    ) -> None:
        """Add a tapered rectangular beam from p0 (root) to p1 (tip)."""
        direction = v_sub(p1, p0)
        if v_len(direction) < 1e-6:
            return
        right, up, fwd = basis_from_dir(direction, up_hint)

        def ring(pt: Vec3, w: float, h: float) -> List[Vec3]:
            hw, hh = w * 0.5, h * 0.5
            return [
                v_add(pt, v_add(v_scale(right, -hw), v_scale(up, -hh))),
                v_add(pt, v_add(v_scale(right, hw), v_scale(up, -hh))),
                v_add(pt, v_add(v_scale(right, hw), v_scale(up, hh))),
                v_add(pt, v_add(v_scale(right, -hw), v_scale(up, hh))),
            ]

        r0 = ring(p0, w0, h0)
        r1 = ring(p1, w1, h1)
        pr = self.prim(mat)
        pr.add_quad_flat(r0[3], r0[2], r0[1], r0[0], v_scale(fwd, -1.0))
        pr.add_quad_flat(r1[0], r1[1], r1[2], r1[3], fwd)
        pr.add_quad_flat(r0[1], r1[1], r1[2], r0[2], right)
        pr.add_quad_flat(r1[0], r0[0], r0[3], r1[3], v_scale(right, -1.0))
        pr.add_quad_flat(r0[3], r1[3], r1[2], r0[2], up)
        pr.add_quad_flat(r0[0], r0[1], r1[1], r1[0], v_scale(up, -1.0))

    def add_cylinder(
        self,
        mat: str,
        r_bottom: float,
        r_top: float,
        height: float,
        segments: int,
        center: Vec3 = (0.0, 0.0, 0.0),
        smooth: bool = True,
        cap_bottom: bool = True,
        cap_top: bool = True,
        angle_offset: float = 0.0,
    ) -> None:
        """Add vertical cylinder/frustum along +Y centered at `center`."""
        p0 = (center[0], center[1] - height * 0.5, center[2])
        p1 = (center[0], center[1] + height * 0.5, center[2])
        self.add_oriented_cylinder(
            mat, p0, p1, r_bottom, r_top, segments,
            smooth=smooth, cap_bottom=cap_bottom, cap_top=cap_top,
            angle_offset=angle_offset, up_hint=(0.0, 0.0, 1.0),
        )

    def add_oriented_cylinder(
        self,
        mat: str,
        p0: Vec3,
        p1: Vec3,
        r0: float,
        r1: float,
        segments: int,
        smooth: bool = True,
        cap_bottom: bool = True,
        cap_top: bool = True,
        angle_offset: float = 0.0,
        up_hint: Vec3 = (0.0, 1.0, 0.0),
    ) -> None:
        """Add cylinder/frustum/cone from p0 (radius r0) to p1 (radius r1)."""
        axis = v_sub(p1, p0)
        length = v_len(axis)
        if length < 1e-6 or segments < 3:
            return
        right, up, fwd = basis_from_dir(axis, up_hint)
        slope = (r0 - r1) / length  # outward tilt along fwd
        pr = self.prim(mat)

        ring0: List[Vec3] = []
        ring1: List[Vec3] = []
        radial_dirs: List[Vec3] = []
        for i in range(segments):
            ang = angle_offset + (2.0 * math.pi * i) / segments
            ca, sa = math.cos(ang), math.sin(ang)
            radial = v_add(v_scale(right, ca), v_scale(up, sa))
            radial_dirs.append(radial)
            ring0.append(v_add(p0, v_scale(radial, r0)))
            ring1.append(v_add(p1, v_scale(radial, r1)))

        if smooth:
            bot_idx: List[int] = []
            top_idx: List[int] = []
            for i in range(segments):
                sn = v_norm(v_add(radial_dirs[i], v_scale(fwd, slope)))
                bot_idx.append(pr.add_vertex(ring0[i], sn))
                top_idx.append(pr.add_vertex(ring1[i], sn))
            for i in range(segments):
                ni = (i + 1) % segments
                if r0 > 1e-6 or r1 > 1e-6:
                    if r1 < 1e-6:
                        pr.add_tri(bot_idx[i], bot_idx[ni], top_idx[i], check_winding=True)
                    elif r0 < 1e-6:
                        pr.add_tri(bot_idx[i], top_idx[ni], top_idx[i], check_winding=True)
                    else:
                        pr.add_tri(bot_idx[i], bot_idx[ni], top_idx[ni], check_winding=True)
                        pr.add_tri(bot_idx[i], top_idx[ni], top_idx[i], check_winding=True)
        else:
            for i in range(segments):
                ni = (i + 1) % segments
                mid_rad = v_norm(v_add(radial_dirs[i], radial_dirs[ni]))
                fn = v_norm(v_add(mid_rad, v_scale(fwd, slope)))
                if r1 < 1e-6:
                    pr.add_tri_flat(ring0[i], ring0[ni], p1, fn)
                elif r0 < 1e-6:
                    pr.add_tri_flat(p0, ring1[ni], ring1[i], fn)
                else:
                    pr.add_quad_flat(ring0[i], ring0[ni], ring1[ni], ring1[i], fn)

        if cap_bottom and r0 > 1e-6:
            nb = v_scale(fwd, -1.0)
            c_idx = pr.add_vertex(p0, nb)
            verts = [pr.add_vertex(v, nb) for v in ring0]
            for i in range(segments):
                ni = (i + 1) % segments
                pr.add_tri(c_idx, verts[ni], verts[i], check_winding=True)

        if cap_top and r1 > 1e-6:
            nt = fwd
            c_idx = pr.add_vertex(p1, nt)
            verts = [pr.add_vertex(v, nt) for v in ring1]
            for i in range(segments):
                ni = (i + 1) % segments
                pr.add_tri(c_idx, verts[i], verts[ni], check_winding=True)

    def add_ring(
        self,
        mat: str,
        r_inner: float,
        r_outer: float,
        height: float,
        segments: int,
        center: Vec3 = (0.0, 0.0, 0.0),
        angle_offset: float = 0.0,
        smooth: bool = True,
    ) -> None:
        """Add solid hollow cylindrical ring aligned along +Y."""
        cx, cy, cz = center
        y0, y1 = cy - height * 0.5, cy + height * 0.5
        pr = self.prim(mat)

        outer_b, outer_t, inner_b, inner_t, rads = [], [], [], [], []
        for i in range(segments):
            ang = angle_offset + (2.0 * math.pi * i) / segments
            ca, sa = math.cos(ang), math.sin(ang)
            rads.append((ca, 0.0, sa))
            outer_b.append((cx + ca * r_outer, y0, cz + sa * r_outer))
            outer_t.append((cx + ca * r_outer, y1, cz + sa * r_outer))
            inner_b.append((cx + ca * r_inner, y0, cz + sa * r_inner))
            inner_t.append((cx + ca * r_inner, y1, cz + sa * r_inner))

        # Top & bottom flat caps
        up = (0.0, 1.0, 0.0)
        dn = (0.0, -1.0, 0.0)
        for i in range(segments):
            ni = (i + 1) % segments
            pr.add_quad_flat(inner_t[i], outer_t[i], outer_t[ni], inner_t[ni], up)
            pr.add_quad_flat(outer_b[i], inner_b[i], inner_b[ni], outer_b[ni], dn)

        # Outer & inner walls
        if smooth:
            ob_i = [pr.add_vertex(outer_b[i], rads[i]) for i in range(segments)]
            ot_i = [pr.add_vertex(outer_t[i], rads[i]) for i in range(segments)]
            ib_i = [pr.add_vertex(inner_b[i], v_scale(rads[i], -1.0)) for i in range(segments)]
            it_i = [pr.add_vertex(inner_t[i], v_scale(rads[i], -1.0)) for i in range(segments)]
            for i in range(segments):
                ni = (i + 1) % segments
                pr.add_tri(ob_i[i], ob_i[ni], ot_i[ni], check_winding=True)
                pr.add_tri(ob_i[i], ot_i[ni], ot_i[i], check_winding=True)
                pr.add_tri(ib_i[ni], ib_i[i], it_i[i], check_winding=True)
                pr.add_tri(ib_i[ni], it_i[i], it_i[ni], check_winding=True)
        else:
            for i in range(segments):
                ni = (i + 1) % segments
                mid = v_norm(v_add(rads[i], rads[ni]))
                pr.add_quad_flat(outer_b[i], outer_b[ni], outer_t[ni], outer_t[i], mid)
                pr.add_quad_flat(inner_b[ni], inner_b[i], inner_t[i], inner_t[ni], v_scale(mid, -1.0))

    def add_dome(
        self,
        mat: str,
        rx: float,
        ry: float,
        rz: float,
        segments: int = 12,
        rings: int = 4,
        center: Vec3 = (0.0, 0.0, 0.0),
        full_sphere: bool = False,
        smooth: bool = True,
        cap_bottom: bool = True,
    ) -> None:
        """Add ellipsoidal upper dome (or full sphere if full_sphere=True)."""
        cx, cy, cz = center
        pr = self.prim(mat)
        lat_min = -math.pi * 0.5 if full_sphere else 0.0
        lat_max = math.pi * 0.5

        grid: List[List[Tuple[Vec3, Vec3]]] = []
        for r in range(rings + 1):
            t = r / rings
            phi = lat_min + (lat_max - lat_min) * t
            cp, sp = math.cos(phi), math.sin(phi)
            row: List[Tuple[Vec3, Vec3]] = []
            for s in range(segments):
                theta = (2.0 * math.pi * s) / segments
                ct, st = math.cos(theta), math.sin(theta)
                px = cx + rx * cp * ct
                py = cy + ry * sp
                pz = cz + rz * cp * st
                nx = (cp * ct) / max(rx, 1e-5)
                ny = sp / max(ry, 1e-5)
                nz = (cp * st) / max(rz, 1e-5)
                row.append(((px, py, pz), v_norm((nx, ny, nz))))
            grid.append(row)

        if smooth:
            idx_grid = [
                [pr.add_vertex(pos, nrm) for (pos, nrm) in row]
                for row in grid
            ]
            for r in range(rings):
                for s in range(segments):
                    ns = (s + 1) % segments
                    a = idx_grid[r][s]
                    b = idx_grid[r][ns]
                    c = idx_grid[r + 1][ns]
                    d = idx_grid[r + 1][s]
                    if r == rings - 1:
                        pr.add_tri(a, b, d, check_winding=True)
                    elif full_sphere and r == 0:
                        pr.add_tri(a, c, d, check_winding=True)
                    else:
                        pr.add_tri(a, b, c, check_winding=True)
                        pr.add_tri(a, c, d, check_winding=True)
        else:
            for r in range(rings):
                for s in range(segments):
                    ns = (s + 1) % segments
                    p0, n0 = grid[r][s]
                    p1, n1 = grid[r][ns]
                    p2, n2 = grid[r + 1][ns]
                    p3, n3 = grid[r + 1][s]
                    hint = v_norm(v_add(v_add(n0, n1), v_add(n2, n3)))
                    if r == rings - 1:
                        pr.add_tri_flat(p0, p1, p3, hint)
                    elif full_sphere and r == 0:
                        pr.add_tri_flat(p0, p2, p3, hint)
                    else:
                        pr.add_quad_flat(p0, p1, p2, p3, hint)

        if not full_sphere and cap_bottom:
            dn = (0.0, -1.0, 0.0)
            c_idx = pr.add_vertex((cx, cy, cz), dn)
            b_idx = [pr.add_vertex(pos, dn) for (pos, _) in grid[0]]
            for s in range(segments):
                ns = (s + 1) % segments
                pr.add_tri(c_idx, b_idx[ns], b_idx[s], check_winding=True)

    def add_prism_xz(
        self,
        mat: str,
        poly_xz: Sequence[Vec2],
        y0: float,
        y1: float,
        center_xz: Vec2 = (0.0, 0.0),
    ) -> None:
        """Extrude a convex 2D polygon in XZ between y0 and y1 (flat-shaded)."""
        n = len(poly_xz)
        if n < 3:
            return
        cx, cz = center_xz
        # Ensure CCW orientation in XZ (signed area > 0 for x,z means normal points -Y or +Y, we fix per face).
        bot = [(cx + x, y0, cz + z) for (x, z) in poly_xz]
        top = [(cx + x, y1, cz + z) for (x, z) in poly_xz]
        poly_cx = sum(p[0] for p in bot) / n
        poly_cz = sum(p[2] for p in bot) / n
        pr = self.prim(mat)

        # Caps via centroid fan
        tc = pr.add_vertex((poly_cx, y1, poly_cz), (0.0, 1.0, 0.0))
        tv = [pr.add_vertex(p, (0.0, 1.0, 0.0)) for p in top]
        bc = pr.add_vertex((poly_cx, y0, poly_cz), (0.0, -1.0, 0.0))
        bv = [pr.add_vertex(p, (0.0, -1.0, 0.0)) for p in bot]
        for i in range(n):
            ni = (i + 1) % n
            # Enforce exact winding via cross product check
            e1 = v_sub(top[i], (poly_cx, y1, poly_cz))
            e2 = v_sub(top[ni], (poly_cx, y1, poly_cz))
            if v_cross(e1, e2)[1] >= 0.0:
                pr.add_tri(tc, tv[i], tv[ni], check_winding=True)
                pr.add_tri(bc, bv[ni], bv[i], check_winding=True)
            else:
                pr.add_tri(tc, tv[ni], tv[i], check_winding=True)
                pr.add_tri(bc, bv[i], bv[ni], check_winding=True)

        # Side walls pointing away from centroid
        for i in range(n):
            ni = (i + 1) % n
            mx = (bot[i][0] + bot[ni][0]) * 0.5 - poly_cx
            mz = (bot[i][2] + bot[ni][2]) * 0.5 - poly_cz
            out_hint = v_norm((mx, 0.0, mz), (1.0, 0.0, 0.0))
            pr.add_quad_flat(bot[i], bot[ni], top[ni], top[i], out_hint)

    def add_beveled_oct_body(
        self,
        mat: str,
        rx_bot: float,
        rz_bot: float,
        rx_mid: float,
        rz_mid: float,
        rx_top: float,
        rz_top: float,
        y0: float,
        y_mid: float,
        y1: float,
        sides: int = 8,
    ) -> None:
        """Closed chamfered multi-tier body hull (ideal for aerospace drone chassis)."""
        angles = [math.pi / sides + (2.0 * math.pi * i) / sides for i in range(sides)]
        r_bot = [(rx_bot * math.cos(a), y0, rz_bot * math.sin(a)) for a in angles]
        r_mid = [(rx_mid * math.cos(a), y_mid, rz_mid * math.sin(a)) for a in angles]
        r_top = [(rx_top * math.cos(a), y1, rz_top * math.sin(a)) for a in angles]
        pr = self.prim(mat)

        # Bottom & top caps
        cb = pr.add_vertex((0.0, y0, 0.0), (0.0, -1.0, 0.0))
        ct = pr.add_vertex((0.0, y1, 0.0), (0.0, 1.0, 0.0))
        vb = [pr.add_vertex(p, (0.0, -1.0, 0.0)) for p in r_bot]
        vt = [pr.add_vertex(p, (0.0, 1.0, 0.0)) for p in r_top]
        for i in range(sides):
            ni = (i + 1) % sides
            pr.add_tri(cb, vb[i], vb[ni], check_winding=True)
            pr.add_tri(ct, vt[ni], vt[i], check_winding=True)

        # Side chamfers (flat-shaded for crisp aerospace facets)
        for i in range(sides):
            ni = (i + 1) % sides
            mid_ang = 0.5 * (angles[i] + angles[ni])
            # Correct wrap-around midpoint
            if ni == 0:
                mid_ang = angles[i] + math.pi / sides
            hint_lo = v_norm((math.cos(mid_ang), -0.35, math.sin(mid_ang)))
            hint_hi = v_norm((math.cos(mid_ang), 0.35, math.sin(mid_ang)))
            pr.add_quad_flat(r_bot[i], r_bot[ni], r_mid[ni], r_mid[i], hint_lo)
            pr.add_quad_flat(r_mid[i], r_mid[ni], r_top[ni], r_top[i], hint_hi)

    def add_dish(
        self,
        mat_body: str,
        mat_horn: str,
        center: Vec3,
        direction: Vec3,
        radius: float,
        depth: float,
        segments: int = 12,
    ) -> None:
        """Microwave parabolic dish with thick faceted bowl, back hub, and feed horn."""
        right, up, fwd = basis_from_dir(direction, (0.0, 1.0, 0.0))
        thickness = max(0.05, radius * 0.09)
        inner_r = radius * 0.88
        pr = self.prim(mat_body)

        front_outer: List[Vec3] = []
        front_inner: List[Vec3] = []
        back_outer: List[Vec3] = []
        radial_vecs: List[Vec3] = []

        for i in range(segments):
            ang = (2.0 * math.pi * i) / segments
            radial = v_add(v_scale(right, math.cos(ang)), v_scale(up, math.sin(ang)))
            radial_vecs.append(radial)
            front_outer.append(v_add(center, v_add(v_scale(radial, radius), v_scale(fwd, depth))))
            front_inner.append(v_add(center, v_add(v_scale(radial, inner_r), v_scale(fwd, depth))))
            back_outer.append(v_add(center, v_add(v_scale(radial, radius), v_scale(fwd, depth - thickness))))

        apex_front = v_add(center, v_scale(fwd, depth * 0.12))
        apex_back = v_add(center, v_scale(fwd, -thickness))

        # Rim lip, concave inner bowl, convex outer back shell
        for i in range(segments):
            ni = (i + 1) % segments
            mid_rad = v_norm(v_add(radial_vecs[i], radial_vecs[ni]))
            pr.add_quad_flat(back_outer[i], back_outer[ni], front_outer[ni], front_outer[i], mid_rad)
            pr.add_quad_flat(front_inner[i], front_outer[i], front_outer[ni], front_inner[ni], fwd)
            in_hint = v_norm(v_add(v_scale(mid_rad, -0.45), fwd))
            pr.add_tri_flat(apex_front, front_inner[ni], front_inner[i], in_hint)
            out_hint = v_norm(v_add(v_scale(mid_rad, 0.55), v_scale(fwd, -1.0)))
            pr.add_tri_flat(apex_back, back_outer[i], back_outer[ni], out_hint)

        # Feed horn stalk + cone
        horn_tip = v_add(center, v_scale(fwd, depth * 1.18))
        self.add_oriented_cylinder(mat_horn, apex_front, horn_tip, radius * 0.08, radius * 0.12, 6, smooth=True)


# ---------------------------------------------------------------------------
# glTF 2.0 Binary Writer
# ---------------------------------------------------------------------------

def pad_bytes(data: bytearray, align: int, fill: bytes) -> None:
    rem = len(data) % align
    if rem:
        data.extend(fill * (align - rem))


def build_glb(
    asset_name: str,
    nodes: Sequence[MeshNode],
    materials: Dict[str, Material],
) -> bytes:
    """Serialize MeshNodes and Materials into a spec-compliant glTF 2.0 .glb binary."""
    bin_buf = bytearray()
    buffer_views: List[Dict] = []
    accessors: List[Dict] = []

    mat_list: List[Dict] = []
    mat_index_map: Dict[str, int] = {}
    used_mat_names: List[str] = []
    for node in nodes:
        for mname, prim in node.primitives.items():
            if prim.triangle_count > 0 and mname not in mat_index_map:
                if mname not in materials:
                    raise KeyError(f"Material {mname!r} referenced by node {node.name!r} is undefined")
                mat_index_map[mname] = len(mat_list)
                mat_list.append(materials[mname].to_gltf())
                used_mat_names.append(mname)

    def append_buffer_view(raw: bytes, target: int) -> int:
        pad_bytes(bin_buf, 4, b"\x00")
        byte_offset = len(bin_buf)
        bin_buf.extend(raw)
        bv_idx = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": byte_offset,
            "byteLength": len(raw),
            "target": target,
        })
        return bv_idx

    gltf_meshes: List[Dict] = []
    gltf_nodes: List[Dict] = []
    scene_node_indices: List[int] = []

    for node in nodes:
        gltf_prims: List[Dict] = []
        for mname, prim in node.primitives.items():
            if prim.triangle_count == 0:
                continue
            vcount = len(prim.positions)
            if vcount == 0:
                continue

            # Validate finiteness & compute exact min/max bounds
            min_p = [math.inf, math.inf, math.inf]
            max_p = [-math.inf, -math.inf, -math.inf]
            pos_raw = bytearray(vcount * 12)
            nrm_raw = bytearray(vcount * 12)

            for i in range(vcount):
                px, py, pz = prim.positions[i]
                nx, ny, nz = prim.normals[i]
                if not (math.isfinite(px) and math.isfinite(py) and math.isfinite(pz)):
                    raise ValueError(f"Non-finite position in {asset_name}/{node.name}: {(px, py, pz)}")
                if not (math.isfinite(nx) and math.isfinite(ny) and math.isfinite(nz)):
                    raise ValueError(f"Non-finite normal in {asset_name}/{node.name}: {(nx, ny, nz)}")
                if px < min_p[0]: min_p[0] = px
                if py < min_p[1]: min_p[1] = py
                if pz < min_p[2]: min_p[2] = pz
                if px > max_p[0]: max_p[0] = px
                if py > max_p[1]: max_p[1] = py
                if pz > max_p[2]: max_p[2] = pz
                struct.pack_into("<fff", pos_raw, i * 12, px, py, pz)
                struct.pack_into("<fff", nrm_raw, i * 12, nx, ny, nz)

            pos_bv = append_buffer_view(bytes(pos_raw), ARRAY_BUFFER)
            pos_acc = len(accessors)
            accessors.append({
                "bufferView": pos_bv,
                "componentType": COMPONENT_FLOAT,
                "count": vcount,
                "type": "VEC3",
                "min": [round(min_p[0], 6), round(min_p[1], 6), round(min_p[2], 6)],
                "max": [round(max_p[0], 6), round(max_p[1], 6), round(max_p[2], 6)],
            })

            nrm_bv = append_buffer_view(bytes(nrm_raw), ARRAY_BUFFER)
            nrm_acc = len(accessors)
            accessors.append({
                "bufferView": nrm_bv,
                "componentType": COMPONENT_FLOAT,
                "count": vcount,
                "type": "VEC3",
            })

            icount = len(prim.indices)
            if vcount <= 65535:
                idx_raw = struct.pack(f"<{icount}H", *prim.indices)
                idx_comp = COMPONENT_UNSIGNED_SHORT
            else:
                idx_raw = struct.pack(f"<{icount}I", *prim.indices)
                idx_comp = COMPONENT_UNSIGNED_INT
            idx_bv = append_buffer_view(idx_raw, ELEMENT_ARRAY_BUFFER)
            idx_acc = len(accessors)
            accessors.append({
                "bufferView": idx_bv,
                "componentType": idx_comp,
                "count": icount,
                "type": "SCALAR",
                "min": [int(min(prim.indices))],
                "max": [int(max(prim.indices))],
            })

            gltf_prims.append({
                "attributes": {
                    "POSITION": pos_acc,
                    "NORMAL": nrm_acc,
                },
                "indices": idx_acc,
                "material": mat_index_map[mname],
                "mode": MODE_TRIANGLES,
            })

        if not gltf_prims:
            continue

        mesh_idx = len(gltf_meshes)
        gltf_meshes.append({
            "name": node.name,
            "primitives": gltf_prims,
        })
        node_dict: Dict = {
            "name": node.name,
            "mesh": mesh_idx,
        }
        if any(abs(v) > 1e-8 for v in node.translation):
            node_dict["translation"] = [round(v, 6) for v in node.translation]
        scene_node_indices.append(len(gltf_nodes))
        gltf_nodes.append(node_dict)

    pad_bytes(bin_buf, 4, b"\x00")

    gltf_doc: Dict = {
        "asset": {
            "version": "2.0",
            "generator": "HIVE generate_glb_assets.py v1.0",
            "copyright": "HIVE Project (Apache-2.0)",
        },
        "scene": 0,
        "scenes": [{"name": asset_name, "nodes": scene_node_indices}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": mat_list,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_buf)}],
    }

    json_bytes = bytearray(json.dumps(gltf_doc, separators=(",", ":")).encode("utf-8"))
    pad_bytes(json_bytes, 4, b" ")

    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_buf)
    out = bytearray()
    out.extend(GLB_MAGIC)
    out.extend(struct.pack("<II", GLB_VERSION, total_length))
    out.extend(struct.pack("<II", len(json_bytes), CHUNK_TYPE_JSON))
    out.extend(json_bytes)
    out.extend(struct.pack("<II", len(bin_buf), CHUNK_TYPE_BIN))
    out.extend(bin_buf)
    return bytes(out)


# ---------------------------------------------------------------------------
# Strict GLB Validator
# ---------------------------------------------------------------------------

def validate_glb(data: bytes, triangle_budget: int, max_bytes: int = MAX_FILE_BYTES) -> Dict:
    """Validate GLB header, chunk alignment, JSON schema, bounds, normals, and budgets."""
    if len(data) < 28:
        raise ValueError(f"GLB too short ({len(data)} bytes)")
    magic, version, declared_len = struct.unpack_from("<4sII", data, 0)
    if magic != GLB_MAGIC:
        raise ValueError(f"Invalid GLB magic: {magic!r}")
    if version != GLB_VERSION:
        raise ValueError(f"Unsupported glTF version: {version}")
    if declared_len != len(data):
        raise ValueError(f"Declared length {declared_len} != actual file size {len(data)}")
    if len(data) > max_bytes:
        raise ValueError(f"GLB size {len(data)} bytes exceeds budget {max_bytes} bytes")

    json_len, json_type = struct.unpack_from("<II", data, 12)
    if json_type != CHUNK_TYPE_JSON or json_len % 4 != 0:
        raise ValueError("Invalid JSON chunk header or alignment")
    json_end = 20 + json_len
    doc = json.loads(data[20:json_end].decode("utf-8"))

    bin_len, bin_type = struct.unpack_from("<II", data, json_end)
    if bin_type != CHUNK_TYPE_BIN or bin_len % 4 != 0:
        raise ValueError("Invalid BIN chunk header or alignment")
    bin_start = json_end + 8
    bin_end = bin_start + bin_len
    if bin_end != len(data):
        raise ValueError("BIN chunk does not end at EOF")
    bin_data = data[bin_start:bin_end]

    if doc["asset"]["version"] != "2.0":
        raise ValueError("asset.version must be '2.0'")
    if doc["buffers"][0]["byteLength"] != bin_len:
        raise ValueError("buffers[0].byteLength mismatch with BIN chunk length")

    bvs = doc["bufferViews"]
    accs = doc["accessors"]
    nodes = doc["nodes"]
    meshes = doc["meshes"]

    world_min = [math.inf, math.inf, math.inf]
    world_max = [-math.inf, -math.inf, -math.inf]
    total_tris = 0
    total_verts = 0

    for node in nodes:
        t = node.get("translation", [0.0, 0.0, 0.0])
        mesh = meshes[node["mesh"]]
        for prim in mesh["primitives"]:
            p_acc = accs[prim["attributes"]["POSITION"]]
            n_acc = accs[prim["attributes"]["NORMAL"]]
            i_acc = accs[prim["indices"]]

            if p_acc["count"] != n_acc["count"]:
                raise ValueError(f"POSITION/NORMAL count mismatch in {mesh['name']}")
            total_verts += p_acc["count"]
            total_tris += i_acc["count"] // 3

            p_bv = bvs[p_acc["bufferView"]]
            n_bv = bvs[n_acc["bufferView"]]
            i_bv = bvs[i_acc["bufferView"]]

            p_off = p_bv["byteOffset"]
            n_off = n_bv["byteOffset"]
            i_off = i_bv["byteOffset"]

            # Verify finite bounds & exact match against accessor min/max
            amin, amax = p_acc["min"], p_acc["max"]
            for v in amin + amax:
                if not math.isfinite(v):
                    raise ValueError(f"Non-finite accessor bound in {mesh['name']}")

            for k in range(p_acc["count"]):
                px, py, pz = struct.unpack_from("<fff", bin_data, p_off + k * 12)
                nx, ny, nz = struct.unpack_from("<fff", bin_data, n_off + k * 12)
                if not (math.isfinite(px) and math.isfinite(py) and math.isfinite(pz)):
                    raise ValueError(f"Non-finite vertex in {mesh['name']}")
                nl = math.sqrt(nx * nx + ny * ny + nz * nz)
                if not math.isfinite(nl) or abs(nl - 1.0) > 1e-2:
                    raise ValueError(f"Non-unit normal (len={nl}) in {mesh['name']}")
                for ax, val in enumerate((px, py, pz)):
                    if val < amin[ax] - 1e-4 or val > amax[ax] + 1e-4:
                        raise ValueError(f"Vertex outside declared accessor min/max in {mesh['name']}")
                    wv = val + t[ax]
                    if wv < world_min[ax]: world_min[ax] = wv
                    if wv > world_max[ax]: world_max[ax] = wv

            # Verify indices in range
            fmt = "H" if i_acc["componentType"] == COMPONENT_UNSIGNED_SHORT else "I"
            stride = 2 if fmt == "H" else 4
            for k in range(i_acc["count"]):
                (idx,) = struct.unpack_from(f"<{fmt}", bin_data, i_off + k * stride)
                if idx >= p_acc["count"]:
                    raise ValueError(f"Out-of-range index {idx} >= {p_acc['count']} in {mesh['name']}")

    if total_tris > triangle_budget:
        raise ValueError(f"Triangle count {total_tris} exceeds budget {triangle_budget}")

    span = [round(world_max[i] - world_min[i], 4) for i in range(3)]
    return {
        "bytes": len(data),
        "triangles": total_tris,
        "vertices": total_verts,
        "nodes": len(nodes),
        "materials": len(doc["materials"]),
        "bboxMin": [round(v, 4) for v in world_min],
        "bboxMax": [round(v, 4) for v in world_max],
        "spanMeters": span,
    }


# ---------------------------------------------------------------------------
# Shared Asset Helper: Rotor Assembly
# ---------------------------------------------------------------------------

def build_rotor_node(
    name: str,
    pos: Vec3,
    rotor_radius: float,
    hub_radius: float,
    blade_width: float,
    blade_mat: str,
    hub_mat: str,
    disc_mat: str,
    tip_mat: Optional[str] = None,
    yaw_offset: float = 0.0,
) -> MeshNode:
    """Build a single rotor node centered at its local motor shaft axis (0,0,0)."""
    node = MeshNode(name, translation=pos)
    # Central spinner hub (tapered cap without redundant hidden bottom cap)
    node.add_cylinder(hub_mat, hub_radius, hub_radius * 0.55, 0.028, 6, (0.0, 0.014, 0.0), smooth=True, cap_bottom=False)

    # Twin tapered airfoil blades with distinct tip stripes
    blade_len = rotor_radius * 0.96
    tip_len = rotor_radius * 0.16
    for sign in (-1.0, 1.0):
        b_ang = yaw_offset + (0.0 if sign > 0 else math.pi)
        p0 = rotate_y((0.0, 0.010, hub_radius * 0.55), b_ang)
        p1 = rotate_y((0.0, 0.012, blade_len - tip_len), b_ang)
        node.add_tapered_arm(
            blade_mat, p0, p1,
            blade_width, 0.007,
            blade_width * 0.72, 0.005,
        )
        pt1 = rotate_y((0.0, 0.012, blade_len), b_ang)
        node.add_tapered_arm(
            tip_mat if tip_mat else blade_mat, p1, pt1,
            blade_width * 0.70, 0.005,
            blade_width * 0.44, 0.004,
        )

    # Subtle translucent spinning rotor disc halo (12-seg thin disc)
    node.add_cylinder(disc_mat, rotor_radius, rotor_radius, 0.003, 12, (0.0, 0.010, 0.0), smooth=True)
    return node


# ---------------------------------------------------------------------------
# 1. HIVE Hero Leader Quadcopter (1.6 m wingspan, budget 1500 tris)
# ---------------------------------------------------------------------------

def build_hive_drone_leader() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "chassis_slate": Material("ChassisSlate", "#223346", metallic=0.58, roughness=0.38),
        "chassis_dark": Material("ChassisDark", "#121C27", metallic=0.52, roughness=0.46),
        "trim_silver": Material("TrimTitanium", "#C9D8E6", metallic=0.72, roughness=0.28),
        "canopy_glass": Material(
            "CanopyShell", "#38C8B8", metallic=0.30, roughness=0.16,
            emissive_hex="#24A89B", emissive_strength=0.38,
        ),
        "metal_pod": Material("MotorMetal", "#475E75", metallic=0.82, roughness=0.26),
        "blade_carbon": Material("BladeCarbon", "#1D2835", metallic=0.34, roughness=0.42),
        "accent_emerald": Material(
            "LeaderEmerald", "#34E89E", metallic=0.18, roughness=0.20,
            emissive_hex="#34E89E", emissive_strength=0.92,
        ),
        "accent_cyan": Material(
            "LeaderCyan", "#3FD0FF", metallic=0.16, roughness=0.18,
            emissive_hex="#3FD0FF", emissive_strength=1.00,
        ),
        "rear_ice": Material(
            "RearStrobeIce", "#9AE8FF", metallic=0.10, roughness=0.18,
            emissive_hex="#9AE8FF", emissive_strength=1.00,
        ),
        "lens_optic": Material(
            "GimbalLens", "#164259", metallic=0.86, roughness=0.06,
            emissive_hex="#3FD0FF", emissive_strength=0.55,
        ),
        "rotor_disc": Material(
            "RotorBlurCyan", "#3FD0FF", metallic=0.05, roughness=0.35,
            alpha=0.18, alpha_mode="BLEND",
        ),
    }

    nodes: List[MeshNode] = []

    # Central fuselage, silver upper fairing, bright emerald/cyan canopy & nose LED
    body = MeshNode("Chassis")
    body.add_beveled_oct_body(
        "chassis_slate",
        rx_bot=0.22, rz_bot=0.28,
        rx_mid=0.265, rz_mid=0.335,
        rx_top=0.205, rz_top=0.265,
        y0=-0.065, y_mid=0.006, y1=0.060,
        sides=8,
    )
    # High-contrast titanium upper deck plate (pops on dark backgrounds)
    body.add_cylinder("trim_silver", 0.215, 0.205, 0.016, 8, (0.0, 0.062, 0.0), smooth=False, angle_offset=math.pi / 8.0)
    # Lower battery bay keel
    body.add_box("chassis_dark", (0.24, 0.055, 0.34), (0.0, -0.095, -0.02))
    # Rear avionics fin with emerald leading stripe
    body.add_box("trim_silver", (0.145, 0.036, 0.145), (0.0, 0.072, -0.175))
    body.add_box("accent_emerald", (0.150, 0.014, 0.045), (0.0, 0.090, -0.205))
    # High-visibility forward leader nose LED bar (+Z)
    body.add_box("accent_cyan", (0.20, 0.030, 0.038), (0.0, 0.014, 0.318))
    # Side emerald fuselage accent chevrons
    for sx in (-1.0, 1.0):
        body.add_box("accent_emerald", (0.022, 0.020, 0.24), (sx * 0.245, 0.018, 0.04))
    # GPS mast + hexagonal puck antenna
    body.add_cylinder("chassis_dark", 0.012, 0.010, 0.09, 5, (0.0, 0.110, -0.16), cap_bottom=False, cap_top=False)
    body.add_cylinder("trim_silver", 0.048, 0.044, 0.018, 8, (0.0, 0.160, -0.16), smooth=False)
    body.add_cylinder("accent_cyan", 0.052, 0.052, 0.008, 8, (0.0, 0.158, -0.16), smooth=False)
    nodes.append(body)

    canopy = MeshNode("Canopy")
    canopy.add_dome("canopy_glass", 0.188, 0.102, 0.240, segments=10, rings=2, center=(0.0, 0.064, 0.02), smooth=True, cap_bottom=False)
    # Bright cyan leader accent band around canopy waist
    canopy.add_cylinder("accent_cyan", 0.198, 0.198, 0.018, 10, center=(0.0, 0.068, 0.02), smooth=True, cap_bottom=False, cap_top=False)
    nodes.append(canopy)

    # Landing skids (resting level at y = -0.22)
    skids = MeshNode("LandingGear")
    for sx in (-1.0, 1.0):
        x_skid = sx * 0.24
        skids.add_oriented_cylinder("chassis_dark", (x_skid, -0.205, -0.26), (x_skid, -0.205, 0.26), 0.013, 0.013, 5, cap_bottom=False, cap_top=False)
        skids.add_oriented_cylinder("trim_silver", (x_skid, -0.205, 0.26), (x_skid, -0.185, 0.30), 0.013, 0.009, 5, cap_bottom=False)
        skids.add_oriented_cylinder("trim_silver", (x_skid, -0.205, -0.26), (x_skid, -0.185, -0.30), 0.013, 0.009, 5, cap_bottom=False)
        skids.add_oriented_cylinder("chassis_slate", (sx * 0.15, -0.075, 0.12), (x_skid, -0.20, 0.13), 0.012, 0.011, 5, cap_bottom=False, cap_top=False)
        skids.add_oriented_cylinder("chassis_slate", (sx * 0.15, -0.075, -0.12), (x_skid, -0.20, -0.13), 0.012, 0.011, 5, cap_bottom=False, cap_top=False)
    nodes.append(skids)

    # Forward camera gimbal (+Z)
    gimbal = MeshNode("CameraGimbal")
    gimbal.add_box("chassis_dark", (0.09, 0.022, 0.09), (0.0, -0.078, 0.205))
    gimbal.add_box("trim_silver", (0.11, 0.068, 0.018), (0.0, -0.118, 0.19))
    gimbal.add_oriented_cylinder("chassis_dark", (0.0, -0.132, 0.175), (0.0, -0.132, 0.265), 0.044, 0.042, 8)
    gimbal.add_oriented_cylinder("lens_optic", (0.0, -0.132, 0.264), (0.0, -0.132, 0.274), 0.032, 0.030, 8, cap_bottom=False)
    nodes.append(gimbal)

    # 4 diagonal arms, motor pods, bright emerald/cyan collars & rotor nodes
    # Exact 1.60 m span: motor offset ±0.54 + rotor radius 0.26 = ±0.80 m
    arm_offset = 0.54
    rotor_radius = 0.26
    arm_node = MeshNode("ArmsAndMotors")
    motor_configs = [
        ("FL", -arm_offset, arm_offset, "accent_emerald", "accent_cyan", 0.45),
        ("FR", arm_offset, arm_offset, "accent_emerald", "accent_cyan", -0.45),
        ("RL", -arm_offset, -arm_offset, "accent_cyan", "rear_ice", 1.15),
        ("RR", arm_offset, -arm_offset, "accent_cyan", "rear_ice", -1.15),
    ]
    for label, mx, mz, collar_mat, strobe_mat, r_yaw in motor_configs:
        sx = 1.0 if mx > 0 else -1.0
        sz = 1.0 if mz > 0 else -1.0
        root = (sx * 0.16, 0.004, sz * 0.18)
        tip = (mx, 0.038, mz)
        arm_node.add_tapered_arm("chassis_slate", root, tip, 0.070, 0.040, 0.046, 0.032)
        # Bright upper accent stripe along outer arm
        mid_a = (root[0] + (tip[0] - root[0]) * 0.35, 0.036, root[2] + (tip[2] - root[2]) * 0.35)
        mid_b = (root[0] + (tip[0] - root[0]) * 0.85, 0.056, root[2] + (tip[2] - root[2]) * 0.85)
        arm_node.add_oriented_box(collar_mat, mid_a, mid_b, 0.024, 0.010)
        # Motor pod housing
        arm_node.add_cylinder("metal_pod", 0.058, 0.054, 0.058, 8, (mx, 0.052, mz), smooth=True)
        # Bright accent collar band on motor housing
        arm_node.add_cylinder(collar_mat, 0.062, 0.062, 0.016, 8, (mx, 0.040, mz), smooth=True, cap_bottom=False, cap_top=False)
        # Under-motor strobe beacon dome
        arm_node.add_cylinder(strobe_mat, 0.025, 0.016, 0.024, 6, (mx, 0.011, mz), smooth=True, cap_top=False)
        nodes.append(
            build_rotor_node(
                f"Rotor_{label}",
                pos=(mx, 0.084, mz),
                rotor_radius=rotor_radius,
                hub_radius=0.028,
                blade_width=0.040,
                blade_mat="blade_carbon",
                hub_mat="trim_silver",
                disc_mat="rotor_disc",
                tip_mat=collar_mat,
                yaw_offset=r_yaw,
            )
        )
    nodes.append(arm_node)

    return nodes, mats


# ---------------------------------------------------------------------------
# 2. HIVE Scout Quadcopter (1.1 m wingspan, budget 1000 tris)
# ---------------------------------------------------------------------------

def build_hive_drone_scout() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "chassis_slate": Material("ChassisSlate", "#1C2A3A", metallic=0.56, roughness=0.40),
        "chassis_dark": Material("ChassisDark", "#131C26", metallic=0.50, roughness=0.48),
        "shell_white": Material("ScoutPearlWhite", "#E6EFF7", metallic=0.22, roughness=0.30),
        "accent_cyan": Material(
            "ScoutCyan", "#28D4FF", metallic=0.18, roughness=0.20,
            emissive_hex="#28D4FF", emissive_strength=0.65,
        ),
        "strobe_cyan": Material(
            "ScoutStrobe", "#6CE3FF", metallic=0.10, roughness=0.16,
            emissive_hex="#6CE3FF", emissive_strength=1.00,
        ),
        "metal_pod": Material("MotorMetal", "#3B4F66", metallic=0.80, roughness=0.28),
        "blade_carbon": Material("BladeCarbon", "#1D2835", metallic=0.32, roughness=0.44),
        "rotor_disc": Material(
            "RotorBlurCyan", "#28D4FF", metallic=0.05, roughness=0.35,
            alpha=0.16, alpha_mode="BLEND",
        ),
    }

    nodes: List[MeshNode] = []

    body = MeshNode("Chassis")
    body.add_beveled_oct_body(
        "chassis_slate",
        rx_bot=0.145, rz_bot=0.195,
        rx_mid=0.175, rz_mid=0.225,
        rx_top=0.128, rz_top=0.170,
        y0=-0.044, y_mid=0.005, y1=0.046,
        sides=6,
    )
    # Crisp white upper fairing shell (high contrast on dark AND bright backdrops)
    body.add_dome("shell_white", 0.124, 0.072, 0.176, segments=10, rings=2, center=(0.0, 0.042, 0.015), smooth=True)
    # Vivid cyan dorsal accent collar & forward nose LED bar
    body.add_cylinder("accent_cyan", 0.132, 0.132, 0.016, 10, (0.0, 0.048, 0.015), smooth=True, cap_bottom=False, cap_top=False)
    body.add_box("strobe_cyan", (0.12, 0.022, 0.028), (0.0, 0.014, 0.212))
    # Nose recon camera pod (+Z)
    body.add_oriented_cylinder("chassis_dark", (0.0, -0.016, 0.15), (0.0, -0.016, 0.238), 0.032, 0.026, 8)
    body.add_oriented_cylinder("strobe_cyan", (0.0, -0.016, 0.236), (0.0, -0.016, 0.246), 0.020, 0.018, 8)
    nodes.append(body)

    # Exact 1.10 m span: motor offset ±0.37 + rotor radius 0.18 = ±0.55 m
    arm_offset = 0.37
    rotor_radius = 0.18
    arms = MeshNode("ArmsAndMotors")
    configs = [
        ("FL", -arm_offset, arm_offset, 0.35),
        ("FR", arm_offset, arm_offset, -0.35),
        ("RL", -arm_offset, -arm_offset, 1.05),
        ("RR", arm_offset, -arm_offset, -1.05),
    ]
    for label, mx, mz, r_yaw in configs:
        sx = 1.0 if mx > 0 else -1.0
        sz = 1.0 if mz > 0 else -1.0
        arms.add_tapered_arm("chassis_slate", (sx * 0.10, 0.004, sz * 0.11), (mx, 0.026, mz), 0.044, 0.028, 0.030, 0.022)
        # White arm accent fairing stripe
        arms.add_oriented_box("shell_white", (sx * 0.18, 0.030, sz * 0.18), (mx * 0.88, 0.042, mz * 0.88), 0.018, 0.008)
        # Motor pod & cyan collar
        arms.add_cylinder("metal_pod", 0.040, 0.038, 0.042, 6, (mx, 0.036, mz), smooth=True)
        arms.add_cylinder("accent_cyan", 0.043, 0.043, 0.012, 6, (mx, 0.032, mz), smooth=True, cap_bottom=False, cap_top=False)
        # Stubby agile landing foot + bright cyan strobe
        arms.add_cylinder("chassis_dark", 0.014, 0.018, 0.072, 5, (mx, -0.022, mz), smooth=True, cap_bottom=False, cap_top=False)
        arms.add_cylinder("strobe_cyan", 0.020, 0.014, 0.018, 5, (mx, -0.056, mz), smooth=True, cap_top=False)
        nodes.append(
            build_rotor_node(
                f"Rotor_{label}",
                pos=(mx, 0.062, mz),
                rotor_radius=rotor_radius,
                hub_radius=0.020,
                blade_width=0.028,
                blade_mat="blade_carbon",
                hub_mat="shell_white",
                disc_mat="rotor_disc",
                tip_mat="accent_cyan",
                yaw_offset=r_yaw,
            )
        )
    nodes.append(arms)

    return nodes, mats


# ---------------------------------------------------------------------------
# 3. HIVE Heavy-Lift Hexacopter (2.2 m wingspan, budget 1800 tris)
# ---------------------------------------------------------------------------

def build_hive_drone_heavy() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "chassis_slate": Material("ChassisSlate", "#273545", metallic=0.62, roughness=0.40),
        "chassis_dark": Material("ChassisDark", "#141D28", metallic=0.52, roughness=0.50),
        "cargo_shell": Material("CargoModule", "#3A4B5E", metallic=0.42, roughness=0.52),
        "metal_pod": Material("MotorMetal", "#4D6278", metallic=0.82, roughness=0.26),
        "blade_carbon": Material("BladeCarbon", "#1D2835", metallic=0.34, roughness=0.42),
        "accent_amber": Material(
            "SafetyAmber", "#FFB020", metallic=0.18, roughness=0.26,
            emissive_hex="#FFB020", emissive_strength=0.72,
        ),
        "strobe_amber": Material(
            "StrobeAmber", "#FFC94A", metallic=0.08, roughness=0.16,
            emissive_hex="#FFC94A", emissive_strength=1.00,
        ),
        "rotor_disc": Material(
            "RotorBlurAmber", "#FFB020", metallic=0.05, roughness=0.35,
            alpha=0.16, alpha_mode="BLEND",
        ),
    }

    nodes: List[MeshNode] = []

    # Industrial twin-deck hex center hub
    body = MeshNode("Chassis")
    body.add_beveled_oct_body(
        "chassis_slate",
        rx_bot=0.36, rz_bot=0.36,
        rx_mid=0.42, rz_mid=0.42,
        rx_top=0.30, rz_top=0.30,
        y0=-0.06, y_mid=0.02, y1=0.095,
        sides=6,
    )
    body.add_dome("chassis_dark", 0.27, 0.084, 0.27, segments=10, rings=2, center=(0.0, 0.092, 0.0), smooth=True, cap_bottom=False)
    # High-visibility amber safety band collar on upper deck
    body.add_cylinder("accent_amber", 0.292, 0.292, 0.026, 10, center=(0.0, 0.100, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    # Forward nose LED bar (+Z)
    body.add_box("strobe_amber", (0.24, 0.038, 0.042), (0.0, 0.025, 0.382))
    nodes.append(body)

    # Underslung cargo module with crisp hazard amber stripes
    cargo = MeshNode("CargoModule")
    cargo.add_box("cargo_shell", (0.44, 0.24, 0.56), (0.0, -0.22, 0.0))
    for sx in (-0.16, 0.16):
        cargo.add_box("chassis_dark", (0.04, 0.06, 0.42), (sx, -0.085, 0.0))
    cargo.add_box("accent_amber", (0.462, 0.032, 0.582), (0.0, -0.29, 0.0))
    cargo.add_box("accent_amber", (0.462, 0.022, 0.582), (0.0, -0.15, 0.0))
    cargo.add_box("chassis_dark", (0.30, 0.018, 0.38), (0.0, -0.345, 0.0))
    nodes.append(cargo)

    # Heavy dual T-skid landing gear flanking the cargo module
    skids = MeshNode("LandingGear")
    for sx in (-1.0, 1.0):
        x_skid = sx * 0.38
        skids.add_oriented_cylinder("chassis_dark", (x_skid, -0.42, -0.40), (x_skid, -0.42, 0.40), 0.018, 0.018, 5, cap_bottom=False, cap_top=False)
        skids.add_oriented_cylinder("accent_amber", (x_skid, -0.42, 0.40), (x_skid, -0.39, 0.45), 0.018, 0.013, 5, cap_bottom=False)
        skids.add_oriented_cylinder("accent_amber", (x_skid, -0.42, -0.40), (x_skid, -0.39, -0.45), 0.018, 0.013, 5, cap_bottom=False)
        skids.add_oriented_cylinder("chassis_slate", (sx * 0.24, -0.06, 0.20), (x_skid, -0.41, 0.22), 0.018, 0.015, 5, cap_bottom=False, cap_top=False)
        skids.add_oriented_cylinder("chassis_slate", (sx * 0.24, -0.06, -0.20), (x_skid, -0.41, -0.22), 0.018, 0.015, 5, cap_bottom=False, cap_top=False)
        skids.add_oriented_cylinder("accent_amber", (sx * 0.31, -0.24, 0.21), (sx * 0.31, -0.24, -0.21), 0.011, 0.011, 4, cap_bottom=False, cap_top=False)
    nodes.append(skids)

    # 6 radial arms at 0, 60, 120, 180, 240, 300 degrees
    # Exact 2.20 m X wingspan: motor radius 0.78 + rotor radius 0.32 = 1.10 m
    arm_len = 0.78
    rotor_radius = 0.32
    arms = MeshNode("ArmsAndMotors")
    for idx in range(6):
        ang = math.radians(idx * 60.0)
        ca, sa = math.cos(ang), math.sin(ang)
        root = (ca * 0.32, 0.020, sa * 0.32)
        tip = (ca * arm_len, 0.056, sa * arm_len)
        arms.add_tapered_arm("chassis_slate", root, tip, 0.074, 0.050, 0.052, 0.038)
        band_p0 = (ca * (arm_len - 0.16), 0.050, sa * (arm_len - 0.16))
        band_p1 = (ca * (arm_len - 0.08), 0.052, sa * (arm_len - 0.08))
        arms.add_oriented_cylinder("accent_amber", band_p0, band_p1, 0.040, 0.038, 6, cap_bottom=False, cap_top=False)
        arms.add_cylinder("metal_pod", 0.070, 0.066, 0.068, 6, (tip[0], 0.074, tip[2]), smooth=True)
        arms.add_cylinder("strobe_amber", 0.028, 0.018, 0.024, 5, (tip[0], 0.024, tip[2]), smooth=True, cap_top=False)
        nodes.append(
            build_rotor_node(
                f"Rotor_{idx}",
                pos=(tip[0], 0.112, tip[2]),
                rotor_radius=rotor_radius,
                hub_radius=0.032,
                blade_width=0.048,
                blade_mat="blade_carbon",
                hub_mat="metal_pod",
                disc_mat="rotor_disc",
                tip_mat="strobe_amber",
                yaw_offset=idx * 0.52,
            )
        )
    nodes.append(arms)

    return nodes, mats


# ---------------------------------------------------------------------------
# 4. HIVE Octagonal Vertiport Landing Pad (8.0 m diameter, y = 0, budget 800)
# ---------------------------------------------------------------------------

def build_hive_landing_pad() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("PadConcrete", "#343D48", metallic=0.06, roughness=0.88),
        "deck_slate": Material("PadDeck", "#1D2632", metallic=0.16, roughness=0.72),
        "marking_white": Material(
            "PadMarking", "#ECF3FA", metallic=0.04, roughness=0.45,
            emissive_hex="#C8DAEE", emissive_strength=0.28,
        ),
        "hazard_amber": Material(
            "PadHazardAmber", "#FFB020", metallic=0.16, roughness=0.36,
            emissive_hex="#FFB020", emissive_strength=0.36,
        ),
        "light_housing": Material("LightHousing", "#323F4F", metallic=0.65, roughness=0.36),
        "light_amber": Material(
            "PerimeterAmberLight", "#FFC94A", metallic=0.06, roughness=0.16,
            emissive_hex="#FFC94A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    pad = MeshNode("VertiportPad")

    # Exact 8.0 m vertex-to-vertex diameter aligned with X/Z axes (radius = 4.00 m)
    # Every stacked horizontal layer is vertically separated by >= 0.055 m to eliminate z-fighting.
    ang_off = 0.0
    # Base slab: y = 0.00 -> 0.16
    pad.add_cylinder(
        "concrete_base", 4.00, 3.88, 0.16, 8,
        center=(0.0, 0.08, 0.0), smooth=False, angle_offset=ang_off,
    )
    # Elevated inner landing deck: y = 0.16 -> 0.26 (top face +0.10 m above base top)
    pad.add_cylinder(
        "deck_slate", 3.48, 3.38, 0.10, 8,
        center=(0.0, 0.21, 0.0), smooth=False, angle_offset=ang_off,
    )
    # Raised amber touchdown ring: y = 0.26 -> 0.32 (top face +0.06 m above deck top)
    pad.add_ring(
        "hazard_amber", 2.62, 2.94, 0.06, 16,
        center=(0.0, 0.29, 0.0), smooth=False,
    )
    # Crisp raised 'H' marking bars: y = 0.26 -> 0.32 (+0.06 m above deck top, non-overlapping)
    pad.add_box("marking_white", (0.44, 0.06, 2.60), (-0.90, 0.29, 0.0))
    pad.add_box("marking_white", (0.44, 0.06, 2.60), (0.90, 0.29, 0.0))
    pad.add_box("marking_white", (1.36, 0.06, 0.44), (0.0, 0.29, 0.0))
    # Forward (+Z) approach chevron tick: y = 0.26 -> 0.33 (+0.07 m above deck top)
    pad.add_box("hazard_amber", (0.96, 0.07, 0.24), (0.0, 0.295, 2.26))

    # 8 perimeter amber marker lights seated cleanly on the concrete apron (y = 0.16)
    light_radius = 3.58
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        lx = math.cos(ang) * light_radius
        lz = math.sin(ang) * light_radius
        pad.add_cylinder("light_housing", 0.18, 0.16, 0.14, 6, (lx, 0.23, lz), smooth=False)
        pad.add_dome("light_amber", 0.115, 0.12, 0.115, segments=6, rings=2, center=(lx, 0.30, lz), smooth=True)

    nodes.append(pad)
    return nodes, mats


# ---------------------------------------------------------------------------
# 5. HIVE RF Relay Tower (18.0 m height, base y = 0, budget 1200 tris)
# ---------------------------------------------------------------------------

def build_hive_relay_tower() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("TowerConcrete", "#28303A", metallic=0.05, roughness=0.90),
        "steel_mast": Material("TowerSteel", "#3A495B", metallic=0.72, roughness=0.38),
        "steel_dark": Material("TowerDarkSteel", "#232F3D", metallic=0.66, roughness=0.44),
        "shelter_wall": Material("EquipmentShelter", "#293747", metallic=0.32, roughness=0.58),
        "antenna_white": Material("AntennaRadome", "#CFD9E3", metallic=0.22, roughness=0.42),
        "accent_amber": Material(
            "TowerAmber", "#F5B84B", metallic=0.18, roughness=0.32,
            emissive_hex="#F5B84B", emissive_strength=0.45,
        ),
        "beacon_red": Material(
            "AviationRedBeacon", "#FF453A", metallic=0.05, roughness=0.16,
            emissive_hex="#FF453A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []

    # Concrete foundation resting strictly at y = 0.0
    base = MeshNode("FoundationAndShelter")
    base.add_box("concrete_base", (4.0, 0.30, 4.0), (0.0, 0.15, 0.0))
    # Equipment shelter box beside tower legs
    base.add_box("shelter_wall", (1.65, 1.95, 1.45), (0.0, 1.275, -1.18))
    base.add_box("steel_dark", (1.75, 0.10, 1.55), (0.0, 2.28, -1.18))  # roof cap
    base.add_box("steel_dark", (0.62, 1.45, 0.06), (-0.30, 1.05, -1.91))  # door panel
    base.add_box("steel_dark", (0.48, 0.50, 0.06), (0.42, 1.55, -1.91))   # louver vent
    base.add_box("accent_amber", (1.68, 0.08, 1.48), (0.0, 2.16, -1.18))  # trim band
    # Cable tray conduit from shelter to mast
    base.add_oriented_box("steel_dark", (0.0, 2.00, -0.50), (0.0, 2.00, 0.10), 0.22, 0.14)
    nodes.append(base)

    # Tapered central monopole mast (y = 0.30 -> 17.55)
    mast = MeshNode("MastStructure")
    mast.add_cylinder("steel_mast", 0.38, 0.10, 17.25, 8, (0.0, 0.30 + 8.625, 0.0), smooth=True)
    # 4 corner lattice legs rising from base to service platform (y = 13.0)
    base_half = 1.05
    top_half = 0.36
    levels = [0.30, 3.60, 6.90, 10.00, 13.00]
    def leg_pos(corner_idx: int, y: float) -> Vec3:
        t = (y - 0.30) / (13.00 - 0.30)
        h = base_half + (top_half - base_half) * t
        sx = -1.0 if corner_idx in (0, 3) else 1.0
        sz = -1.0 if corner_idx in (0, 1) else 1.0
        return (sx * h, y, sz * h)

    for c in range(4):
        mast.add_oriented_cylinder("steel_dark", leg_pos(c, levels[0]), leg_pos(c, levels[-1]), 0.065, 0.042, 4, smooth=False, cap_bottom=False, cap_top=False)

    # Horizontal collar braces and diagonal truss members per bay
    for b in range(len(levels) - 1):
        y0, y1 = levels[b], levels[b + 1]
        for c in range(4):
            nc = (c + 1) % 4
            p00 = leg_pos(c, y0)
            p10 = leg_pos(nc, y0)
            p01 = leg_pos(c, y1)
            p11 = leg_pos(nc, y1)
            mast.add_oriented_cylinder("steel_dark", p01, p11, 0.032, 0.032, 3, smooth=False, cap_bottom=False, cap_top=False)
            # Single alternating diagonal strut keeps triangle budget crisp & low-poly
            if (b + c) % 2 == 0:
                mast.add_oriented_cylinder("steel_mast", p00, p11, 0.024, 0.024, 3, smooth=False, cap_bottom=False, cap_top=False)
            else:
                mast.add_oriented_cylinder("steel_mast", p10, p01, 0.024, 0.024, 3, smooth=False, cap_bottom=False, cap_top=False)

    # Aviation amber marking collar bands on upper mast
    mast.add_cylinder("accent_amber", 0.175, 0.165, 0.65, 8, (0.0, 14.05, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    mast.add_cylinder("accent_amber", 0.145, 0.135, 0.55, 8, (0.0, 16.35, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    nodes.append(mast)

    # Service deck at y = 13.0
    antennas = MeshNode("AntennasAndBeacon")
    antennas.add_cylinder("steel_dark", 1.10, 1.12, 0.14, 8, (0.0, 13.07, 0.0), smooth=False)
    # Perimeter guardrail ring & 4 support posts
    antennas.add_ring("steel_mast", 1.00, 1.07, 0.06, 8, (0.0, 13.85, 0.0), smooth=False)
    for i in range(4):
        ang = math.pi / 4.0 + i * (math.pi / 2.0)
        px, pz = math.cos(ang) * 1.03, math.sin(ang) * 1.03
        antennas.add_oriented_cylinder("steel_mast", (px, 13.14, pz), (px, 13.86, pz), 0.028, 0.028, 4, smooth=False)

    # 3 directional RF sector panel antennas around y = 14.85
    for i in range(3):
        ang = i * (2.0 * math.pi / 3.0)
        dist = 0.68
        ax, az = math.sin(ang) * dist, math.cos(ang) * dist
        antennas.add_box("antenna_white", (0.34, 1.65, 0.14), (ax, 14.85, az), rot_y=ang)
        antennas.add_oriented_box("steel_dark", (0.0, 15.15, 0.0), (ax * 0.9, 15.15, az * 0.9), 0.06, 0.06)
        antennas.add_oriented_box("steel_dark", (0.0, 14.55, 0.0), (ax * 0.9, 14.55, az * 0.9), 0.06, 0.06)

    # 2 microwave parabolic dishes
    antennas.add_dish("antenna_white", "steel_dark", (0.55, 11.45, 0.25), (0.88, 0.0, 0.47), radius=0.68, depth=0.22, segments=10)
    antennas.add_dish("antenna_white", "steel_dark", (-0.42, 16.05, 0.35), (-0.75, 0.05, 0.66), radius=0.46, depth=0.16, segments=8)

    # Slender top lightning finial + red aviation warning strobe (exact top y = 18.00 m)
    antennas.add_cylinder("steel_mast", 0.055, 0.024, 0.34, 6, (0.0, 17.64, 0.0), smooth=True)
    antennas.add_dome("beacon_red", 0.115, 0.115, 0.115, segments=8, rings=3, center=(0.0, 17.885, 0.0), full_sphere=True, smooth=True)
    nodes.append(antennas)

    return nodes, mats


# ---------------------------------------------------------------------------
# 6. HIVE Glass Skyscraper (80.0 m height, base y = 0, budget 1000 tris)
# ---------------------------------------------------------------------------

def build_hive_building_skyscraper() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "podium_stone": Material("SkyPodium", "#242E3B", metallic=0.18, roughness=0.72),
        "glass_blue": Material("SkyGlassBlue", "#17324F", metallic=0.78, roughness=0.16),
        "glass_dark": Material("SkyGlassUpper", "#10243A", metallic=0.82, roughness=0.14),
        "steel_mullion": Material("SkySteelMullion", "#4C627A", metallic=0.76, roughness=0.34),
        "window_glow": Material(
            "SkyWindowGlow", "#8CE0FF", metallic=0.10, roughness=0.20,
            emissive_hex="#68C8FF", emissive_strength=0.68,
        ),
        "window_warm": Material(
            "SkyWindowWarm", "#FFD99B", metallic=0.10, roughness=0.22,
            emissive_hex="#FFCA75", emissive_strength=0.55,
        ),
        "beacon_red": Material(
            "AviationRedBeacon", "#FF453A", metallic=0.05, roughness=0.16,
            emissive_hex="#FF453A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    bldg = MeshNode("SkyscraperTower")

    # Stepped podium resting at y = 0.0
    bldg.add_box("podium_stone", (26.0, 7.5, 26.0), (0.0, 3.75, 0.0))
    bldg.add_box("steel_mullion", (26.8, 0.9, 26.8), (0.0, 7.95, 0.0))
    # Main lobby glowing entrance canopy (+Z)
    bldg.add_box("window_warm", (12.0, 4.2, 0.6), (0.0, 2.3, 13.15))
    bldg.add_box("steel_mullion", (14.0, 0.45, 2.6), (0.0, 4.65, 14.1))

    # Tier 1: main glass shaft y = 8.4 -> 42.0
    bldg.add_box("glass_blue", (20.4, 33.6, 20.4), (0.0, 25.2, 0.0))
    # Mullion horizontal ledges + illuminated floor strips (protruding cleanly)
    for y_band, mat in (
        (13.5, "window_glow"), (19.0, "steel_mullion"), (24.5, "window_warm"),
        (30.0, "steel_mullion"), (35.5, "window_glow"), (41.4, "steel_mullion"),
    ):
        h = 1.15 if mat == "steel_mullion" else 0.85
        pad = 0.65 if mat == "steel_mullion" else 0.35
        bldg.add_box(mat, (20.4 + pad, h, 20.4 + pad), (0.0, y_band, 0.0))
    # Corner structural steel fins
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            bldg.add_box("steel_mullion", (1.2, 33.6, 1.2), (sx * 10.1, 25.2, sz * 10.1))

    # Tier 2: setback shaft y = 42.0 -> 62.0
    bldg.add_box("glass_dark", (15.4, 20.0, 15.4), (0.0, 52.0, 0.0))
    for y_band, mat in (
        (47.0, "window_glow"), (52.0, "steel_mullion"), (57.0, "window_warm"), (61.5, "steel_mullion"),
    ):
        h = 1.0 if mat == "steel_mullion" else 0.8
        pad = 0.6 if mat == "steel_mullion" else 0.32
        bldg.add_box(mat, (15.4 + pad, h, 15.4 + pad), (0.0, y_band, 0.0))

    # Tier 3: crown shaft y = 62.0 -> 70.5
    bldg.add_box("glass_blue", (11.2, 8.5, 11.2), (0.0, 66.25, 0.0))
    bldg.add_box("window_glow", (11.55, 1.1, 11.55), (0.0, 68.5, 0.0))
    bldg.add_box("steel_mullion", (11.8, 0.8, 11.8), (0.0, 70.9, 0.0))

    # Roof penthouse y = 71.3 -> 75.0
    bldg.add_box("podium_stone", (6.8, 3.7, 6.8), (0.0, 73.15, 0.0))
    bldg.add_box("steel_mullion", (7.1, 0.35, 7.1), (0.0, 75.05, 0.0))

    # Antenna mast + red aviation beacon reaching exact y = 80.0 m
    bldg.add_cylinder("steel_mullion", 0.32, 0.12, 4.3, 6, (0.0, 77.35, 0.0), smooth=True)
    bldg.add_dome("beacon_red", 0.28, 0.28, 0.28, segments=8, rings=3, center=(0.0, 79.72, 0.0), full_sphere=True, smooth=True)

    nodes.append(bldg)
    return nodes, mats


# ---------------------------------------------------------------------------
# 7. HIVE Art Deco Setback Tower (65.0 m height, base y = 0, budget 1000 tris)
# ---------------------------------------------------------------------------

def build_hive_building_deco() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "podium_bronze": Material("DecoPodium", "#2B2F36", metallic=0.35, roughness=0.58),
        "limestone": Material("DecoLimestone", "#8A8275", metallic=0.06, roughness=0.78),
        "limestone_dark": Material("DecoLimestoneTrim", "#686258", metallic=0.08, roughness=0.80),
        "glass_recess": Material("DecoWindowGlass", "#1F3042", metallic=0.72, roughness=0.22),
        "brass_trim": Material(
            "DecoBrass", "#CFA656", metallic=0.78, roughness=0.28,
            emissive_hex="#B38939", emissive_strength=0.18,
        ),
        "crown_glow": Material(
            "DecoCrownGlow", "#FFE2A6", metallic=0.10, roughness=0.24,
            emissive_hex="#FFC96B", emissive_strength=0.62,
        ),
    }

    nodes: List[MeshNode] = []
    deco = MeshNode("ArtDecoTower")

    # Dark charcoal-bronze podium y = 0 -> 7.0
    deco.add_box("podium_bronze", (24.0, 7.0, 24.0), (0.0, 3.5, 0.0))
    deco.add_box("brass_trim", (24.6, 0.55, 24.6), (0.0, 7.25, 0.0))
    deco.add_box("crown_glow", (10.0, 3.8, 0.5), (0.0, 2.2, 12.15))

    # Tier 1: warm limestone shaft y = 7.5 -> 33.0
    deco.add_box("glass_recess", (19.0, 25.5, 19.0), (0.0, 20.25, 0.0))
    # Corner chamfered limestone pilasters
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            deco.add_box("limestone", (3.2, 25.8, 3.2), (sx * 8.6, 20.4, sz * 8.6))
    # Vertical Art Deco window ribs on all 4 facades
    for offset in (-4.2, 0.0, 4.2):
        deco.add_box("limestone", (1.25, 25.5, 0.75), (offset, 20.25, 9.7))
        deco.add_box("limestone", (1.25, 25.5, 0.75), (offset, 20.25, -9.7))
        deco.add_box("limestone", (0.75, 25.5, 1.25), (9.7, 20.25, offset))
        deco.add_box("limestone", (0.75, 25.5, 1.25), (-9.7, 20.25, offset))
    deco.add_box("limestone_dark", (20.8, 1.1, 20.8), (0.0, 33.55, 0.0))
    deco.add_box("brass_trim", (21.2, 0.4, 21.2), (0.0, 34.3, 0.0))

    # Tier 2: setback shaft y = 34.5 -> 49.0
    deco.add_box("glass_recess", (14.2, 14.5, 14.2), (0.0, 41.75, 0.0))
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            deco.add_box("limestone", (2.6, 14.7, 2.6), (sx * 6.3, 41.85, sz * 6.3))
    for offset in (-2.4, 2.4):
        deco.add_box("limestone", (1.05, 14.5, 0.65), (offset, 41.75, 7.25))
        deco.add_box("limestone", (1.05, 14.5, 0.65), (offset, 41.75, -7.25))
        deco.add_box("limestone", (0.65, 14.5, 1.05), (7.25, 41.75, offset))
        deco.add_box("limestone", (0.65, 14.5, 1.05), (-7.25, 41.75, offset))
    deco.add_box("limestone_dark", (15.6, 1.0, 15.6), (0.0, 49.5, 0.0))

    # Tier 3: illuminated Art Deco crown drum y = 50.0 -> 54.5
    deco.add_box("limestone", (10.2, 4.5, 10.2), (0.0, 52.25, 0.0))
    deco.add_box("crown_glow", (10.55, 1.2, 10.55), (0.0, 53.0, 0.0))

    # Stepped pyramid crown y = 54.5 -> 59.8
    deco.add_cylinder("limestone_dark", 6.2, 3.6, 2.6, 4, (0.0, 55.8, 0.0), smooth=False, angle_offset=math.pi / 4.0)
    deco.add_cylinder("brass_trim", 3.6, 1.15, 2.7, 4, (0.0, 58.45, 0.0), smooth=False, angle_offset=math.pi / 4.0)

    # Art Deco spire + warm finial reaching exact y = 65.0 m
    deco.add_cylinder("brass_trim", 0.52, 0.14, 4.7, 6, (0.0, 62.15, 0.0), smooth=True)
    deco.add_dome("crown_glow", 0.30, 0.30, 0.30, segments=6, rings=2, center=(0.0, 64.7, 0.0), full_sphere=True, smooth=True)

    nodes.append(deco)
    return nodes, mats


# ---------------------------------------------------------------------------
# 8. HIVE Commercial Helipad Mid-Rise (40.0 m height, y = 0, budget 1000 tris)
# ---------------------------------------------------------------------------

def build_hive_building_helipad() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_body": Material("HeliTowerConcrete", "#56616D", metallic=0.10, roughness=0.78),
        "concrete_dark": Material("HeliTowerDark", "#2E3742", metallic=0.18, roughness=0.72),
        "glass_band": Material("HeliTowerGlass", "#182E45", metallic=0.78, roughness=0.18),
        "deck_asphalt": Material("HeliDeckSlate", "#1B232D", metallic=0.12, roughness=0.80),
        "rim_yellow": Material(
            "HeliRimYellow", "#FFC42E", metallic=0.12, roughness=0.36,
            emissive_hex="#FFC42E", emissive_strength=0.45,
        ),
        "marking_white": Material(
            "HeliHWhite", "#F2F6FA", metallic=0.05, roughness=0.42,
            emissive_hex="#D6E4F2", emissive_strength=0.28,
        ),
        "beacon_green": Material(
            "HeliGreenLight", "#3FE698", metallic=0.08, roughness=0.18,
            emissive_hex="#3FE698", emissive_strength=0.95,
        ),
    }

    nodes: List[MeshNode] = []
    bldg = MeshNode("HelipadBuilding")

    # Podium y = 0 -> 5.0
    bldg.add_box("concrete_dark", (28.0, 5.0, 28.0), (0.0, 2.5, 0.0))
    # Main tower shaft y = 5.0 -> 35.8
    bldg.add_box("concrete_body", (24.0, 30.8, 24.0), (0.0, 20.4, 0.0))
    # Dark glazed horizontal ribbon bands protruding slightly for crisp shadow relief
    for y_win in (9.0, 14.0, 19.0, 24.0, 29.0, 33.6):
        bldg.add_box("glass_band", (24.45, 2.25, 24.45), (0.0, y_win, 0.0))
    # Corner concrete pilasters
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            bldg.add_box("concrete_dark", (2.2, 31.2, 2.2), (sx * 11.4, 20.6, sz * 11.4))

    # Roof parapet deck slab: y = 35.8 -> 36.8
    bldg.add_box("concrete_dark", (25.2, 1.0, 25.2), (0.0, 36.3, 0.0))

    # Elevated octagonal rooftop helipad pedestal & deck: y = 36.8 -> 37.8 (top 37.8)
    bldg.add_cylinder("concrete_dark", 9.6, 9.2, 0.6, 8, (0.0, 37.1, 0.0), smooth=False)
    bldg.add_cylinder("deck_asphalt", 8.8, 8.6, 0.4, 8, (0.0, 37.6, 0.0), smooth=False)

    # Yellow rim ring: y = 37.8 -> 38.02 (top face +0.22 m above deck, well over 0.08 m separation!)
    bldg.add_ring("rim_yellow", 6.4, 7.25, 0.22, 16, (0.0, 37.91, 0.0), smooth=False)

    # Crisp raised 'H' bars: y = 37.8 -> 38.04 (+0.24 m above deck top, non-overlapping)
    bldg.add_box("marking_white", (1.15, 0.24, 6.8), (-2.35, 37.92, 0.0))
    bldg.add_box("marking_white", (1.15, 0.24, 6.8), (2.35, 37.92, 0.0))
    bldg.add_box("marking_white", (3.55, 0.24, 1.15), (0.0, 37.92, 0.0))

    # 8 perimeter green heliport lights seated at deck edge
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0 + math.pi / 8.0
        lx, lz = math.cos(ang) * 7.8, math.sin(ang) * 7.8
        bldg.add_cylinder("concrete_dark", 0.36, 0.30, 0.28, 6, (lx, 37.94, lz), smooth=False)
        bldg.add_dome("beacon_green", 0.24, 0.26, 0.24, segments=6, rings=2, center=(lx, 38.08, lz), smooth=True)

    # Small corner stair/elevator penthouse reaching exact y = 40.0 m (clear of helipad circle)
    bldg.add_box("concrete_body", (4.0, 3.0, 4.0), (-9.6, 38.3, -9.6))
    bldg.add_box("concrete_dark", (4.3, 0.2, 4.3), (-9.6, 39.9, -9.6))

    nodes.append(bldg)
    return nodes, mats


# ---------------------------------------------------------------------------
# 9. HIVE Glass Rotunda Tower (55.0 m height, base y = 0, budget 1200 tris)
# ---------------------------------------------------------------------------

def build_hive_building_rotunda() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "podium_stone": Material("RotundaPodium", "#394452", metallic=0.14, roughness=0.76),
        "glass_teal": Material("RotundaGlass", "#1C455C", metallic=0.78, roughness=0.16),
        "glass_dome": Material("RotundaDomeGlass", "#3B7A96", metallic=0.72, roughness=0.14),
        "steel_ring": Material("RotundaSteel", "#8FA2B5", metallic=0.78, roughness=0.30),
        "obs_glow": Material(
            "RotundaObsGlow", "#9CEAFF", metallic=0.10, roughness=0.18,
            emissive_hex="#64D6FF", emissive_strength=0.72,
        ),
        "beacon_cyan": Material(
            "RotundaBeacon", "#66E3FF", metallic=0.05, roughness=0.16,
            emissive_hex="#66E3FF", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    rot = MeshNode("RotundaTower")

    # Cylindrical podium base y = 0 -> 6.0
    rot.add_cylinder("podium_stone", 12.2, 11.6, 6.0, 12, (0.0, 3.0, 0.0), smooth=False)
    rot.add_cylinder("steel_ring", 12.0, 12.0, 0.7, 12, (0.0, 6.35, 0.0), smooth=False)

    # Fluted glass shaft y = 6.7 -> 35.5
    rot.add_cylinder("glass_teal", 9.0, 8.3, 28.8, 12, (0.0, 21.1, 0.0), smooth=True)
    # Horizontal brushed-steel floor rings
    for y_r, r_r in ((12.5, 9.15), (18.5, 9.0), (24.5, 8.85), (30.5, 8.7)):
        rot.add_ring("steel_ring", r_r - 0.65, r_r, 0.65, 12, (0.0, y_r, 0.0), smooth=True)

    # Cantilevered observation ring deck y = 35.5 -> 39.8
    rot.add_cylinder("podium_stone", 8.5, 10.6, 1.5, 12, (0.0, 36.25, 0.0), smooth=False)
    rot.add_cylinder("obs_glow", 10.45, 10.45, 1.9, 12, (0.0, 37.95, 0.0), smooth=True)
    rot.add_cylinder("steel_ring", 10.9, 10.6, 0.9, 12, (0.0, 39.35, 0.0), smooth=False)

    # Upper mechanical drum y = 39.8 -> 44.5
    rot.add_cylinder("glass_teal", 7.4, 7.1, 4.7, 12, (0.0, 42.15, 0.0), smooth=True)
    rot.add_ring("steel_ring", 6.9, 7.55, 0.75, 12, (0.0, 44.5, 0.0), smooth=True)

    # Ribbed glass-and-steel dome crown y = 44.5 -> 50.8
    rot.add_dome("glass_dome", 7.1, 6.3, 7.1, segments=12, rings=4, center=(0.0, 44.5, 0.0), smooth=True, cap_bottom=False)
    rot.add_ring("steel_ring", 3.9, 4.4, 0.45, 12, (0.0, 48.9, 0.0), smooth=True)

    # Slender finial spire + beacon reaching exact y = 55.0 m
    rot.add_cylinder("steel_ring", 0.42, 0.14, 3.9, 6, (0.0, 52.55, 0.0), smooth=True)
    rot.add_dome("beacon_cyan", 0.28, 0.28, 0.28, segments=8, rings=3, center=(0.0, 54.72, 0.0), full_sphere=True, smooth=True)

    nodes.append(rot)
    return nodes, mats


# ---------------------------------------------------------------------------
# 10. HIVE Deciduous Tree (7.5 m height, base y = 0, budget 600 tris)
# ---------------------------------------------------------------------------

def build_hive_tree_deciduous() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "bark": Material("TreeBark", "#5A402E", metallic=0.0, roughness=0.92),
        "leaf_deep": Material("CanopyDeepGreen", "#2D5F2B", metallic=0.0, roughness=0.80),
        "leaf_mid": Material("CanopyMidGreen", "#3F8036", metallic=0.0, roughness=0.76),
        "leaf_sun": Material("CanopySunGreen", "#5CA342", metallic=0.0, roughness=0.72),
    }

    nodes: List[MeshNode] = []
    tree = MeshNode("DeciduousTree")

    # Root flare + gently tapered organic trunk grounded at y = 0.0
    tree.add_cylinder("bark", 0.46, 0.28, 0.85, 6, (0.0, 0.425, 0.0), smooth=False)
    tree.add_oriented_cylinder("bark", (0.0, 0.80, 0.0), (0.14, 2.75, 0.08), 0.28, 0.19, 6, smooth=False)
    tree.add_oriented_cylinder("bark", (0.14, 2.70, 0.08), (-0.06, 4.15, -0.05), 0.19, 0.12, 6, smooth=False)
    # 2 diverging primary branches
    tree.add_oriented_cylinder("bark", (0.08, 2.55, 0.04), (-1.15, 4.05, 0.65), 0.12, 0.06, 5, smooth=False)
    tree.add_oriented_cylinder("bark", (0.10, 2.85, 0.06), (1.18, 4.30, -0.58), 0.11, 0.055, 5, smooth=False)

    # Layered multi-hue low-poly foliage canopy clusters (max height exact y = 7.50 m)
    clusters = [
        ("leaf_deep", (-1.15, 4.35, 0.65), 1.48, 1.18, 1.42),
        ("leaf_deep", (1.20, 4.55, -0.55), 1.42, 1.12, 1.38),
        ("leaf_mid", (0.12, 4.85, 0.92), 1.52, 1.24, 1.35),
        ("leaf_mid", (-0.42, 5.05, -0.88), 1.45, 1.18, 1.36),
        ("leaf_mid", (0.95, 5.35, 0.52), 1.18, 1.02, 1.16),
        ("leaf_sun", (0.02, 6.08, 0.05), 1.62, 1.42, 1.58),  # top = 6.08 + 1.42 = 7.50 m
    ]
    for mat_name, center, rx, ry, rz in clusters:
        tree.add_dome(mat_name, rx, ry, rz, segments=7, rings=3, center=center, full_sphere=True, smooth=False)

    nodes.append(tree)
    return nodes, mats


# ---------------------------------------------------------------------------
# 11. HIVE Conifer Pine Tree (12.0 m height, base y = 0, budget 500 tris)
# ---------------------------------------------------------------------------

def build_hive_tree_conifer() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "bark": Material("PineBark", "#4E3828", metallic=0.0, roughness=0.94),
        "pine_dark": Material("PineFoliageDark", "#1D442B", metallic=0.0, roughness=0.84),
        "pine_mid": Material("PineFoliageMid", "#275A37", metallic=0.0, roughness=0.80),
        "pine_tip": Material("PineFoliageTip", "#357344", metallic=0.0, roughness=0.76),
    }

    nodes: List[MeshNode] = []
    pine = MeshNode("ConiferTree")

    # Root flare & straight alpine trunk grounded at y = 0.0
    pine.add_cylinder("bark", 0.48, 0.30, 0.90, 6, (0.0, 0.45, 0.0), smooth=False)
    pine.add_cylinder("bark", 0.30, 0.14, 3.20, 6, (0.0, 2.45, 0.0), smooth=False)

    # 3 overlapping tiered deep-pine foliage cones reaching exact tip y = 12.0 m
    pine.add_cylinder("pine_dark", 3.15, 0.45, 4.40, 8, (0.0, 4.60, 0.0), smooth=False, angle_offset=0.0)
    pine.add_cylinder("pine_mid", 2.45, 0.32, 4.00, 8, (0.0, 7.20, 0.0), smooth=False, angle_offset=math.pi / 8.0)
    pine.add_cylinder("pine_tip", 1.72, 0.0, 4.00, 8, (0.0, 10.00, 0.0), smooth=False, angle_offset=0.0)

    nodes.append(pine)
    return nodes, mats


# ---------------------------------------------------------------------------
# 12. HIVE Grass Tuft (0.7 m height, base y = 0, budget 200 tris)
# ---------------------------------------------------------------------------

def build_hive_grass_tuft() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "grass_base": Material("GrassDeepGreen", "#43A83E", metallic=0.0, roughness=0.72),
        "grass_mid": Material("GrassMeadowGreen", "#72D64A", metallic=0.0, roughness=0.66),
        "grass_tip": Material("GrassSunlitTip", "#B4F25E", metallic=0.0, roughness=0.58),
    }

    nodes: List[MeshNode] = []
    tuft = MeshNode("GrassTuft")

    # 10 splayed tapered 3-sided blade wedges ideal for THREE.InstancedMesh (ultra-low poly)
    blades = [
        # (yaw_deg, radial_offset, height, lean_out, base_w, mat)
        (0,   0.04, 0.70, 0.14, 0.070, "grass_tip"),
        (38,  0.07, 0.62, 0.22, 0.068, "grass_mid"),
        (76,  0.05, 0.54, 0.19, 0.064, "grass_base"),
        (114, 0.08, 0.66, 0.24, 0.068, "grass_tip"),
        (152, 0.06, 0.56, 0.20, 0.066, "grass_mid"),
        (190, 0.08, 0.64, 0.25, 0.068, "grass_mid"),
        (228, 0.05, 0.50, 0.18, 0.062, "grass_base"),
        (264, 0.07, 0.68, 0.21, 0.070, "grass_tip"),
        (300, 0.06, 0.58, 0.23, 0.066, "grass_mid"),
        (332, 0.08, 0.46, 0.26, 0.060, "grass_base"),
    ]
    for yaw_deg, r_off, height, lean, base_w, mat_name in blades:
        ang = math.radians(yaw_deg)
        ca, sa = math.cos(ang), math.sin(ang)
        p0 = (ca * r_off, 0.0, sa * r_off)
        p1 = (ca * (r_off + lean), height, sa * (r_off + lean))
        # Tapered flat-ish blade with valid closed volume & outward unit normals
        tuft.add_tapered_arm(mat_name, p0, p1, base_w, 0.018, 0.008, 0.006)

    nodes.append(tuft)
    return nodes, mats


# ---------------------------------------------------------------------------
# 13. HIVE Street Lamp (5.5 m height, base y = 0, budget 400 tris)
# ---------------------------------------------------------------------------

def build_hive_street_lamp() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "cast_iron": Material("LampCastIron", "#1E252D", metallic=0.72, roughness=0.40),
        "iron_trim": Material("LampTrim", "#333E4A", metallic=0.78, roughness=0.34),
        "bulb_warm": Material(
            "LampWarmBulb", "#FFE1A0", metallic=0.05, roughness=0.14,
            emissive_hex="#FFD178", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    lamp = MeshNode("StreetLamp")

    # Stepped cast-iron plinth grounded at y = 0.0
    lamp.add_cylinder("cast_iron", 0.26, 0.22, 0.22, 6, (0.0, 0.11, 0.0), smooth=False)
    lamp.add_cylinder("iron_trim", 0.18, 0.13, 0.48, 6, (0.0, 0.46, 0.0), smooth=False)
    # Tapered vertical shaft y = 0.70 -> 4.75
    lamp.add_cylinder("cast_iron", 0.095, 0.058, 4.05, 8, (0.0, 2.725, 0.0), smooth=True)
    lamp.add_ring("iron_trim", 0.052, 0.088, 0.08, 8, (0.0, 4.74, 0.0), smooth=True)

    # Graceful segmented curved arm extending forward (+Z) to z = 1.25
    lamp.add_oriented_cylinder("cast_iron", (0.0, 4.72, 0.0), (0.0, 5.18, 0.36), 0.052, 0.044, 6, smooth=True)
    lamp.add_oriented_cylinder("cast_iron", (0.0, 5.18, 0.36), (0.0, 5.38, 0.85), 0.044, 0.036, 6, smooth=True)
    lamp.add_oriented_cylinder("cast_iron", (0.0, 5.38, 0.85), (0.0, 5.36, 1.24), 0.036, 0.032, 6, smooth=True)

    # Sleek fixture hood reaching exact top y = 5.50 m
    lamp.add_box("cast_iron", (0.34, 0.12, 0.62), (0.0, 5.44, 1.28))
    lamp.add_box("iron_trim", (0.28, 0.05, 0.56), (0.0, 5.355, 1.28))
    # Warm emissive diffuser bulb underside
    lamp.add_box("bulb_warm", (0.22, 0.06, 0.46), (0.0, 5.30, 1.28))

    nodes.append(lamp)
    return nodes, mats


# ---------------------------------------------------------------------------
# 14. HIVE Park Fountain (18.0 m wingspan, base y = 0, budget 900 tris)
# ---------------------------------------------------------------------------

def build_hive_park_fountain() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "stone_light": Material("FountainLimestone", "#9BA0A6", metallic=0.04, roughness=0.80),
        "stone_dark": Material("FountainGranite", "#5A626B", metallic=0.08, roughness=0.76),
        "water_surface": Material(
            "FountainWater", "#27A8D8", metallic=0.22, roughness=0.10,
            emissive_hex="#1E8BB5", emissive_strength=0.35,
        ),
        "spout_glow": Material(
            "FountainCyanSpout", "#7CEEFF", metallic=0.05, roughness=0.12,
            emissive_hex="#5CE4FF", emissive_strength=0.95,
        ),
    }

    nodes: List[MeshNode] = []
    ftn = MeshNode("ParkFountain")

    # Exact 18.0 m vertex-to-vertex octagonal stone apron (r = 9.0 m), grounded at y = 0.0
    ftn.add_cylinder("stone_dark", 9.00, 8.85, 0.24, 8, (0.0, 0.12, 0.0), smooth=False)
    # Basin floor: y = 0.24 -> 0.42 (top face = 0.42)
    ftn.add_cylinder("stone_dark", 7.35, 7.35, 0.18, 8, (0.0, 0.33, 0.0), smooth=False)
    # Raised water surface: y = 0.42 -> 0.82 (top face = 0.82, +0.40 m above floor, -0.26 m below rim top!)
    ftn.add_cylinder("water_surface", 6.85, 6.85, 0.40, 8, (0.0, 0.62, 0.0), smooth=True)
    # Octagonal basin curb wall: y = 0.24 -> 1.08 (top face = 1.08, +0.26 m above water!)
    ftn.add_ring("stone_light", 6.65, 7.60, 0.84, 8, (0.0, 0.66, 0.0), smooth=False)
    # Coping cap ledge: y = 1.08 -> 1.24 (+0.16 m above wall top)
    ftn.add_ring("stone_light", 6.50, 7.80, 0.16, 8, (0.0, 1.16, 0.0), smooth=False)

    # Central tiered stone plinth rising cleanly out of water
    ftn.add_cylinder("stone_dark", 2.35, 2.05, 0.90, 8, (0.0, 1.27, 0.0), smooth=False)
    ftn.add_cylinder("stone_light", 1.20, 0.92, 1.35, 8, (0.0, 2.395, 0.0), smooth=False)
    # Upper catch bowl rim & elevated water disc (>= 0.16 m separated!)
    ftn.add_cylinder("stone_light", 2.85, 3.05, 0.32, 8, (0.0, 3.06, 0.0), smooth=False)
    ftn.add_cylinder("water_surface", 2.48, 2.48, 0.18, 8, (0.0, 3.31, 0.0), smooth=True)
    ftn.add_ring("stone_light", 2.40, 3.12, 0.38, 8, (0.0, 3.41, 0.0), smooth=False)

    # Central finial nozzle + glowing cyan vertical plume
    ftn.add_cylinder("stone_dark", 0.56, 0.34, 0.82, 8, (0.0, 3.80, 0.0), smooth=True)
    ftn.add_cylinder("spout_glow", 0.22, 0.08, 1.95, 8, (0.0, 5.18, 0.0), smooth=True)
    ftn.add_dome("spout_glow", 0.34, 0.42, 0.34, segments=8, rings=2, center=(0.0, 6.08, 0.0), full_sphere=True, smooth=True)

    # 4 glowing cyan water jet arcs radiating toward the main basin
    for i in range(4):
        ang = i * (math.pi * 0.5) + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        p0 = (ca * 0.65, 3.70, sa * 0.65)
        pm = (ca * 2.40, 4.10, sa * 2.40)
        p1 = (ca * 4.45, 0.86, sa * 4.45)
        ftn.add_oriented_cylinder("spout_glow", p0, pm, 0.09, 0.11, 5, smooth=True)
        ftn.add_oriented_cylinder("spout_glow", pm, p1, 0.11, 0.07, 5, smooth=True)

    nodes.append(ftn)
    return nodes, mats


# ---------------------------------------------------------------------------
# 15. HIVE Granite Boulder Cluster (4.0 m wingspan, y = 0, budget 400 tris)
# ---------------------------------------------------------------------------

def build_hive_rock_boulder() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "granite_mid": Material("GraniteMid", "#6C737A", metallic=0.04, roughness=0.92),
        "granite_dark": Material("GraniteDark", "#4E555C", metallic=0.04, roughness=0.95),
        "moss_accent": Material("GraniteLichen", "#53634B", metallic=0.0, roughness=0.94),
    }

    def add_boulder(node: MeshNode, mat: str, center_xz: Vec2, rx: float, ry: float, rz: float, seed: float) -> None:
        segs, rings = 7, 3
        cx, cz = center_xz
        pr = node.prim(mat)
        # Displace upper rings deterministically; bottom ring rests strictly at y = 0.0
        grid: List[List[Vec3]] = []
        for r in range(rings + 1):
            t = r / rings
            phi = t * (math.pi * 0.48)
            cp, sp = math.cos(phi), math.sin(phi)
            row: List[Vec3] = []
            for s in range(segs):
                theta = (2.0 * math.pi * s) / segs
                wobble = 1.0 + 0.16 * math.sin(theta * 3.0 + seed) * (1.0 - 0.5 * t) + 0.10 * math.cos(theta * 2.0 - seed * 1.7)
                px = cx + rx * cp * math.cos(theta) * wobble
                pz = cz + rz * cp * math.sin(theta) * wobble
                py = 0.0 if r == 0 else ry * sp * (0.94 + 0.12 * math.sin(theta * 2.0 + seed))
                row.append((px, py, pz))
            grid.append(row)
        apex = (cx + 0.06 * rx * math.cos(seed), ry * 1.04, cz + 0.06 * rz * math.sin(seed))

        for r in range(rings):
            for s in range(segs):
                ns = (s + 1) % segs
                p0, p1 = grid[r][s], grid[r][ns]
                p2, p3 = grid[r + 1][ns], grid[r + 1][s]
                mid = v_scale(v_add(v_add(p0, p1), v_add(p2, p3)), 0.25)
                hint = v_norm((mid[0] - cx, max(0.15, mid[1]), mid[2] - cz))
                pr.add_quad_flat(p0, p1, p2, p3, hint)
        for s in range(segs):
            ns = (s + 1) % segs
            pr.add_tri_flat(grid[rings][s], grid[rings][ns], apex, (0.0, 1.0, 0.0))

        # Flat grounded bottom cap at y = 0.0
        dn = (0.0, -1.0, 0.0)
        cb = pr.add_vertex((cx, 0.0, cz), dn)
        bv = [pr.add_vertex(p, dn) for p in grid[0]]
        for s in range(segs):
            ns = (s + 1) % segs
            pr.add_tri(cb, bv[ns], bv[s], check_winding=True)

    nodes: List[MeshNode] = []
    rock = MeshNode("BoulderCluster")
    # Cluster calibrated to ~4.0 m max horizontal span
    add_boulder(rock, "granite_mid", (-0.35, -0.15), 1.32, 1.55, 1.15, 0.4)
    add_boulder(rock, "granite_dark", (1.05, 0.42), 0.85, 0.96, 0.78, 1.9)
    add_boulder(rock, "moss_accent", (-0.95, 0.88), 0.66, 0.58, 0.62, 3.2)
    add_boulder(rock, "granite_dark", (0.28, -1.05), 0.52, 0.48, 0.48, 4.7)

    nodes.append(rock)
    return nodes, mats


# ---------------------------------------------------------------------------
# 16. HIVE Jagged Alpine Mountain Peak (60.0 m height, y = 0, budget 900)
# ---------------------------------------------------------------------------

def build_hive_mountain_peak() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "rock_base": Material("AlpineSlate", "#434A52", metallic=0.04, roughness=0.94),
        "rock_crag": Material("AlpineGranite", "#5E666F", metallic=0.04, roughness=0.90),
        "snow_cap": Material("AlpineSnow", "#E6EEF5", metallic=0.02, roughness=0.68),
    }

    nodes: List[MeshNode] = []
    mtn = MeshNode("MountainPeak")

    segs = 12
    # Rings: (y, radius, wobble_amp, phase)
    tiers = [
        (0.0,  36.0, 0.14, 0.2),
        (16.0, 26.0, 0.18, 0.8),
        (33.0, 15.8, 0.20, 1.4),
        (45.5,  8.6, 0.17, 2.0),
    ]
    rings: List[List[Vec3]] = []
    for y, r, amp, ph in tiers:
        row: List[Vec3] = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            mod = 1.0 + amp * math.sin(ang * 3.0 + ph) + (amp * 0.55) * math.cos(ang * 5.0 - ph)
            py = y if y == 0.0 else y + 1.8 * math.sin(ang * 2.0 + ph)
            row.append((r * mod * math.cos(ang), py, r * mod * math.sin(ang)))
        rings.append(row)
    peak = (1.2, 60.0, -0.8)  # exact top y = 60.0 m

    # Skirt -> mid rock -> upper crag -> crisp snow cap
    tier_mats = ["rock_base", "rock_crag", "snow_cap"]
    for t in range(len(rings) - 1):
        pr = mtn.prim(tier_mats[t])
        for s in range(segs):
            ns = (s + 1) % segs
            p0, p1 = rings[t][s], rings[t][ns]
            p2, p3 = rings[t + 1][ns], rings[t + 1][s]
            mid = v_scale(v_add(v_add(p0, p1), v_add(p2, p3)), 0.25)
            hint = v_norm((mid[0], 18.0, mid[2]))
            pr.add_quad_flat(p0, p1, p2, p3, hint)

    # Summit snow pyramid
    pr_snow = mtn.prim("snow_cap")
    for s in range(segs):
        ns = (s + 1) % segs
        p0, p1 = rings[-1][s], rings[-1][ns]
        mid = v_scale(v_add(p0, p1), 0.5)
        hint = v_norm((mid[0], 12.0, mid[2]))
        pr_snow.add_tri_flat(p0, p1, peak, hint)

    # Bottom cap at y = 0.0
    pr_base = mtn.prim("rock_base")
    dn = (0.0, -1.0, 0.0)
    cb = pr_base.add_vertex((0.0, 0.0, 0.0), dn)
    bv = [pr_base.add_vertex(p, dn) for p in rings[0]]
    for s in range(segs):
        ns = (s + 1) % segs
        pr_base.add_tri(cb, bv[ns], bv[s], check_winding=True)

    # Secondary rocky shoulder crag for natural asymmetric alpine silhouette
    mtn.add_cylinder("rock_base", 16.5, 4.5, 22.0, 7, (-18.5, 11.0, 9.5), smooth=False, angle_offset=0.4)
    mtn.add_cylinder("rock_crag", 4.8, 0.0, 12.0, 7, (-18.5, 28.0, 9.5), smooth=False, angle_offset=0.4)

    nodes.append(mtn)
    return nodes, mats


# ---------------------------------------------------------------------------
# 17. HIVE Industrial Storage Tank (20.0 m height, y = 0, budget 800 tris)
# ---------------------------------------------------------------------------

def build_hive_industrial_tank() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_bund": Material("TankConcrete", "#484F57", metallic=0.05, roughness=0.90),
        "steel_shell": Material("TankSteel", "#B8C2CC", metallic=0.68, roughness=0.38),
        "steel_dark": Material("TankDarkSteel", "#3B4754", metallic=0.72, roughness=0.42),
        "safety_amber": Material(
            "TankSafetyBand", "#F5A623", metallic=0.22, roughness=0.38,
            emissive_hex="#D98A14", emissive_strength=0.18,
        ),
        "beacon_red": Material(
            "TankBeaconRed", "#FF453A", metallic=0.05, roughness=0.16,
            emissive_hex="#FF453A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    tank = MeshNode("IndustrialTank")

    # Foundation pad & containment bund ring grounded at y = 0.0
    tank.add_cylinder("concrete_bund", 11.8, 11.6, 0.50, 12, (0.0, 0.25, 0.0), smooth=False)
    tank.add_ring("concrete_bund", 10.6, 11.5, 1.50, 12, (0.0, 1.25, 0.0), smooth=False)

    # Cylindrical bulk steel tank body y = 0.5 -> 14.5
    tank.add_cylinder("steel_shell", 9.0, 9.0, 14.0, 12, (0.0, 7.5, 0.0), smooth=True)
    # Structural stiffening rings & hazard identification band
    tank.add_ring("steel_dark", 8.85, 9.25, 0.36, 12, (0.0, 5.2, 0.0), smooth=True)
    tank.add_ring("safety_amber", 8.95, 9.18, 0.90, 12, (0.0, 10.6, 0.0), smooth=True)
    tank.add_ring("steel_dark", 8.85, 9.35, 0.45, 12, (0.0, 14.3, 0.0), smooth=True)

    # Conical roof y = 14.5 -> 18.6
    tank.add_cylinder("steel_shell", 9.2, 0.65, 4.1, 12, (0.0, 16.55, 0.0), smooth=False)
    # Top manway hatch & safety vent mast + red beacon (exact top y = 20.0 m)
    tank.add_cylinder("steel_dark", 1.15, 1.10, 0.55, 8, (0.0, 18.75, 0.0), smooth=False)
    tank.add_cylinder("steel_dark", 0.14, 0.10, 0.72, 6, (0.0, 19.35, 0.0), smooth=True)
    tank.add_dome("beacon_red", 0.22, 0.22, 0.22, segments=6, rings=2, center=(0.0, 19.78, 0.0), full_sphere=True, smooth=True)

    # External vertical access riser & transfer pipe
    tank.add_oriented_cylinder("steel_dark", (9.45, 0.5, 0.0), (9.45, 14.6, 0.0), 0.32, 0.32, 6, smooth=False)
    tank.add_box("safety_amber", (0.75, 14.0, 0.18), (9.45, 7.5, 0.45))

    nodes.append(tank)
    return nodes, mats


# ---------------------------------------------------------------------------
# 18. HIVE Wind Turbine (125.0 m height, base y = 0, budget 1000 tris)
# ---------------------------------------------------------------------------

def build_hive_wind_turbine() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("TurbineBase", "#4A525C", metallic=0.06, roughness=0.88),
        "collar_yellow": Material(
            "TurbineYellow", "#FFC414", metallic=0.20, roughness=0.34,
            emissive_hex="#D9A30B", emissive_strength=0.16,
        ),
        "tower_white": Material("TurbineWhite", "#E8EEF3", metallic=0.26, roughness=0.32),
        "hub_grey": Material("TurbineHub", "#C6D0DA", metallic=0.44, roughness=0.36),
        "blade_tip": Material("TurbineBladeTip", "#E33B2F", metallic=0.15, roughness=0.38),
        "beacon_red": Material(
            "TurbineRedBeacon", "#FF3B30", metallic=0.05, roughness=0.16,
            emissive_hex="#FF3B30", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    turb = MeshNode("WindTurbine")

    # Foundation pad grounded at y = 0.0
    turb.add_cylinder("concrete_base", 7.8, 7.2, 2.2, 12, (0.0, 1.1, 0.0), smooth=False)
    # Iconic yellow transition collar y = 2.2 -> 14.2
    turb.add_cylinder("collar_yellow", 4.4, 3.9, 12.0, 12, (0.0, 8.2, 0.0), smooth=True)
    # Tapered off-white tubular tower y = 14.2 -> 83.2
    turb.add_cylinder("tower_white", 3.85, 2.05, 69.0, 12, (0.0, 48.7, 0.0), smooth=True)

    # Nacelle housing centered around y = 85.0
    hub_y = 85.0
    turb.add_box("tower_white", (4.6, 4.4, 12.4), (0.0, hub_y, -1.6))
    turb.add_box("hub_grey", (4.2, 1.0, 4.2), (0.0, hub_y + 2.5, -5.2))
    # Red aviation warning beacon atop nacelle
    turb.add_cylinder("hub_grey", 0.25, 0.20, 1.2, 6, (0.0, hub_y + 3.4, -5.2), smooth=True)
    turb.add_dome("beacon_red", 0.55, 0.55, 0.55, segments=8, rings=3, center=(0.0, hub_y + 4.3, -5.2), full_sphere=True, smooth=True)

    # Forward spinner nose cone hub (+Z)
    hub_z = 5.4
    turb.add_oriented_cylinder("hub_grey", (0.0, hub_y, 4.2), (0.0, hub_y, hub_z + 4.4), 2.35, 0.35, 10, smooth=True)

    # 3 aerodynamic tapered blades (40.0 m radius -> blade 0 straight up reaches exact y = 125.0 m!)
    blade_len = 40.0
    for idx in range(3):
        ang = math.radians(idx * 120.0)
        # Rotate vertical blade points around +Z hub axis
        def bz(pt: Vec3) -> Vec3:
            rp = rotate_z(pt, ang)
            return (rp[0], hub_y + rp[1], hub_z + rp[2])

        turb.add_tapered_arm("tower_white", bz((0.0, 1.8, 0.0)), bz((0.0, blade_len * 0.80, 0.0)), 2.55, 0.92, 1.35, 0.42, up_hint=(0.0, 0.0, 1.0))
        turb.add_tapered_arm("blade_tip", bz((0.0, blade_len * 0.80, 0.0)), bz((0.0, blade_len, 0.0)), 1.35, 0.42, 0.48, 0.16, up_hint=(0.0, 0.0, 1.0))

    nodes.append(turb)
    return nodes, mats


# ---------------------------------------------------------------------------
# 19. HIVE Radar Radome Station (26.0 m height, y = 0, budget 900 tris)
# ---------------------------------------------------------------------------

def build_hive_radar_radome() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "bunker_concrete": Material("RadomeConcrete", "#4B545E", metallic=0.06, roughness=0.90),
        "bunker_dark": Material("RadomeDarkSteel", "#26303B", metallic=0.62, roughness=0.46),
        "radome_white": Material("RadomeShell", "#EBF0F5", metallic=0.14, roughness=0.38),
        "radome_seam": Material("RadomeTrim", "#B9C5D2", metallic=0.25, roughness=0.48),
        "accent_amber": Material(
            "RadomeAmber", "#FFB020", metallic=0.18, roughness=0.30,
            emissive_hex="#FFB020", emissive_strength=0.45,
        ),
        "beacon_red": Material(
            "RadomeRedBeacon", "#FF453A", metallic=0.05, roughness=0.16,
            emissive_hex="#FF453A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    radar = MeshNode("RadarRadome")

    # Fortified hexagonal concrete bunker base grounded at y = 0.0
    radar.add_cylinder("bunker_concrete", 11.4, 9.6, 6.2, 6, (0.0, 3.1, 0.0), smooth=False)
    radar.add_cylinder("bunker_dark", 9.9, 9.9, 0.55, 6, (0.0, 6.45, 0.0), smooth=False)
    # Recessed blast door frame (+Z face)
    radar.add_box("bunker_dark", (3.2, 3.4, 0.8), (0.0, 1.8, 9.25))
    radar.add_box("accent_amber", (3.4, 0.32, 0.9), (0.0, 3.65, 9.25))
    # Pedestal collar ring supporting the geodesic dome
    radar.add_cylinder("bunker_dark", 6.2, 5.8, 2.8, 12, (0.0, 8.1, 0.0), smooth=False)
    radar.add_ring("accent_amber", 5.6, 6.15, 0.35, 12, (0.0, 9.35, 0.0), smooth=False)

    # Faceted white geodesic radome sphere (radius 7.8 m, center y = 16.4, top = 24.2 m)
    radar.add_dome("radome_white", 7.8, 7.8, 7.8, segments=12, rings=5, center=(0.0, 16.4, 0.0), full_sphere=True, smooth=False)
    radar.add_ring("radome_seam", 7.7, 7.95, 0.32, 12, (0.0, 16.4, 0.0), smooth=False)

    # Lightning mast + red aviation beacon reaching exact y = 26.0 m
    radar.add_cylinder("bunker_dark", 0.16, 0.08, 1.5, 6, (0.0, 24.85, 0.0), smooth=True)
    radar.add_dome("beacon_red", 0.24, 0.24, 0.24, segments=6, rings=2, center=(0.0, 25.76, 0.0), full_sphere=True, smooth=True)

    # Side-mounted microwave dish pedestal on bunker terrace
    radar.add_cylinder("bunker_dark", 0.68, 0.48, 3.2, 6, (7.2, 8.2, 3.6), smooth=False)
    radar.add_dish("radome_white", "bunker_dark", (7.2, 10.4, 3.6), (0.82, 0.24, 0.52), radius=1.95, depth=0.65, segments=10)

    nodes.append(radar)
    return nodes, mats


# ---------------------------------------------------------------------------
# 20. HIVE Expedition Rescue Tent (VAL-B9, 4.0 m height, y = 0, budget 300)
# ---------------------------------------------------------------------------

def build_hive_rescue_tent() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "ground_pad": Material("TentGroundsheet", "#262E36", metallic=0.05, roughness=0.92),
        "fabric_orange": Material("TentRescueOrange", "#FF6B1A", metallic=0.04, roughness=0.62),
        "fabric_white": Material("TentPearlWhite", "#F0F4F8", metallic=0.04, roughness=0.58),
        "frame_alu": Material("TentAluminumFrame", "#C2CDD8", metallic=0.78, roughness=0.30),
        "door_dark": Material("TentDoorDark", "#1E2832", metallic=0.08, roughness=0.80),
        "glow_interior": Material(
            "TentWarmLantern", "#FFD27A", metallic=0.04, roughness=0.22,
            emissive_hex="#FFB84D", emissive_strength=0.82,
        ),
        "beacon_red": Material(
            "TentRescueBeacon", "#FF453A", metallic=0.05, roughness=0.18,
            emissive_hex="#FF453A", emissive_strength=0.95,
        ),
    }

    nodes: List[MeshNode] = []
    tent = MeshNode("RescueTent")

    # Insulated dark groundsheet base grounded strictly at y = 0.0
    tent.add_box("ground_pad", (5.4, 0.18, 6.4), (0.0, 0.09, 0.0))

    # A-frame tent shell extruded along Z (y = 0.18 -> ridge 3.68)
    half_w = 2.55
    knee_w = 2.38
    y_bot = 0.18
    y_knee = 1.42
    y_ridge = 3.68
    z_front = 3.00
    z_back = -3.00

    # Side low knee walls (orange) + upper sloped panels (alternating orange / pearl-white)
    def add_tent_band(z0: float, z1: float, slope_mat: str, wall_mat: str) -> None:
        pr_w = tent.prim(wall_mat)
        pr_s = tent.prim(slope_mat)
        # Left knee wall (-X) & Right knee wall (+X)
        pr_w.add_quad_flat((-half_w, y_bot, z0), (-half_w, y_bot, z1), (-knee_w, y_knee, z1), (-knee_w, y_knee, z0), (-1.0, 0.15, 0.0))
        pr_w.add_quad_flat((half_w, y_bot, z1), (half_w, y_bot, z0), (knee_w, y_knee, z0), (knee_w, y_knee, z1), (1.0, 0.15, 0.0))
        # Left sloped roof & Right sloped roof
        pr_s.add_quad_flat((-knee_w, y_knee, z0), (-knee_w, y_knee, z1), (0.0, y_ridge, z1), (0.0, y_ridge, z0), (-0.72, 0.69, 0.0))
        pr_s.add_quad_flat((knee_w, y_knee, z1), (knee_w, y_knee, z0), (0.0, y_ridge, z0), (0.0, y_ridge, z1), (0.72, 0.69, 0.0))

    add_tent_band(-3.00, -1.05, "fabric_orange", "fabric_white")
    add_tent_band(-1.05, 1.05, "fabric_white", "fabric_orange")
    add_tent_band(1.05, 3.00, "fabric_orange", "fabric_white")

    # Front (+Z) and rear (-Z) gable end walls
    for z_end, nz in ((z_front, 1.0), (z_back, -1.0)):
        pr_end = tent.prim("fabric_white" if nz > 0 else "fabric_orange")
        pr_end.add_quad_flat(
            (-half_w, y_bot, z_end), (half_w, y_bot, z_end),
            (knee_w, y_knee, z_end), (-knee_w, y_knee, z_end),
            (0.0, 0.0, nz),
        )
        pr_end.add_tri_flat(
            (-knee_w, y_knee, z_end), (knee_w, y_knee, z_end), (0.0, y_ridge, z_end),
            (0.0, 0.0, nz),
        )

    # Recessed dark front entrance flap + warm glowing lantern strip (+Z)
    tent.add_box("door_dark", (1.65, 2.05, 0.12), (0.0, 1.20, 3.04))
    tent.add_box("glow_interior", (0.28, 1.72, 0.16), (0.0, 1.15, 3.06))
    tent.add_box("fabric_orange", (1.92, 0.14, 0.34), (0.0, 2.28, 3.12))  # rain awning lip

    # Exposed aluminum ridge beam & 3 external arch support ribs (clean low-poly)
    tent.add_oriented_box("frame_alu", (0.0, y_ridge + 0.05, -3.12), (0.0, y_ridge + 0.05, 3.12), 0.11, 0.11)
    for z_rib in (-2.96, 0.0, 2.96):
        for sx in (-1.0, 1.0):
            tent.add_oriented_box("frame_alu", (sx * (half_w + 0.04), y_bot, z_rib), (sx * (knee_w + 0.04), y_knee, z_rib), 0.09, 0.09)
            tent.add_oriented_box("frame_alu", (sx * (knee_w + 0.04), y_knee, z_rib), (0.0, y_ridge + 0.05, z_rib), 0.09, 0.09)

    # Corner guy-rope anchor stakes
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            tent.add_cylinder("frame_alu", 0.055, 0.015, 0.30, 3, (sx * 3.15, 0.15, sz * 3.25), smooth=False, cap_bottom=False, cap_top=False)

    # Small emergency strobe mast reaching exact y = 4.00 m
    tent.add_cylinder("frame_alu", 0.045, 0.035, 0.16, 4, (0.0, 3.76, 0.0), smooth=False, cap_bottom=False, cap_top=False)
    tent.add_dome("beacon_red", 0.11, 0.10, 0.11, segments=5, rings=2, center=(0.0, 3.90, 0.0), full_sphere=True, smooth=True)

    nodes.append(tent)
    return nodes, mats


# ---------------------------------------------------------------------------
# 21. HIVE Flare Stack (IND-TF3, 88.0 m height, y = 0, budget 900)
# ---------------------------------------------------------------------------

def build_hive_flare_stack() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("FlareConcrete", "#48505A", metallic=0.05, roughness=0.90),
        "steel_lattice": Material("FlareLatticeSteel", "#4A5969", metallic=0.72, roughness=0.40),
        "steel_pipe": Material("FlareRiserPipe", "#9AA8B6", metallic=0.76, roughness=0.34),
        "warn_red": Material("FlareWarnRed", "#D93B2F", metallic=0.22, roughness=0.42),
        "warn_white": Material("FlareWarnWhite", "#E8EEF3", metallic=0.18, roughness=0.40),
        "flame_outer": Material(
            "FlareFlameOrange", "#FF6E1A", metallic=0.02, roughness=0.28,
            emissive_hex="#FF5A0A", emissive_strength=0.95,
        ),
        "flame_core": Material(
            "FlareFlameCore", "#FFE066", metallic=0.02, roughness=0.18,
            emissive_hex="#FFCC33", emissive_strength=1.00,
        ),
        "beacon_red": Material(
            "FlareBeaconRed", "#FF3B30", metallic=0.05, roughness=0.16,
            emissive_hex="#FF3B30", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    flare = MeshNode("FlareStack")

    # Octagonal concrete plinth grounded at y = 0.0
    flare.add_cylinder("concrete_base", 8.2, 7.6, 1.8, 8, (0.0, 0.9, 0.0), smooth=False)

    # Central vertical gas riser pipe (y = 1.8 -> 78.6)
    flare.add_cylinder("steel_pipe", 1.15, 0.72, 76.8, 8, (0.0, 40.2, 0.0), smooth=True)
    # Aviation warning bands on upper riser
    flare.add_cylinder("warn_red", 0.92, 0.89, 5.0, 8, (0.0, 56.5, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    flare.add_cylinder("warn_white", 0.88, 0.85, 5.0, 8, (0.0, 61.5, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    flare.add_cylinder("warn_red", 0.84, 0.81, 5.0, 8, (0.0, 66.5, 0.0), smooth=True, cap_bottom=False, cap_top=False)

    # 4 tapered steel lattice corner legs (y = 1.8 -> 71.2)
    base_h = 5.4
    top_h = 1.75
    levels = [1.8, 19.0, 36.4, 53.8, 71.2]

    def leg_pt(ci: int, y: float) -> Vec3:
        t = (y - levels[0]) / (levels[-1] - levels[0])
        h = base_h + (top_h - base_h) * t
        sx = -1.0 if ci in (0, 3) else 1.0
        sz = -1.0 if ci in (0, 1) else 1.0
        return (sx * h, y, sz * h)

    for c in range(4):
        flare.add_oriented_cylinder("steel_lattice", leg_pt(c, levels[0]), leg_pt(c, levels[-1]), 0.34, 0.20, 4, smooth=False, cap_bottom=False, cap_top=False)

    for b in range(len(levels) - 1):
        y0, y1 = levels[b], levels[b + 1]
        for c in range(4):
            nc = (c + 1) % 4
            p00, p10 = leg_pt(c, y0), leg_pt(nc, y0)
            p01, p11 = leg_pt(c, y1), leg_pt(nc, y1)
            flare.add_oriented_cylinder("steel_lattice", p01, p11, 0.16, 0.16, 3, smooth=False, cap_bottom=False, cap_top=False)
            if (b + c) % 2 == 0:
                flare.add_oriented_cylinder("steel_lattice", p00, p11, 0.13, 0.13, 3, smooth=False, cap_bottom=False, cap_top=False)
            else:
                flare.add_oriented_cylinder("steel_lattice", p10, p01, 0.13, 0.13, 3, smooth=False, cap_bottom=False, cap_top=False)

    # Octagonal inspection catwalk & guardrail ring at y = 71.2
    flare.add_ring("steel_lattice", 1.15, 3.25, 0.45, 8, (0.0, 71.2, 0.0), smooth=False)
    flare.add_ring("warn_red", 3.02, 3.24, 0.22, 8, (0.0, 72.75, 0.0), smooth=False)
    for i in range(4):
        ang = math.pi / 4.0 + i * (math.pi * 0.5)
        px, pz = math.cos(ang) * 3.12, math.sin(ang) * 3.12
        flare.add_oriented_cylinder("steel_lattice", (px, 71.4, pz), (px, 72.8, pz), 0.09, 0.09, 4, smooth=False)

    # Side aviation warning red beacon arm
    flare.add_oriented_box("steel_lattice", (0.85, 72.0, 0.0), (3.85, 72.0, 0.0), 0.22, 0.22)
    flare.add_dome("beacon_red", 0.48, 0.48, 0.48, segments=6, rings=2, center=(3.85, 72.6, 0.0), full_sphere=True, smooth=True)

    # Flared burner nozzle tip (y = 78.6 -> 80.6)
    flare.add_cylinder("steel_lattice", 0.72, 1.35, 2.0, 8, (0.0, 79.6, 0.0), smooth=False)
    # Sculpted glowing amber/orange flame cone (y = 80.5 -> exact 88.0 m)
    flare.add_cylinder("flame_outer", 1.48, 0.0, 7.5, 8, (0.0, 84.25, 0.0), smooth=True)
    flare.add_dome("flame_core", 1.05, 2.15, 1.05, segments=6, rings=2, center=(0.0, 81.8, 0.0), full_sphere=True, smooth=True)

    nodes.append(flare)
    return nodes, mats


# ---------------------------------------------------------------------------
# 22. HIVE Distillation Column (IND-TF3, 80.0 m height, y = 0, budget 1000)
# ---------------------------------------------------------------------------

def build_hive_distillation_col() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("DistillConcrete", "#48505A", metallic=0.05, roughness=0.90),
        "steel_vessel": Material("DistillSteel", "#CBD5DF", metallic=0.78, roughness=0.30),
        "steel_dark": Material("DistillDarkSteel", "#3B4856", metallic=0.74, roughness=0.40),
        "pipe_blue": Material("DistillRefluxPipe", "#6F8EA8", metallic=0.68, roughness=0.36),
        "safety_amber": Material(
            "DistillSafetyAmber", "#F5A623", metallic=0.20, roughness=0.36,
            emissive_hex="#D98A14", emissive_strength=0.18,
        ),
        "beacon_red": Material(
            "DistillBeaconRed", "#FF453A", metallic=0.05, roughness=0.16,
            emissive_hex="#FF453A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    col = MeshNode("DistillationColumn")

    # Octagonal foundation pad grounded at y = 0.0
    col.add_cylinder("concrete_base", 8.8, 8.4, 2.2, 8, (0.0, 1.1, 0.0), smooth=False)
    # Tapered steel support skirt (y = 2.2 -> 9.0)
    col.add_cylinder("steel_dark", 5.8, 4.9, 6.8, 10, (0.0, 5.6, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    # Main fractionator tower column (y = 9.0 -> 70.5)
    col.add_cylinder("steel_vessel", 4.9, 4.6, 61.5, 10, (0.0, 39.75, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    # Safety identification collar
    col.add_cylinder("safety_amber", 5.05, 5.05, 1.6, 10, (0.0, 13.5, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    col.add_cylinder("steel_dark", 5.00, 5.00, 0.7, 10, (0.0, 42.5, 0.0), smooth=True, cap_bottom=False, cap_top=False)

    # Domed upper pressure head (y = 70.5 -> 75.5)
    col.add_dome("steel_vessel", 4.6, 5.0, 4.6, segments=10, rings=3, center=(0.0, 70.5, 0.0), smooth=True, cap_bottom=False)

    # 4 circular inspection catwalk rings + outer safety toe-rail bands
    for y_cat, r_cat in ((20.0, 6.45), (35.0, 6.35), (50.0, 6.25), (65.0, 6.15)):
        col.add_ring("steel_dark", 4.55, r_cat, 0.48, 8, (0.0, y_cat, 0.0), smooth=False)
        col.add_cylinder("safety_amber", r_cat + 0.02, r_cat + 0.02, 0.28, 8, (0.0, y_cat + 1.32, 0.0), smooth=False, cap_bottom=False, cap_top=False)
        for i in range(4):
            ang = i * (math.pi * 0.5) + math.pi * 0.25
            px, pz = math.cos(ang) * (r_cat - 0.14), math.sin(ang) * (r_cat - 0.14)
            col.add_oriented_box("steel_dark", (px, y_cat + 0.22, pz), (px, y_cat + 1.44, pz), 0.16, 0.16)

    # 2 external vertical overhead vapor/reflux conduits on +X and -X
    for sx, rad in ((1.0, 0.72), (-1.0, 0.54)):
        x_pipe = sx * 6.95
        col.add_oriented_cylinder("pipe_blue", (x_pipe, 2.2, 0.0), (x_pipe, 72.2, 0.0), rad, rad, 6, smooth=True, cap_bottom=False)
        col.add_oriented_cylinder("pipe_blue", (x_pipe, 72.2, 0.0), (sx * 2.8, 73.6, 0.0), rad, rad, 6, smooth=True, cap_bottom=False, cap_top=False)
        col.add_oriented_cylinder("pipe_blue", (x_pipe, 11.2, 0.0), (sx * 4.5, 11.2, 0.0), rad, rad, 6, smooth=True, cap_bottom=False, cap_top=False)

    # Relief valve nozzle, lightning mast & red beacon reaching exact y = 80.0 m
    col.add_cylinder("steel_dark", 1.15, 0.82, 1.4, 8, (0.0, 75.8, 0.0), smooth=False, cap_bottom=False)
    col.add_cylinder("steel_dark", 0.24, 0.14, 2.5, 5, (0.0, 77.75, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    col.add_dome("beacon_red", 0.50, 0.50, 0.50, segments=6, rings=2, center=(0.0, 79.5, 0.0), full_sphere=True, smooth=True)

    nodes.append(col)
    return nodes, mats


# ---------------------------------------------------------------------------
# 23. HIVE Hortonsphere Gas Tank (IND-TF3, 34.0 m height, y = 0, budget 900)
# ---------------------------------------------------------------------------

def build_hive_hortonsphere() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("HortonConcrete", "#48505A", metallic=0.05, roughness=0.90),
        "sphere_white": Material("HortonWhiteSilver", "#E2EAF2", metallic=0.52, roughness=0.22),
        "steel_legs": Material("HortonSteelLegs", "#4C5C6C", metallic=0.72, roughness=0.38),
        "safety_amber": Material(
            "HortonSafetyAmber", "#F5A623", metallic=0.20, roughness=0.36,
            emissive_hex="#D98A14", emissive_strength=0.18,
        ),
        "beacon_red": Material(
            "HortonBeaconRed", "#FF453A", metallic=0.05, roughness=0.16,
            emissive_hex="#FF453A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    hs = MeshNode("Hortonsphere")

    # Circular concrete containment pad grounded at y = 0.0
    hs.add_cylinder("concrete_base", 15.6, 15.2, 0.6, 12, (0.0, 0.3, 0.0), smooth=False)

    # Pressurized white-silver sphere (r = 12.6 m, center y = 18.8 -> bottom 6.2, top 31.4)
    sphere_r = 12.6
    sphere_y = 18.8
    hs.add_dome("sphere_white", sphere_r, sphere_r, sphere_r, segments=12, rings=6, center=(0.0, sphere_y, 0.0), full_sphere=True, smooth=True)

    # Equator walkway ring & safety amber handrail
    hs.add_ring("steel_legs", sphere_r - 0.15, sphere_r + 1.55, 0.42, 12, (0.0, sphere_y, 0.0), smooth=False)
    hs.add_cylinder("safety_amber", sphere_r + 1.48, sphere_r + 1.48, 0.30, 12, (0.0, sphere_y + 1.25, 0.0), smooth=False, cap_bottom=False, cap_top=False)

    # 8 tubular steel support legs with concrete piers & diagonal cross-tie braces
    leg_r = 12.25
    leg_pts_bot: List[Vec3] = []
    leg_pts_top: List[Vec3] = []
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        px, pz = math.cos(ang) * leg_r, math.sin(ang) * leg_r
        pb = (px, 1.2, pz)
        pt = (px, sphere_y, pz)
        leg_pts_bot.append(pb)
        leg_pts_top.append(pt)
        hs.add_cylinder("concrete_base", 1.15, 0.95, 0.8, 6, (px, 0.85, pz), smooth=False, cap_bottom=False)
        hs.add_oriented_cylinder("steel_legs", pb, pt, 0.56, 0.54, 6, smooth=True, cap_bottom=False, cap_top=False)

    for i in range(8):
        ni = (i + 1) % 8
        # Alternating single diagonal brace keeps geometry sleek and crisp
        if i % 2 == 0:
            hs.add_oriented_cylinder("steel_legs", leg_pts_bot[i], (leg_pts_top[ni][0], 13.5, leg_pts_top[ni][2]), 0.16, 0.16, 3, smooth=False, cap_bottom=False, cap_top=False)
        else:
            hs.add_oriented_cylinder("steel_legs", leg_pts_bot[ni], (leg_pts_top[i][0], 13.5, leg_pts_top[i][2]), 0.16, 0.16, 3, smooth=False, cap_bottom=False, cap_top=False)

    # Bottom discharge pipe cluster descending to pad
    hs.add_cylinder("steel_legs", 0.95, 0.95, 6.2, 8, (0.0, 3.6, 0.0), smooth=True)
    hs.add_oriented_cylinder("safety_amber", (0.0, 2.2, 0.0), (14.5, 2.2, 0.0), 0.52, 0.52, 6, smooth=True)

    # Top pressure-relief valve platform, mast & red beacon reaching exact y = 34.0 m
    hs.add_cylinder("steel_legs", 2.4, 2.3, 0.45, 8, (0.0, 31.35, 0.0), smooth=False)
    hs.add_cylinder("steel_legs", 0.28, 0.16, 1.85, 6, (0.0, 32.45, 0.0), smooth=True)
    hs.add_dome("beacon_red", 0.42, 0.42, 0.42, segments=6, rings=2, center=(0.0, 33.58, 0.0), full_sphere=True, smooth=True)

    nodes.append(hs)
    return nodes, mats


# ---------------------------------------------------------------------------
# 24. HIVE Compressor Hall (IND-TF3, 24.0 m height, y = 0, budget 800)
# ---------------------------------------------------------------------------

def build_hive_compressor_hall() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("CompConcrete", "#48505A", metallic=0.05, roughness=0.90),
        "wall_steel": Material("CompWallSteel", "#768492", metallic=0.58, roughness=0.46),
        "trim_dark": Material("CompTrimDark", "#2E3A47", metallic=0.62, roughness=0.48),
        "safety_amber": Material(
            "CompSafetyAmber", "#F5A623", metallic=0.18, roughness=0.38,
            emissive_hex="#D98A14", emissive_strength=0.18,
        ),
        "window_glow": Material(
            "CompClerestoryGlow", "#FFE2A6", metallic=0.08, roughness=0.22,
            emissive_hex="#FFC96B", emissive_strength=0.55,
        ),
        "stack_steel": Material("CompStackSteel", "#566370", metallic=0.72, roughness=0.36),
        "beacon_red": Material(
            "CompBeaconRed", "#FF453A", metallic=0.05, roughness=0.16,
            emissive_hex="#FF453A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    hall = MeshNode("CompressorHall")

    # Concrete slab foundation grounded at y = 0.0
    hall.add_box("concrete_base", (35.0, 0.6, 21.0), (0.0, 0.3, 0.0))
    # Main industrial steel compressor hall (y = 0.6 -> 12.6)
    hall.add_box("wall_steel", (32.4, 12.0, 18.0), (0.0, 6.6, 0.0))
    # Ribbed horizontal steel wall bands & safety amber stripe
    hall.add_box("trim_dark", (32.9, 0.9, 18.5), (0.0, 2.0, 0.0))
    hall.add_box("safety_amber", (33.0, 0.65, 18.6), (0.0, 5.2, 0.0))
    hall.add_box("trim_dark", (32.9, 0.85, 18.5), (0.0, 8.6, 0.0))
    hall.add_box("window_glow", (32.6, 1.35, 18.2), (0.0, 10.6, 0.0))
    # Parapet roofline cap (y = 12.6 -> 13.7)
    hall.add_box("trim_dark", (33.4, 1.1, 19.0), (0.0, 13.15, 0.0))

    # Vertical exterior steel structural pilasters along front/back walls
    for x_pil in (-14.0, -7.0, 0.0, 7.0, 14.0):
        hall.add_box("trim_dark", (0.85, 12.0, 18.8), (x_pil, 6.6, 0.0))

    # Recessed rolling bay door & canopy hood (+Z facade)
    hall.add_box("trim_dark", (7.8, 6.8, 0.7), (-8.5, 4.0, 9.2))
    hall.add_box("safety_amber", (8.4, 0.45, 0.9), (-8.5, 7.55, 9.35))
    hall.add_box("trim_dark", (8.8, 0.45, 2.4), (-8.5, 7.95, 10.1))

    # 3 rooftop exhaust chimneys rising cleanly to exact y = 24.0 m
    for x_stk in (-9.6, 0.0, 9.6):
        hall.add_box("trim_dark", (3.2, 1.2, 3.2), (x_stk, 14.3, -2.5))
        hall.add_cylinder("stack_steel", 1.25, 0.95, 8.6, 8, (x_stk, 19.2, -2.5), smooth=True, cap_bottom=False)
        hall.add_cylinder("safety_amber", 1.14, 1.11, 0.78, 8, (x_stk, 21.8, -2.5), smooth=True, cap_bottom=False, cap_top=False)
        hall.add_cylinder("trim_dark", 1.16, 1.16, 0.36, 8, (x_stk, 23.4, -2.5), smooth=True, cap_bottom=False)
    # Aviation warning beacon atop central stack reaching exact y = 24.0 m
    hall.add_dome("beacon_red", 0.32, 0.28, 0.32, segments=6, rings=2, center=(0.0, 23.72, -2.5), full_sphere=True, smooth=True)

    nodes.append(hall)
    return nodes, mats


# ---------------------------------------------------------------------------
# 25. HIVE Electrical Substation (IND-TF3, 16.0 m height, y = 0, budget 800)
# ---------------------------------------------------------------------------

def build_hive_substation() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("SubConcrete", "#4B525A", metallic=0.04, roughness=0.92),
        "building_wall": Material("SubControlWall", "#808993", metallic=0.22, roughness=0.68),
        "steel_dark": Material("SubSteelDark", "#2E3A47", metallic=0.72, roughness=0.40),
        "xfmr_grey": Material("SubTransformerBody", "#546372", metallic=0.64, roughness=0.42),
        "porcelain": Material("SubInsulatorPorcelain", "#DCE5EE", metallic=0.14, roughness=0.24),
        "safety_amber": Material(
            "SubSafetyAmber", "#F5A623", metallic=0.18, roughness=0.36,
            emissive_hex="#D98A14", emissive_strength=0.18,
        ),
        "beacon_red": Material(
            "SubBeaconRed", "#FF453A", metallic=0.05, roughness=0.16,
            emissive_hex="#FF453A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    sub = MeshNode("Substation")

    # Concrete yard foundation grounded at y = 0.0
    sub.add_box("concrete_base", (28.0, 0.5, 22.0), (0.0, 0.25, 0.0))

    # Switchgear control building (-X side)
    sub.add_box("building_wall", (9.2, 6.8, 15.0), (-8.4, 3.9, 0.0))
    sub.add_box("steel_dark", (9.8, 0.65, 15.6), (-8.4, 7.6, 0.0))
    sub.add_box("safety_amber", (9.4, 0.45, 15.2), (-8.4, 6.85, 0.0))
    sub.add_box("steel_dark", (2.2, 3.6, 0.35), (-8.4, 2.3, 7.6))
    sub.add_box("steel_dark", (2.8, 1.4, 2.8), (-8.4, 8.6, -2.5))  # HVAC unit

    # Dual finned power transformer banks (+X side)
    for z_t in (-4.8, 4.8):
        # Oil containment plinth
        sub.add_box("concrete_base", (9.0, 0.5, 6.8), (5.5, 0.75, z_t))
        # Main steel transformer tank
        sub.add_box("xfmr_grey", (6.2, 4.8, 4.2), (5.5, 3.4, z_t))
        # Radiator cooling fin banks on +Z and -Z sides
        for dx in (-2.1, -0.7, 0.7, 2.1):
            sub.add_box("steel_dark", (0.45, 3.6, 5.4), (5.5 + dx, 3.2, z_t))
        # Cylindrical oil conservator expansion drum mounted on top
        sub.add_oriented_cylinder("xfmr_grey", (3.2, 6.5, z_t + 1.1), (7.8, 6.5, z_t + 1.1), 0.72, 0.72, 8, smooth=True)
        # 3 tall porcelain insulator bushings rising from top tank
        for dx in (-1.9, 0.0, 1.9):
            sub.add_cylinder("porcelain", 0.34, 0.16, 2.45, 6, (5.5 + dx, 7.02, z_t - 0.65), smooth=True)
            sub.add_cylinder("steel_dark", 0.12, 0.10, 0.45, 5, (5.5 + dx, 8.4, z_t - 0.65), smooth=True)

    # Overhead steel busbar H-frame gantry portal reaching y = 16.0 m
    for z_p in (-8.2, 8.2):
        sub.add_cylinder("steel_dark", 0.38, 0.32, 13.8, 4, (5.5, 7.4, z_p), smooth=False)
        # Lightning arrestor finial reaching exact y = 16.0 m
        sub.add_cylinder("steel_dark", 0.14, 0.06, 1.35, 4, (5.5, 14.95, z_p), smooth=False)
        sub.add_dome("beacon_red", 0.22, 0.22, 0.22, segments=6, rings=2, center=(5.5, 15.78, z_p), full_sphere=True, smooth=True)
    # Overhead steel crossbeam + busbar conductors
    sub.add_oriented_box("steel_dark", (5.5, 12.6, -8.4), (5.5, 12.6, 8.4), 0.65, 0.65)
    for dx in (-1.9, 0.0, 1.9):
        sub.add_oriented_cylinder("porcelain", (5.5 + dx, 11.4, -8.2), (5.5 + dx, 11.4, 8.2), 0.10, 0.10, 5, smooth=True)

    nodes.append(sub)
    return nodes, mats


# ---------------------------------------------------------------------------
# 26. HIVE Modular Pipe Rack (IND-TF3, 12.0 m height, y = 0, budget 600)
# ---------------------------------------------------------------------------

def build_hive_pipe_rack() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("RackConcrete", "#48505A", metallic=0.05, roughness=0.90),
        "steel_frame": Material("RackSteelFrame", "#3F4E5E", metallic=0.72, roughness=0.40),
        "pipe_silver": Material("RackPipeSilver", "#CFD9E3", metallic=0.78, roughness=0.28),
        "pipe_amber": Material("RackPipeAmber", "#F5A623", metallic=0.28, roughness=0.38),
        "pipe_cyan": Material("RackPipeCoolant", "#3F8EB5", metallic=0.52, roughness=0.34),
    }

    nodes: List[MeshNode] = []
    rack = MeshNode("PipeRack")

    # 2 steel trestle support bents spaced along X (-7.5 and +7.5), exact height 12.0 m
    for x_b in (-7.5, 7.5):
        for z_c in (-3.6, 3.6):
            rack.add_box("concrete_base", (1.6, 0.55, 1.6), (x_b, 0.275, z_c))
            rack.add_box("steel_frame", (0.62, 11.45, 0.62), (x_b, 6.275, z_c))
        # Lower & upper crossbeams
        rack.add_box("steel_frame", (0.68, 0.65, 8.2), (x_b, 6.2, 0.0))
        rack.add_box("steel_frame", (0.68, 0.65, 8.2), (x_b, 9.2, 0.0))
        # Top cap beam finishing exact y = 12.0 m
        rack.add_box("steel_frame", (0.72, 0.45, 8.0), (x_b, 11.775, 0.0))
        # Diagonal knee braces
        rack.add_oriented_box("steel_frame", (x_b, 4.3, -3.5), (x_b, 6.2, -1.6), 0.28, 0.28)
        rack.add_oriented_box("steel_frame", (x_b, 4.3, 3.5), (x_b, 6.2, 1.6), 0.28, 0.28)

    # 3 parallel horizontal process pipes spanning 24.0 m along X (-12 -> +12)
    pipes = [
        ("pipe_silver", -2.2, 7.45, 0.85),
        ("pipe_amber", 0.0, 7.35, 0.72),
        ("pipe_cyan", 2.2, 7.25, 0.62),
    ]
    for mat_name, z_p, y_p, radius in pipes:
        rack.add_oriented_cylinder(mat_name, (-12.0, y_p, z_p), (12.0, y_p, z_p), radius, radius, 6, smooth=True)
        # Bolted steel flange rings
        for x_f in (-7.5, 0.0, 7.5):
            rack.add_oriented_cylinder("steel_frame", (x_f - 0.16, y_p, z_p), (x_f + 0.16, y_p, z_p), radius + 0.18, radius + 0.18, 6, smooth=False)

    # Upper deck longitudinal cable tray & pipe tie rails
    for z_r in (-2.9, 2.9):
        rack.add_oriented_box("steel_frame", (-12.0, 9.75, z_r), (12.0, 9.75, z_r), 0.36, 0.36)
    rack.add_box("pipe_silver", (24.0, 0.28, 2.2), (0.0, 9.72, 0.0))

    nodes.append(rack)
    return nodes, mats


# ---------------------------------------------------------------------------
# 27. HIVE Semi-Submersible Oil Rig (MAR-16, 72.0 m height, y = 0, budget 1600)
# ---------------------------------------------------------------------------

def build_hive_oil_rig() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "hull_dark": Material("RigDarkSteel", "#222B35", metallic=0.68, roughness=0.44),
        "rig_yellow": Material(
            "RigSafetyYellow", "#F5B81C", metallic=0.28, roughness=0.36,
            emissive_hex="#C9920E", emissive_strength=0.14,
        ),
        "deck_slate": Material("RigDeckSlate", "#374452", metallic=0.42, roughness=0.62),
        "quarters_white": Material("RigQuartersWhite", "#E2E9F0", metallic=0.18, roughness=0.42),
        "heli_green": Material(
            "RigHeliGreenLight", "#3FE698", metallic=0.06, roughness=0.18,
            emissive_hex="#3FE698", emissive_strength=0.95,
        ),
        "window_warm": Material(
            "RigWindowGlow", "#FFE09E", metallic=0.10, roughness=0.20,
            emissive_hex="#FFC96B", emissive_strength=0.65,
        ),
        "lifeboat_orange": Material("RigLifeboatOrange", "#FF5E1A", metallic=0.14, roughness=0.40),
        "flame_orange": Material(
            "RigFlareOrange", "#FF6E1A", metallic=0.02, roughness=0.24,
            emissive_hex="#FF5A0A", emissive_strength=1.00,
        ),
        "beacon_red": Material(
            "RigBeaconRed", "#FF3B30", metallic=0.05, roughness=0.16,
            emissive_hex="#FF3B30", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    rig = MeshNode("OilRig")

    # Twin submerged/waterline pontoons grounded cleanly at y = 0.0
    for sx in (-1.0, 1.0):
        rig.add_box("hull_dark", (6.8, 3.4, 38.0), (sx * 13.5, 1.7, 0.0))

    # 4 thick yellow jacket legs with dark waterline collar
    leg_coords = [(-13.5, -13.5), (13.5, -13.5), (-13.5, 13.5), (13.5, 13.5)]
    for lx, lz in leg_coords:
        rig.add_cylinder("hull_dark", 2.95, 2.85, 4.4, 8, (lx, 5.2, lz), smooth=True)
        rig.add_cylinder("rig_yellow", 2.85, 2.75, 14.0, 8, (lx, 14.4, lz), smooth=True)

    # Cross trusses bracing all 4 legs
    braces = [
        ((-13.5, 9.0, -13.5), (13.5, 9.0, -13.5)),
        ((-13.5, 9.0, 13.5), (13.5, 9.0, 13.5)),
        ((-13.5, 9.0, -13.5), (-13.5, 9.0, 13.5)),
        ((13.5, 9.0, -13.5), (13.5, 9.0, 13.5)),
        ((-13.5, 9.0, -13.5), (13.5, 20.5, -13.5)),
        ((13.5, 9.0, 13.5), (-13.5, 20.5, 13.5)),
        ((-13.5, 9.0, 13.5), (-13.5, 20.5, -13.5)),
        ((13.5, 9.0, -13.5), (13.5, 20.5, 13.5)),
    ]
    for p0, p1 in braces:
        rig.add_oriented_cylinder("hull_dark", p0, p1, 0.58, 0.58, 4, smooth=False, cap_bottom=False, cap_top=False)

    # Cellar deck & main deck (y = 21.0 -> 26.8)
    rig.add_box("hull_dark", (33.0, 2.8, 33.0), (0.0, 22.4, 0.0))
    rig.add_box("deck_slate", (35.0, 2.6, 35.0), (0.0, 25.1, 0.0))
    rig.add_box("rig_yellow", (35.6, 0.65, 35.6), (0.0, 26.45, 0.0))

    # Living quarters accommodation block (-Z side) + warm window bands + lifeboats
    rig.add_box("quarters_white", (18.0, 10.6, 10.5), (-2.0, 32.0, -11.0))
    rig.add_box("hull_dark", (18.6, 0.7, 11.1), (-2.0, 37.6, -11.0))
    rig.add_box("window_warm", (18.25, 0.9, 10.75), (-2.0, 31.0, -11.0))
    rig.add_box("window_warm", (18.25, 0.9, 10.75), (-2.0, 34.4, -11.0))
    for sx in (-1.0, 1.0):
        rig.add_oriented_cylinder("lifeboat_orange", (sx * 12.6, 28.0, -13.5), (sx * 12.6, 28.0, -9.2), 1.15, 0.95, 6, smooth=True)

    # Octagonal helideck projecting above living quarters (-X / -Z corner, y = 39.2)
    hx, hy, hz = -13.8, 39.2, -16.8
    rig.add_oriented_box("hull_dark", (-9.0, 36.2, -13.0), (hx, hy - 0.5, hz), 2.0, 1.4)
    rig.add_cylinder("deck_slate", 6.8, 6.8, 0.7, 8, (hx, hy, hz), smooth=False)
    rig.add_ring("rig_yellow", 5.2, 5.9, 0.24, 8, (hx, hy + 0.47, hz), smooth=False)
    # Crisp raised H marking (+0.24 m vertical separation -> zero z-fighting)
    rig.add_box("quarters_white", (0.75, 0.24, 4.4), (hx - 1.5, hy + 0.47, hz))
    rig.add_box("quarters_white", (0.75, 0.24, 4.4), (hx + 1.5, hy + 0.47, hz))
    rig.add_box("quarters_white", (2.25, 0.24, 0.75), (hx, hy + 0.47, hz))
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0 + math.pi / 8.0
        rig.add_dome("heli_green", 0.34, 0.34, 0.34, segments=5, rings=2, center=(hx + math.cos(ang) * 6.3, hy + 0.55, hz + math.sin(ang) * 6.3), full_sphere=True, smooth=True)

    # Central lattice drilling derrick rising to exact y = 72.0 m
    dx0, dz0 = 0.0, 3.2
    y_db, y_dt = 26.8, 69.2
    d_levels = [y_db, 37.4, 48.0, 58.6, y_dt]

    def derrick_pt(ci: int, y: float) -> Vec3:
        t = (y - y_db) / (y_dt - y_db)
        h = 5.4 + (1.85 - 5.4) * t
        sx = -1.0 if ci in (0, 3) else 1.0
        sz = -1.0 if ci in (0, 1) else 1.0
        return (dx0 + sx * h, y, dz0 + sz * h)

    for c in range(4):
        rig.add_oriented_cylinder("hull_dark", derrick_pt(c, y_db), derrick_pt(c, y_dt), 0.36, 0.22, 4, smooth=False, cap_bottom=False, cap_top=False)
    for b in range(len(d_levels) - 1):
        y0, y1 = d_levels[b], d_levels[b + 1]
        for c in range(4):
            nc = (c + 1) % 4
            rig.add_oriented_cylinder("rig_yellow", derrick_pt(c, y0 + (y1 - y0)), derrick_pt(nc, y0 + (y1 - y0)), 0.18, 0.18, 3, smooth=False, cap_bottom=False, cap_top=False)
            rig.add_oriented_cylinder("hull_dark", derrick_pt(c, y0), derrick_pt(nc, y1), 0.14, 0.14, 3, smooth=False, cap_bottom=False, cap_top=False)

    # Crown block & top red beacon reaching exact y = 72.0 m
    rig.add_box("rig_yellow", (4.2, 1.4, 4.2), (dx0, 69.8, dz0))
    rig.add_cylinder("hull_dark", 0.24, 0.14, 0.9, 5, (dx0, 70.95, dz0), smooth=True)
    rig.add_dome("beacon_red", 0.55, 0.55, 0.55, segments=6, rings=2, center=(dx0, 71.45, dz0), full_sphere=True, smooth=True)

    # Pedestal deck crane (+X / +Z corner)
    rig.add_cylinder("rig_yellow", 1.5, 1.4, 5.2, 6, (12.8, 29.3, 12.2), smooth=False)
    rig.add_box("rig_yellow", (2.8, 2.6, 3.6), (12.8, 33.1, 12.2))
    rig.add_oriented_box("rig_yellow", (12.8, 33.4, 13.8), (19.5, 48.0, 23.0), 0.95, 0.95)

    # Angled flare boom projecting diagonally outward (+X / -Z) with glowing orange flame
    rig.add_oriented_cylinder("hull_dark", (14.0, 26.8, -11.5), (32.5, 42.5, -24.0), 0.62, 0.34, 6, smooth=False)
    rig.add_oriented_cylinder("flame_orange", (32.5, 42.5, -24.0), (35.8, 47.2, -26.2), 1.45, 0.0, 6, smooth=True)

    nodes.append(rig)
    return nodes, mats


# ---------------------------------------------------------------------------
# 28. HIVE Offshore Support Vessel (MAR-16, 28.0 m height, y = 0, budget 1200)
# ---------------------------------------------------------------------------

def build_hive_support_vessel() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "hull_dark": Material("VesselHullDark", "#1D2834", metallic=0.38, roughness=0.58),
        "hull_red": Material("VesselWaterlineRed", "#9E2A2B", metallic=0.22, roughness=0.66),
        "deck_wood": Material("VesselAftDeck", "#6B5B4A", metallic=0.05, roughness=0.86),
        "bridge_yellow": Material("VesselWheelhouseYellow", "#F2B81B", metallic=0.24, roughness=0.38),
        "bridge_white": Material("VesselSuperWhite", "#E8EFF5", metallic=0.18, roughness=0.38),
        "window_dark": Material("VesselGlassDark", "#102130", metallic=0.82, roughness=0.12),
        "cargo_red": Material("CargoRed", "#D94136", metallic=0.24, roughness=0.52),
        "cargo_cyan": Material("CargoCyan", "#288FB5", metallic=0.24, roughness=0.52),
        "cargo_green": Material("CargoGreen", "#2E9958", metallic=0.24, roughness=0.52),
        "cargo_amber": Material("CargoAmber", "#E89C24", metallic=0.24, roughness=0.52),
        "beacon_red": Material(
            "VesselNavBeacon", "#FF453A", metallic=0.05, roughness=0.16,
            emissive_hex="#FF453A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    ship = MeshNode("SupportVessel")

    # Hull footprint in XZ with raked pointed bow at +Z (length 58 m: z = -28 -> +30)
    hull_poly: List[Vec2] = [
        (-6.2, -28.0), (6.2, -28.0),
        (7.2, -20.0), (7.2, 16.0),
        (4.6, 25.0), (0.0, 30.0),
        (-4.6, 25.0), (-7.2, 16.0),
        (-7.2, -20.0),
    ]
    # Red waterline boot-top band (y = 0 -> 1.8)
    ship.add_prism_xz("hull_red", hull_poly, 0.0, 1.8)
    # Dark steel main topside hull (y = 1.8 -> 6.4)
    ship.add_prism_xz("hull_dark", hull_poly, 1.8, 6.4)
    # Raised bow forecastle deck (+Z)
    bow_poly: List[Vec2] = [
        (-7.0, 11.5), (7.0, 11.5),
        (4.5, 24.8), (0.0, 29.8),
        (-4.5, 24.8),
    ]
    ship.add_prism_xz("hull_dark", bow_poly, 6.4, 8.8)
    ship.add_prism_xz("bridge_white", bow_poly, 8.8, 9.2)

    # Open aft cargo working deck plate (y = 6.4 -> 6.7)
    ship.add_box("deck_wood", (12.4, 0.35, 36.0), (0.0, 6.55, -8.5))
    # Side bulwark gunwale walls along aft deck
    for sx in (-1.0, 1.0):
        ship.add_box("hull_dark", (0.55, 1.5, 37.5), (sx * 6.8, 7.15, -8.5))

    # Yellow & white wheelhouse bridge superstructure (y = 6.6 -> 18.8)
    ship.add_box("bridge_white", (12.6, 5.2, 11.4), (0.0, 11.8, 12.2))
    ship.add_box("bridge_yellow", (13.0, 3.8, 10.6), (0.0, 16.3, 12.8))
    # Cantilevered bridge wings
    ship.add_box("bridge_yellow", (16.2, 1.8, 4.2), (0.0, 16.8, 14.2))
    # Recessed dark tinted wheelhouse window band
    ship.add_box("window_dark", (16.4, 1.35, 4.4), (0.0, 17.2, 14.2))
    ship.add_box("window_dark", (13.2, 1.35, 6.4), (0.0, 17.2, 12.8))
    # Roof cap & dual exhaust funnels
    ship.add_box("bridge_white", (12.8, 0.7, 9.8), (0.0, 18.55, 12.6))
    for sx in (-1.0, 1.0):
        ship.add_cylinder("hull_dark", 1.15, 0.95, 4.6, 6, (sx * 3.8, 21.1, 8.8), smooth=False)
        ship.add_cylinder("bridge_yellow", 1.08, 1.02, 1.0, 6, (sx * 3.8, 22.0, 8.8), smooth=False)

    # Radar & communications mast reaching exact y = 28.0 m
    ship.add_cylinder("bridge_white", 0.52, 0.28, 7.8, 6, (0.0, 22.7, 13.0), smooth=True)
    ship.add_box("bridge_white", (6.8, 0.36, 0.52), (0.0, 24.4, 13.0))  # radar crossbar
    ship.add_box("bridge_white", (3.8, 0.28, 0.38), (0.0, 26.2, 13.0))
    ship.add_dome("beacon_red", 0.52, 0.52, 0.52, segments=6, rings=2, center=(0.0, 27.48, 13.0), full_sphere=True, smooth=True)

    # Colorful aft ISO cargo containers (cleanly separated, zero z-fighting)
    containers = [
        ("cargo_red", (-3.1, 8.2, -3.5), (4.6, 3.0, 9.2)),
        ("cargo_cyan", (3.1, 8.2, -3.5), (4.6, 3.0, 9.2)),
        ("cargo_amber", (-3.1, 11.4, -3.5), (4.4, 3.0, 8.8)),
        ("cargo_green", (-3.1, 8.2, -15.5), (4.6, 3.0, 9.2)),
        ("cargo_red", (3.1, 8.2, -15.5), (4.6, 3.0, 9.2)),
        ("cargo_cyan", (3.1, 11.4, -15.5), (4.4, 3.0, 8.8)),
    ]
    for mat_name, center, size in containers:
        ship.add_box(mat_name, size, center)

    nodes.append(ship)
    return nodes, mats


# ---------------------------------------------------------------------------
# 29 & 30. HIVE Channel Fairway Buoys (Port Red & Starboard Green, 12.5 m)
# ---------------------------------------------------------------------------

def _build_channel_buoy(is_port: bool) -> Tuple[List[MeshNode], Dict[str, Material]]:
    main_hex = "#D92E2A" if is_port else "#1FA855"
    em_hex = "#FF3B30" if is_port else "#34E87A"
    label = "PortBuoy" if is_port else "StarboardBuoy"

    mats = {
        "ballast_dark": Material("BuoyBallastDark", "#252E38", metallic=0.62, roughness=0.52),
        "buoy_color": Material(f"{label}Paint", main_hex, metallic=0.22, roughness=0.38),
        "stripe_white": Material("BuoyStripeWhite", "#EFF4F8", metallic=0.10, roughness=0.40),
        "beacon_glow": Material(
            f"{label}Beacon", em_hex, metallic=0.05, roughness=0.14,
            emissive_hex=em_hex, emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    buoy = MeshNode(label)

    # Ballast collar & buoyant hull grounded at y = 0.0
    buoy.add_cylinder("ballast_dark", 3.15, 3.25, 0.95, 8, (0.0, 0.475, 0.0), smooth=True)
    buoy.add_cylinder("buoy_color", 3.25, 2.75, 2.35, 8, (0.0, 2.125, 0.0), smooth=True, cap_bottom=False)
    buoy.add_cylinder("stripe_white", 2.94, 2.78, 0.55, 8, (0.0, 2.75, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    buoy.add_cylinder("buoy_color", 2.55, 1.55, 0.85, 8, (0.0, 3.725, 0.0), smooth=True, cap_bottom=False)

    # Tapered 4-leg steel lattice cage tower (y = 4.1 -> 10.2)
    for i in range(4):
        ang = i * (math.pi * 0.5) + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        buoy.add_oriented_cylinder("buoy_color", (ca * 1.48, 4.05, sa * 1.48), (ca * 0.52, 10.2, sa * 0.52), 0.14, 0.10, 4, smooth=False, cap_bottom=False, cap_top=False)
    for y_r, r_r in ((6.2, 1.18), (8.2, 0.88), (10.15, 0.62)):
        buoy.add_cylinder("buoy_color", r_r + 0.08, r_r + 0.08, 0.22, 6, (0.0, y_r, 0.0), smooth=False, cap_bottom=False, cap_top=False)

    # Distinct IALA topmark (red can for port, green cone for starboard)
    if is_port:
        buoy.add_cylinder("buoy_color", 0.68, 0.68, 1.25, 8, (0.0, 10.95, 0.0), smooth=False)
    else:
        buoy.add_cylinder("buoy_color", 0.85, 0.0, 1.45, 8, (0.0, 10.98, 0.0), smooth=False)

    # Bright emissive glowing beacon dome reaching exact y = 12.50 m
    buoy.add_cylinder("ballast_dark", 0.34, 0.28, 0.32, 6, (0.0, 11.78, 0.0), smooth=True, cap_bottom=False)
    buoy.add_dome("beacon_glow", 0.34, 0.34, 0.34, segments=6, rings=2, center=(0.0, 12.16, 0.0), full_sphere=True, smooth=True)

    nodes.append(buoy)
    return nodes, mats


def build_hive_channel_buoy_port() -> Tuple[List[MeshNode], Dict[str, Material]]:
    return _build_channel_buoy(is_port=True)


def build_hive_channel_buoy_stbd() -> Tuple[List[MeshNode], Dict[str, Material]]:
    return _build_channel_buoy(is_port=False)


# ---------------------------------------------------------------------------
# 31. HIVE Subsea Wellhead Marker (MAR-16, 4.0 m height, y = 0, budget 400)
# ---------------------------------------------------------------------------

def build_hive_subsea_wellhead() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "base_steel": Material("WellheadMudmat", "#2A3440", metallic=0.68, roughness=0.50),
        "frame_amber": Material(
            "WellheadAmberFrame", "#FFB020", metallic=0.22, roughness=0.34,
            emissive_hex="#E09412", emissive_strength=0.24,
        ),
        "valve_silver": Material("WellheadValveSilver", "#C8D3DE", metallic=0.78, roughness=0.28),
        "beacon_amber": Material(
            "WellheadTransponder", "#FFC94A", metallic=0.05, roughness=0.14,
            emissive_hex="#FFC94A", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    wh = MeshNode("SubseaWellhead")

    # Heavy mudmat foundation grounded at y = 0.0
    wh.add_box("base_steel", (5.0, 0.36, 5.0), (0.0, 0.18, 0.0))

    # Central Christmas-tree valve stack
    wh.add_cylinder("base_steel", 0.92, 0.85, 2.35, 6, (0.0, 1.52, 0.0), smooth=True, cap_bottom=False)
    wh.add_cylinder("valve_silver", 1.16, 1.16, 0.30, 6, (0.0, 1.35, 0.0), smooth=False)
    wh.add_cylinder("valve_silver", 1.14, 1.14, 0.30, 6, (0.0, 2.15, 0.0), smooth=False)
    wh.add_oriented_cylinder("valve_silver", (-1.55, 1.75, 0.0), (1.55, 1.75, 0.0), 0.28, 0.28, 6, smooth=True)
    wh.add_cylinder("valve_silver", 0.42, 0.42, 1.45, 6, (1.35, 1.2, 1.15), smooth=True, cap_bottom=False)
    wh.add_cylinder("valve_silver", 0.42, 0.42, 1.45, 6, (-1.35, 1.2, -1.15), smooth=True, cap_bottom=False)

    # Protective amber tubular crash frame (4 sloped legs + upper perimeter ring)
    bot_c = [(-2.2, 0.36, -2.2), (2.2, 0.36, -2.2), (2.2, 0.36, 2.2), (-2.2, 0.36, 2.2)]
    top_c = [(-1.55, 3.35, -1.55), (1.55, 3.35, -1.55), (1.55, 3.35, 1.55), (-1.55, 3.35, 1.55)]
    for i in range(4):
        ni = (i + 1) % 4
        wh.add_oriented_box("frame_amber", bot_c[i], top_c[i], 0.28, 0.28)
        wh.add_oriented_box("frame_amber", top_c[i], top_c[ni], 0.26, 0.26)

    # Top glowing amber locator transponder beacon reaching exact y = 4.00 m
    wh.add_cylinder("base_steel", 0.24, 0.18, 0.85, 6, (0.0, 3.12, 0.0), smooth=True, cap_bottom=False)
    wh.add_dome("beacon_amber", 0.28, 0.26, 0.28, segments=6, rings=2, center=(0.0, 3.74, 0.0), full_sphere=True, smooth=True)

    nodes.append(wh)
    return nodes, mats


# ---------------------------------------------------------------------------
# 32. HIVE Airbase ATC Tower (BENCH-01, 58.0 m height, y = 0, budget 1100)
# ---------------------------------------------------------------------------

def build_hive_atc_tower() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_body": Material("ATCConcrete", "#9DA5AE", metallic=0.06, roughness=0.82),
        "concrete_dark": Material("ATCConcreteDark", "#46505C", metallic=0.14, roughness=0.76),
        "glass_cab": Material("ATCCabGlass", "#10283E", metallic=0.84, roughness=0.10),
        "steel_trim": Material("ATCSteelTrim", "#323F4F", metallic=0.74, roughness=0.34),
        "radar_white": Material("ATCRadarWhite", "#EEF3F7", metallic=0.22, roughness=0.32),
        "accent_amber": Material(
            "ATCAccentAmber", "#FFB020", metallic=0.16, roughness=0.34,
            emissive_hex="#E09412", emissive_strength=0.24,
        ),
        "beacon_red": Material(
            "ATCRedBeacon", "#FF3B30", metallic=0.05, roughness=0.16,
            emissive_hex="#FF3B30", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    atc = MeshNode("ATCTower")

    # Wide hexagonal concrete base bunker grounded at y = 0.0
    atc.add_cylinder("concrete_dark", 10.6, 10.0, 5.8, 6, (0.0, 2.9, 0.0), smooth=False)
    atc.add_box("accent_amber", (4.8, 0.55, 0.8), (0.0, 4.1, 8.9))
    atc.add_box("steel_trim", (4.2, 3.6, 0.6), (0.0, 1.9, 8.85))

    # Tapered hexagonal concrete tower shaft (y = 5.8 -> 41.2)
    atc.add_cylinder("concrete_body", 6.1, 4.35, 35.4, 6, (0.0, 23.5, 0.0), smooth=False)
    # Stairwell spine rib on rear (-Z)
    atc.add_box("concrete_dark", (2.6, 35.4, 2.2), (0.0, 23.5, -4.8))

    # Wrap-around balcony catwalk & guardrail ring (y = 41.2 -> 43.2)
    atc.add_cylinder("concrete_dark", 4.6, 8.5, 2.0, 12, (0.0, 42.2, 0.0), smooth=False)
    atc.add_ring("steel_trim", 8.15, 8.55, 0.35, 12, (0.0, 44.3, 0.0), smooth=False)
    for i in range(6):
        ang = (2.0 * math.pi * i) / 6.0
        px, pz = math.cos(ang) * 8.35, math.sin(ang) * 8.35
        atc.add_oriented_cylinder("steel_trim", (px, 43.1, pz), (px, 44.4, pz), 0.14, 0.14, 4, smooth=False)

    # Cantilevered outward-sloping dark-glass control cab (y = 43.2 -> 49.4)
    atc.add_cylinder("glass_cab", 6.3, 8.2, 6.2, 12, (0.0, 46.3, 0.0), smooth=False)
    # Structural window mullions angled outward
    for i in range(6):
        ang = (2.0 * math.pi * i) / 6.0 + math.pi / 6.0
        ca, sa = math.cos(ang), math.sin(ang)
        atc.add_oriented_cylinder("steel_trim", (ca * 6.35, 43.2, sa * 6.35), (ca * 8.25, 49.4, sa * 8.25), 0.22, 0.22, 4, smooth=False)

    # Armored roof overhang cap (y = 49.4 -> 51.2)
    atc.add_cylinder("concrete_dark", 8.6, 8.1, 1.8, 12, (0.0, 50.3, 0.0), smooth=False)
    atc.add_ring("accent_amber", 7.8, 8.55, 0.38, 12, (0.0, 50.8, 0.0), smooth=False)

    # Roof radar pedestal + rotating surface radar bar
    atc.add_cylinder("concrete_body", 1.5, 1.2, 2.8, 8, (0.0, 52.6, 0.0), smooth=False)
    atc.add_box("radar_white", (9.2, 1.15, 0.65), (0.0, 54.45, 0.0))
    atc.add_box("accent_amber", (2.2, 1.25, 0.72), (0.0, 54.45, 0.0))

    # Dual red aviation beacons perched on roof masts reaching exact y = 58.0 m
    for sx in (-1.0, 1.0):
        atc.add_cylinder("steel_trim", 0.20, 0.12, 6.0, 6, (sx * 5.2, 54.2, 0.0), smooth=True)
        atc.add_dome("beacon_red", 0.44, 0.44, 0.44, segments=6, rings=2, center=(sx * 5.2, 57.56, 0.0), full_sphere=True, smooth=True)

    nodes.append(atc)
    return nodes, mats


# ---------------------------------------------------------------------------
# 33. HIVE Hardened Aircraft Hangar (BENCH-01, 16.0 m height, y = 0, budget 900)
# ---------------------------------------------------------------------------

def build_hive_hardened_hangar() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_vault": Material("HangarConcrete", "#6B737C", metallic=0.06, roughness=0.88),
        "concrete_dark": Material("HangarConcreteDark", "#3B444E", metallic=0.14, roughness=0.82),
        "door_steel": Material("HangarBlastDoor", "#45515E", metallic=0.58, roughness=0.48),
        "hazard_amber": Material(
            "HangarHazardAmber", "#F5B81C", metallic=0.16, roughness=0.38,
            emissive_hex="#D99B10", emissive_strength=0.22,
        ),
        "flood_glow": Material(
            "HangarFloodlight", "#FFF0C2", metallic=0.05, roughness=0.14,
            emissive_hex="#FFE29E", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    hangar = MeshNode("HardenedHangar")

    # Apron foundation slab grounded at y = 0.0
    hangar.add_box("concrete_dark", (34.0, 0.4, 38.0), (0.0, 0.2, 0.0))

    # Arched reinforced concrete barrel vault extruded along Z (z = -16 -> +16)
    segs = 10
    rx = 14.2
    ry = 14.8
    y_base = 0.4
    z0, z1 = -16.0, 16.0
    pr_v = hangar.prim("concrete_vault")
    pr_e = hangar.prim("concrete_dark")

    outer_f: List[Vec3] = []
    outer_b: List[Vec3] = []
    for i in range(segs + 1):
        ang = math.pi * (i / segs)  # 0 (+X) -> pi (-X)
        x = rx * math.cos(ang)
        y = y_base + ry * math.sin(ang)
        outer_f.append((x, y, z1))
        outer_b.append((x, y, z0))

    for i in range(segs):
        mid_x = 0.5 * (outer_f[i][0] + outer_f[i + 1][0])
        mid_y = 0.5 * (outer_f[i][1] + outer_f[i + 1][1]) - y_base
        out_hint = v_norm((mid_x, max(0.15, mid_y), 0.0))
        pr_v.add_quad_flat(outer_b[i], outer_f[i], outer_f[i + 1], outer_b[i + 1], out_hint)
        # Solid end walls (+Z front and -Z rear) via arch fan
        pr_e.add_tri_flat((0.0, y_base, z1), outer_f[i], outer_f[i + 1], (0.0, 0.0, 1.0))
        pr_e.add_tri_flat((0.0, y_base, z0), outer_b[i + 1], outer_b[i], (0.0, 0.0, -1.0))

    # 3 raised exterior concrete reinforcement arch ribs
    for z_r in (-10.0, 0.0, 10.0):
        for i in range(segs):
            hangar.add_oriented_box("concrete_dark", outer_f[i][:2] + (z_r,), outer_f[i + 1][:2] + (z_r,), 1.0, 1.2)

    # Recessed twin sliding steel blast doors (+Z facade) + amber hazard trim
    hangar.add_box("door_steel", (9.2, 10.2, 0.9), (-4.9, 5.5, 16.35))
    hangar.add_box("door_steel", (9.2, 10.2, 0.9), (4.9, 5.5, 16.35))
    hangar.add_box("hazard_amber", (19.6, 0.72, 1.1), (0.0, 10.8, 16.45))
    hangar.add_box("hazard_amber", (0.72, 10.2, 1.05), (-9.8, 5.5, 16.45))
    hangar.add_box("hazard_amber", (0.72, 10.2, 1.05), (9.8, 5.5, 16.45))

    # Rear armored exhaust portal (-Z)
    hangar.add_box("concrete_dark", (12.0, 6.2, 2.2), (0.0, 3.5, -17.0))

    # Twin front apron floodlight poles reaching exact y = 16.0 m
    for sx in (-1.0, 1.0):
        px, pz = sx * 14.8, 18.2
        hangar.add_cylinder("concrete_dark", 0.36, 0.24, 15.1, 6, (px, 7.95, pz), smooth=True)
        hangar.add_box("concrete_dark", (2.4, 0.52, 0.85), (px - sx * 0.6, 15.74, pz))
        hangar.add_box("flood_glow", (2.0, 0.38, 0.55), (px - sx * 0.6, 15.42, pz - 0.15))

    nodes.append(hangar)
    return nodes, mats


# ---------------------------------------------------------------------------
# 34. HIVE Avionics Complex (BENCH-01, 18.0 m height, y = 0, budget 800)
# ---------------------------------------------------------------------------

def build_hive_avionics_complex() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "concrete_base": Material("AvionicsConcrete", "#4A525C", metallic=0.05, roughness=0.90),
        "wall_slate": Material("AvionicsWallSlate", "#53606D", metallic=0.38, roughness=0.58),
        "trim_dark": Material("AvionicsDarkTrim", "#242D37", metallic=0.56, roughness=0.46),
        "door_steel": Material("AvionicsBayDoor", "#3A4654", metallic=0.60, roughness=0.42),
        "glass_band": Material("AvionicsGlassBand", "#163047", metallic=0.80, roughness=0.16),
        "accent_amber": Material(
            "AvionicsAmber", "#F5B81C", metallic=0.16, roughness=0.36,
            emissive_hex="#D99B10", emissive_strength=0.22,
        ),
        "radome_white": Material("AvionicsRadome", "#E6ECF2", metallic=0.12, roughness=0.38),
        "beacon_cyan": Material(
            "AvionicsBeaconCyan", "#3FD0FF", metallic=0.05, roughness=0.16,
            emissive_hex="#3FD0FF", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    cplx = MeshNode("AvionicsComplex")

    # Concrete apron base grounded at y = 0.0
    cplx.add_box("concrete_base", (44.0, 0.45, 26.0), (0.0, 0.225, 0.0))

    # Main calibration hangar bay (-X side)
    cplx.add_box("wall_slate", (30.0, 11.8, 20.0), (-5.5, 6.35, 0.0))
    cplx.add_box("trim_dark", (30.8, 1.1, 20.8), (-5.5, 12.6, 0.0))
    cplx.add_box("trim_dark", (30.4, 0.9, 20.4), (-5.5, 1.2, 0.0))
    # Twin wide staging bay doors (+Z facade)
    for x_d in (-12.5, 1.5):
        cplx.add_box("door_steel", (11.2, 8.2, 0.65), (x_d, 4.55, 10.15))
        cplx.add_box("accent_amber", (11.6, 0.55, 0.9), (x_d, 8.95, 10.3))
        cplx.add_box("trim_dark", (12.0, 0.45, 2.2), (x_d, 9.4, 11.0))

    # Adjacent stepped operations/telemetry annex (+X side)
    cplx.add_box("wall_slate", (11.0, 13.8, 16.5), (15.0, 7.35, -1.5))
    cplx.add_box("trim_dark", (11.6, 0.95, 17.1), (15.0, 14.55, -1.5))
    cplx.add_box("glass_band", (11.25, 2.0, 16.75), (15.0, 11.2, -1.5))
    cplx.add_box("accent_amber", (11.4, 0.45, 16.9), (15.0, 9.8, -1.5))

    # Rooftop small calibration radome + twin comms whip antennas reaching exact y = 18.0 m
    cplx.add_cylinder("trim_dark", 1.85, 1.75, 0.6, 8, (15.0, 15.3, -1.5), smooth=False)
    cplx.add_dome("radome_white", 1.75, 1.75, 1.75, segments=10, rings=4, center=(15.0, 16.25, -1.5), full_sphere=True, smooth=False)
    cplx.add_cylinder("trim_dark", 0.14, 0.08, 2.4, 5, (11.2, 16.2, 4.2), smooth=True)
    cplx.add_dome("beacon_cyan", 0.28, 0.28, 0.28, segments=6, rings=2, center=(11.2, 17.72, 4.2), full_sphere=True, smooth=True)

    nodes.append(cplx)
    return nodes, mats


# ---------------------------------------------------------------------------
# 35. HIVE Runway Edge Light (BENCH-01, 0.8 m height, y = 0, budget 200)
# ---------------------------------------------------------------------------

def build_hive_runway_light() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "base_asphalt": Material("RunwayLightBase", "#343B44", metallic=0.14, roughness=0.84),
        "body_yellow": Material("RunwayLightYellow", "#F2B81B", metallic=0.22, roughness=0.38),
        "metal_dark": Material("RunwayLightRing", "#222A33", metallic=0.72, roughness=0.38),
        "lens_glow": Material(
            "RunwayLightLens", "#FFF1C2", metallic=0.04, roughness=0.10,
            emissive_hex="#FFD970", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    light = MeshNode("RunwayLight")

    # Flush octagonal base collar grounded at y = 0.0
    light.add_cylinder("base_asphalt", 0.42, 0.38, 0.12, 6, (0.0, 0.06, 0.0), smooth=False)
    # Low-profile yellow conical housing + dark clamp neck
    light.add_cylinder("body_yellow", 0.28, 0.16, 0.22, 6, (0.0, 0.23, 0.0), smooth=True, cap_bottom=False)
    light.add_cylinder("metal_dark", 0.13, 0.12, 0.14, 6, (0.0, 0.41, 0.0), smooth=True, cap_bottom=False, cap_top=False)
    # Bright glowing emissive lens dome reaching exact y = 0.80 m
    light.add_dome("lens_glow", 0.135, 0.32, 0.135, segments=8, rings=2, center=(0.0, 0.48, 0.0), smooth=True, cap_bottom=False)
    # Protective low rim band
    light.add_cylinder("metal_dark", 0.155, 0.155, 0.04, 6, (0.0, 0.50, 0.0), smooth=True, cap_bottom=False, cap_top=False)

    nodes.append(light)
    return nodes, mats


# ---------------------------------------------------------------------------
# 36. HIVE Fair-Weather Cloud Cluster (Weather: clear, 55.0 m span, budget 400)
# ---------------------------------------------------------------------------

def build_hive_weather_cloud_fair() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "cloud_sun": Material("CloudFairWhite", "#F7FAFD", metallic=0.0, roughness=0.94),
        "cloud_soft": Material("CloudFairSkyTint", "#D2E2F2", metallic=0.0, roughness=0.96),
    }

    nodes: List[MeshNode] = []
    cloud = MeshNode("WeatherCloudFair")

    # Broad flat-bottomed sculpted cumulus cluster seated at y = 0.0
    # Outer lobes span x = -27.5 -> +27.5 (exact 55.0 m wingspan!)
    lobes = [
        ("cloud_soft", (-19.5, 0.0, 0.0), 8.0, 6.2, 8.8),
        ("cloud_soft", (18.5, 0.0, 1.2), 9.0, 6.8, 9.2),
        ("cloud_sun", (-9.0, 0.0, 2.0), 11.2, 10.5, 11.0),
        ("cloud_sun", (8.5, 0.0, -1.8), 10.8, 9.8, 10.6),
        ("cloud_sun", (0.2, 0.0, 0.4), 12.6, 13.8, 12.0),
    ]
    for mat_name, center, rx, ry, rz in lobes:
        cloud.add_dome(mat_name, rx, ry, rz, segments=9, rings=3, center=center, full_sphere=False, smooth=True, cap_bottom=True)

    nodes.append(cloud)
    return nodes, mats


# ---------------------------------------------------------------------------
# 37. HIVE Storm Cloud Deck Cluster (Weather: rainy, 75.0 m span, budget 450)
# ---------------------------------------------------------------------------

def build_hive_weather_cloud_storm() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "storm_under": Material("CloudStormUnder", "#253140", metallic=0.0, roughness=0.96),
        "storm_mid": Material("CloudStormMid", "#3D4E63", metallic=0.0, roughness=0.95),
        "storm_top": Material("CloudStormRidge", "#5D718A", metallic=0.0, roughness=0.94),
    }

    nodes: List[MeshNode] = []
    storm = MeshNode("WeatherCloudStorm")

    # Heavy layered dark slate-blue anvil deck spanning exact 75.0 m (x = -37.5 -> +37.5)
    lobes = [
        ("storm_under", (-26.0, 0.0, -1.5), 11.5, 6.5, 13.0),
        ("storm_under", (25.5, 0.0, 1.8), 12.0, 7.0, 12.8),
        ("storm_under", (0.0, 0.0, 0.0), 22.0, 7.8, 16.5),
        ("storm_mid", (-13.5, 3.2, 2.2), 14.5, 11.2, 13.2),
        ("storm_mid", (14.0, 3.5, -2.0), 14.2, 11.6, 13.0),
        ("storm_top", (-1.0, 5.5, 0.5), 16.5, 14.8, 14.0),
    ]
    for mat_name, center, rx, ry, rz in lobes:
        storm.add_dome(mat_name, rx, ry, rz, segments=9, rings=3, center=center, full_sphere=False, smooth=True, cap_bottom=True)

    nodes.append(storm)
    return nodes, mats


# ---------------------------------------------------------------------------
# 38. HIVE Translucent Fog Bank (Weather: foggy, 60.0 m span, budget 300)
# ---------------------------------------------------------------------------

def build_hive_weather_fog_bank() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "fog_mist": Material(
            "WeatherFogMist", "#DCE8F0", metallic=0.0, roughness=1.0,
            emissive_hex="#B8CBD9", emissive_strength=0.16,
            alpha=0.28, alpha_mode="BLEND", double_sided=True,
        ),
    }

    nodes: List[MeshNode] = []
    fog = MeshNode("WeatherFogBank")

    # Sculpted wide low-lying translucent mist sheet (exact 60.0 m X wingspan: x = -30 -> +30)
    # Kept as clean non-self-heavy domes so WebGL alpha blending reads softly & evenly.
    fog.add_dome("fog_mist", 30.0, 6.2, 18.0, segments=12, rings=4, center=(0.0, 0.0, 0.0), full_sphere=False, smooth=True, cap_bottom=False)
    fog.add_dome("fog_mist", 17.5, 4.4, 12.0, segments=10, rings=3, center=(-8.5, 0.4, 3.5), full_sphere=False, smooth=True, cap_bottom=False)
    fog.add_dome("fog_mist", 16.0, 4.8, 11.0, segments=10, rings=3, center=(9.5, 0.4, -3.2), full_sphere=False, smooth=True, cap_bottom=False)

    nodes.append(fog)
    return nodes, mats


# ---------------------------------------------------------------------------
# 39. HIVE Instanced Raindrop Streak (Weather: rainy, 3.2 m height, budget 120)
# ---------------------------------------------------------------------------

def build_hive_weather_rain_drop() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "rain_streak": Material(
            "RaindropStreakCyan", "#C8EEFF", metallic=0.08, roughness=0.10,
            emissive_hex="#8AD8FF", emissive_strength=0.68,
            alpha=0.72, alpha_mode="BLEND",
        ),
    }

    nodes: List[MeshNode] = []
    drop = MeshNode("WeatherRainDrop")

    # Elongated aerodynamic teardrop streak (y = 0.0 -> exact 3.20 m), ideal for InstancedMesh
    drop.add_oriented_cylinder("rain_streak", (0.0, 0.0, 0.0), (0.0, 0.42, 0.0), 0.008, 0.088, 5, smooth=True, cap_bottom=True, cap_top=False)
    drop.add_oriented_cylinder("rain_streak", (0.0, 0.42, 0.0), (0.0, 3.20, 0.0), 0.088, 0.006, 5, smooth=True, cap_bottom=False, cap_top=True)

    nodes.append(drop)
    return nodes, mats


# ---------------------------------------------------------------------------
# 40. HIVE Lightning Bolt (Weather: rainy, 110.0 m height, budget 250)
# ---------------------------------------------------------------------------

def build_hive_weather_lightning_bolt() -> Tuple[List[MeshNode], Dict[str, Material]]:
    mats = {
        "bolt_core": Material(
            "LightningPlasmaCore", "#F0FCFF", metallic=0.02, roughness=0.08,
            emissive_hex="#8CEBFF", emissive_strength=1.00,
        ),
    }

    nodes: List[MeshNode] = []
    bolt = MeshNode("WeatherLightningBolt")

    # Main jagged trunk descending from y = 110.0 m to y = 0.0 m
    trunk_pts: List[Vec3] = [
        (0.0, 110.0, 0.0),
        (5.5, 92.0, 2.2),
        (-4.8, 76.0, -1.8),
        (6.4, 58.0, 2.6),
        (-3.2, 41.0, -1.2),
        (4.6, 22.0, 1.5),
        (-1.4, 0.0, 0.0),
    ]
    trunk_radii = [1.55, 1.38, 1.22, 1.05, 0.88, 0.72, 0.48]
    for i in range(len(trunk_pts) - 1):
        bolt.add_oriented_cylinder(
            "bolt_core", trunk_pts[i], trunk_pts[i + 1],
            trunk_radii[i], trunk_radii[i + 1], 5,
            smooth=True, cap_bottom=(i == len(trunk_pts) - 2), cap_top=(i == 0),
        )

    # 3 dramatic secondary plasma fork branches
    branches: List[Tuple[List[Vec3], List[float]]] = [
        ([trunk_pts[1], (15.0, 74.0, 6.2), (19.5, 58.0, 8.0)], [0.82, 0.50, 0.18]),
        ([trunk_pts[2], (-14.8, 60.0, -5.8), (-18.2, 46.0, -7.2)], [0.76, 0.44, 0.16]),
        ([trunk_pts[4], (-12.2, 26.0, 3.8), (-15.0, 15.0, 5.2)], [0.64, 0.36, 0.14]),
    ]
    for pts, rads in branches:
        for i in range(len(pts) - 1):
            bolt.add_oriented_cylinder(
                "bolt_core", pts[i], pts[i + 1],
                rads[i], rads[i + 1], 4,
                smooth=True, cap_bottom=(i == len(pts) - 2), cap_top=False,
            )

    nodes.append(bolt)
    return nodes, mats


# ---------------------------------------------------------------------------
# Asset Registry & CLI
# ---------------------------------------------------------------------------

ASSET_SPECS = [
    {
        "id": "hive_drone_leader",
        "filename": "hive_drone_leader.glb",
        "builder": build_hive_drone_leader,
        "triangleBudget": 1500,
    },
    {
        "id": "hive_drone_scout",
        "filename": "hive_drone_scout.glb",
        "builder": build_hive_drone_scout,
        "triangleBudget": 1000,
    },
    {
        "id": "hive_drone_heavy",
        "filename": "hive_drone_heavy.glb",
        "builder": build_hive_drone_heavy,
        "triangleBudget": 1800,
    },
    {
        "id": "hive_landing_pad",
        "filename": "hive_landing_pad.glb",
        "builder": build_hive_landing_pad,
        "triangleBudget": 800,
    },
    {
        "id": "hive_relay_tower",
        "filename": "hive_relay_tower.glb",
        "builder": build_hive_relay_tower,
        "triangleBudget": 1200,
    },
    {
        "id": "hive_building_skyscraper",
        "filename": "hive_building_skyscraper.glb",
        "builder": build_hive_building_skyscraper,
        "triangleBudget": 1000,
    },
    {
        "id": "hive_building_deco",
        "filename": "hive_building_deco.glb",
        "builder": build_hive_building_deco,
        "triangleBudget": 1000,
    },
    {
        "id": "hive_building_helipad",
        "filename": "hive_building_helipad.glb",
        "builder": build_hive_building_helipad,
        "triangleBudget": 1000,
    },
    {
        "id": "hive_building_rotunda",
        "filename": "hive_building_rotunda.glb",
        "builder": build_hive_building_rotunda,
        "triangleBudget": 1200,
    },
    {
        "id": "hive_tree_deciduous",
        "filename": "hive_tree_deciduous.glb",
        "builder": build_hive_tree_deciduous,
        "triangleBudget": 600,
    },
    {
        "id": "hive_tree_conifer",
        "filename": "hive_tree_conifer.glb",
        "builder": build_hive_tree_conifer,
        "triangleBudget": 500,
    },
    {
        "id": "hive_grass_tuft",
        "filename": "hive_grass_tuft.glb",
        "builder": build_hive_grass_tuft,
        "triangleBudget": 200,
    },
    {
        "id": "hive_street_lamp",
        "filename": "hive_street_lamp.glb",
        "builder": build_hive_street_lamp,
        "triangleBudget": 400,
    },
    {
        "id": "hive_park_fountain",
        "filename": "hive_park_fountain.glb",
        "builder": build_hive_park_fountain,
        "triangleBudget": 900,
    },
    {
        "id": "hive_rock_boulder",
        "filename": "hive_rock_boulder.glb",
        "builder": build_hive_rock_boulder,
        "triangleBudget": 400,
    },
    {
        "id": "hive_mountain_peak",
        "filename": "hive_mountain_peak.glb",
        "builder": build_hive_mountain_peak,
        "triangleBudget": 900,
    },
    {
        "id": "hive_industrial_tank",
        "filename": "hive_industrial_tank.glb",
        "builder": build_hive_industrial_tank,
        "triangleBudget": 800,
    },
    {
        "id": "hive_wind_turbine",
        "filename": "hive_wind_turbine.glb",
        "builder": build_hive_wind_turbine,
        "triangleBudget": 1000,
    },
    {
        "id": "hive_radar_radome",
        "filename": "hive_radar_radome.glb",
        "builder": build_hive_radar_radome,
        "triangleBudget": 900,
    },
    {
        "id": "hive_rescue_tent",
        "filename": "hive_rescue_tent.glb",
        "builder": build_hive_rescue_tent,
        "triangleBudget": 300,
    },
    {
        "id": "hive_flare_stack",
        "filename": "hive_flare_stack.glb",
        "builder": build_hive_flare_stack,
        "triangleBudget": 900,
    },
    {
        "id": "hive_distillation_col",
        "filename": "hive_distillation_col.glb",
        "builder": build_hive_distillation_col,
        "triangleBudget": 1000,
    },
    {
        "id": "hive_hortonsphere",
        "filename": "hive_hortonsphere.glb",
        "builder": build_hive_hortonsphere,
        "triangleBudget": 900,
    },
    {
        "id": "hive_compressor_hall",
        "filename": "hive_compressor_hall.glb",
        "builder": build_hive_compressor_hall,
        "triangleBudget": 800,
    },
    {
        "id": "hive_substation",
        "filename": "hive_substation.glb",
        "builder": build_hive_substation,
        "triangleBudget": 800,
    },
    {
        "id": "hive_pipe_rack",
        "filename": "hive_pipe_rack.glb",
        "builder": build_hive_pipe_rack,
        "triangleBudget": 600,
    },
    {
        "id": "hive_oil_rig",
        "filename": "hive_oil_rig.glb",
        "builder": build_hive_oil_rig,
        "triangleBudget": 1600,
    },
    {
        "id": "hive_support_vessel",
        "filename": "hive_support_vessel.glb",
        "builder": build_hive_support_vessel,
        "triangleBudget": 1200,
    },
    {
        "id": "hive_channel_buoy_port",
        "filename": "hive_channel_buoy_port.glb",
        "builder": build_hive_channel_buoy_port,
        "triangleBudget": 400,
    },
    {
        "id": "hive_channel_buoy_stbd",
        "filename": "hive_channel_buoy_stbd.glb",
        "builder": build_hive_channel_buoy_stbd,
        "triangleBudget": 400,
    },
    {
        "id": "hive_subsea_wellhead",
        "filename": "hive_subsea_wellhead.glb",
        "builder": build_hive_subsea_wellhead,
        "triangleBudget": 400,
    },
    {
        "id": "hive_atc_tower",
        "filename": "hive_atc_tower.glb",
        "builder": build_hive_atc_tower,
        "triangleBudget": 1100,
    },
    {
        "id": "hive_hardened_hangar",
        "filename": "hive_hardened_hangar.glb",
        "builder": build_hive_hardened_hangar,
        "triangleBudget": 900,
    },
    {
        "id": "hive_avionics_complex",
        "filename": "hive_avionics_complex.glb",
        "builder": build_hive_avionics_complex,
        "triangleBudget": 800,
    },
    {
        "id": "hive_runway_light",
        "filename": "hive_runway_light.glb",
        "builder": build_hive_runway_light,
        "triangleBudget": 200,
    },
    {
        "id": "hive_weather_cloud_fair",
        "filename": "hive_weather_cloud_fair.glb",
        "builder": build_hive_weather_cloud_fair,
        "triangleBudget": 400,
    },
    {
        "id": "hive_weather_cloud_storm",
        "filename": "hive_weather_cloud_storm.glb",
        "builder": build_hive_weather_cloud_storm,
        "triangleBudget": 450,
    },
    {
        "id": "hive_weather_fog_bank",
        "filename": "hive_weather_fog_bank.glb",
        "builder": build_hive_weather_fog_bank,
        "triangleBudget": 300,
    },
    {
        "id": "hive_weather_rain_drop",
        "filename": "hive_weather_rain_drop.glb",
        "builder": build_hive_weather_rain_drop,
        "triangleBudget": 120,
    },
    {
        "id": "hive_weather_lightning_bolt",
        "filename": "hive_weather_lightning_bolt.glb",
        "builder": build_hive_weather_lightning_bolt,
        "triangleBudget": 250,
    },
]


def parse_args(argv: Optional[Sequence[str]] = None) -> argparse.Namespace:
    default_out = Path(__file__).resolve().parents[2] / "public" / "assets" / "models"
    parser = argparse.ArgumentParser(
        prog="generate_glb_assets.py",
        description="Generate spec-compliant low-poly binary glTF 2.0 (.glb) PBR assets for HIVE.",
        epilog=(
            "Examples:\n"
            "  python3 blender/scripts/generate_glb_assets.py\n"
            "  python3 blender/scripts/generate_glb_assets.py --verify --json\n"
            "  python3 blender/scripts/generate_glb_assets.py --asset hive_drone_leader --json\n"
            "  python3 blender/scripts/generate_glb_assets.py --output-dir /tmp/models --dry-run"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=default_out,
        help="Directory to write .glb files into (default: %(default)s)",
    )
    parser.add_argument(
        "--asset",
        action="append",
        dest="assets",
        choices=[s["id"] for s in ASSET_SPECS],
        help="Generate only the specified asset ID (repeatable). Defaults to all 40 assets.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Build and validate all assets in memory without writing files.",
    )
    parser.add_argument(
        "--verify",
        action="store_true",
        help="Re-read and strictly validate each written .glb file from disk.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit machine-readable JSON summary to stdout.",
    )
    parser.add_argument(
        "-q", "--quiet",
        action="store_true",
        help="Suppress progress output; only print errors.",
    )
    return parser.parse_args(argv)


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = parse_args(argv)
    selected = (
        [s for s in ASSET_SPECS if s["id"] in set(args.assets)]
        if args.assets
        else list(ASSET_SPECS)
    )

    if not args.dry_run:
        try:
            args.output_dir.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            print(
                f"Error: cannot create output directory '{args.output_dir}': {exc}\n"
                "Fix: pass a writable directory via --output-dir or fix directory permissions.",
                file=sys.stderr,
            )
            return 1

    results: List[Dict] = []
    try:
        for spec in selected:
            nodes, mats = spec["builder"]()
            glb_bytes = build_glb(spec["id"], nodes, mats)
            stats = validate_glb(glb_bytes, triangle_budget=spec["triangleBudget"])
            out_path = args.output_dir / spec["filename"]
            if not args.dry_run:
                tmp_path = out_path.with_suffix(".glb.tmp")
                tmp_path.write_bytes(glb_bytes)
                os.replace(tmp_path, out_path)
                if args.verify:
                    disk_bytes = out_path.read_bytes()
                    if disk_bytes != glb_bytes:
                        raise ValueError(f"Disk round-trip mismatch for {out_path}")
                    stats = validate_glb(disk_bytes, triangle_budget=spec["triangleBudget"])
            entry = {
                "id": spec["id"],
                "path": str(out_path),
                "written": not args.dry_run,
                "verified": bool(args.verify),
                "triangleBudget": spec["triangleBudget"],
                **stats,
            }
            results.append(entry)
    except Exception as exc:
        print(
            f"Error: GLB generation/validation failed: {exc}\n"
            "Fix: inspect geometry parameters in blender/scripts/generate_glb_assets.py and re-run.",
            file=sys.stderr,
        )
        return 1

    if args.json:
        print(json.dumps({"ok": True, "dryRun": args.dry_run, "verified": args.verify, "assets": results}, indent=2))
    elif not args.quiet:
        mode = "Validated (dry-run)" if args.dry_run else f"Generated in {args.output_dir}"
        total_kb = sum(r["bytes"] for r in results) / 1024.0
        print(f"HIVE Full-World GLB Assets ({len(results)} assets, {total_kb:.1f} KB total) — {mode}")
        for r in results:
            bmin = r["bboxMin"]
            bmax = r["bboxMax"]
            span = r["spanMeters"]
            print(
                f"  OK {r['id']:<25} {r['bytes']/1024:5.1f} KB  "
                f"tris={r['triangles']:4d}/{r['triangleBudget']:<4d}  "
                f"verts={r['vertices']:4d}  mats={r['materials']}  "
                f"span=({span[0]:.2f}, {span[1]:.2f}, {span[2]:.2f})m  "
                f"min=({bmin[0]:.2f},{bmin[1]:.2f},{bmin[2]:.2f}) "
                f"max=({bmax[0]:.2f},{bmax[1]:.2f},{bmax[2]:.2f})"
            )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
