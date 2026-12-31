"use client";

import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { halfWidth } from "@/lib/seats";
import type { Seat, Trip } from "@/lib/types";
import type { Rig } from "./CameraRig";

export type XYZ = [number, number, number];
const pi = Math.PI;
const sides = [-1, 1];
const ink = "#10161f",
  metal = "#8793a2",
  trim = "#d9c194",
  glass = "#12212f";

// Bake fixed details into a single vertex-coloured mesh per moving part.
export class Parts {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];

  add(g: T.BufferGeometry, hex: string, at: XYZ = [0, 0, 0], rot: XYZ = [0, 0, 0]) {
    const c = new T.Color(hex);
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)));
    g.translate(...at);
    const p = g.getAttribute("position"),
      n = g.getAttribute("normal");
    const index = g.getIndex();
    for (let j = 0; j < (index?.count ?? p.count); j++) {
      const i = index ? index.getX(j) : j;
      this.positions.push(p.getX(i), p.getY(i), p.getZ(i));
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      this.colors.push(c.r, c.g, c.b);
    }
    g.dispose();
  }

  box(at: XYZ, size: XYZ, hex: string, radius = 0, rot: XYZ = [0, 0, 0]) {
    const g = radius ? new RoundedBoxGeometry(...size, 1, radius) : new T.BoxGeometry(...size);
    this.add(g, hex, at, rot);
  }

  cylinder(at: XYZ, r: number, length: number, hex: string, axis: "x" | "y" | "z" = "y", segments = 20) {
    const rot: XYZ = axis === "x" ? [0, 0, pi / 2] : axis === "z" ? [pi / 2, 0, 0] : [0, 0, 0];
    this.add(new T.CylinderGeometry(r, r, length, segments), hex, at, rot);
  }

  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, hex: string) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.computeVertexNormals();
    this.add(g, hex);
  }

  geometry() {
    const g = new T.BufferGeometry();
    for (const [key, data] of [
      ["position", this.positions],
      ["normal", this.normals],
      ["color", this.colors],
    ] as const) {
      g.setAttribute(key, new T.Float32BufferAttribute(data, 3));
    }
    g.computeBoundingSphere();
    return g;
  }

  mesh(parent: T.Object3D, luminous = false, metallic = 0.26) {
    const props = { vertexColors: true, side: T.DoubleSide };
    const m = luminous
      ? new T.MeshBasicMaterial(props)
      : new T.MeshStandardMaterial({ ...props, metalness: metallic, roughness: 0.39 });
    const mesh = new T.Mesh(this.geometry(), m);
    parent.add(mesh);
    return mesh;
  }
}

export function dimensions(trip: Trip) {
  const rows = trip.seats.filter((s) => s.window && s.x < 0);
  const last = rows[rows.length - 1];
  const span = last.z + last.pitch / 2;
  const w = halfWidth[trip.mode];
  const h = trip.mode === "Air" ? 2.44 : trip.mode === "Rail" ? 2.54 : 2.28;
  const end = span + 0.55;
  return { rows, span, w, h, end };
}

function rounded(path: T.Path, x: number, y: number, w: number, h: number, r: number) {
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
  path.closePath();
}

function panel(shape: T.Shape, depth: number) {
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
}

export function aperture(mode: Trip["mode"], row: Seat) {
  const air = mode === "Air",
    coach = mode === "Coach";
  return {
    width: air ? 0.39 : row.pitch - 0.19,
    height: air ? 0.57 : coach ? 1.08 : 0.84,
    y: air ? 1.19 : 1.24,
    r: air ? 0.184 : 0.105,
  };
}

// Sweep orthogonal cross-sections along the longitudinal axis.
type Section = [z: number, rx: number, centre: number, ry: number];
function loft(
  part: Parts,
  sections: Section[],
  color: string,
  power: number,
  start = 0,
  end = 2 * pi,
  slices = 36,
) {
  const curve = (s: number) => Math.sign(s) * Math.pow(Math.abs(s), power);
  function point([z, w, y, h]: Section, i: number): XYZ {
    const a = start + ((end - start) * i) / slices;
    return [curve(Math.cos(a)) * w, y + curve(Math.sin(a)) * h, z];
  }
  for (let j = 1; j < sections.length; j++) {
    const a = sections[j - 1],
      b = sections[j];
    for (let i = 0; i < slices; i++) {
      part.quad(point(a, i), point(a, i + 1), point(b, i + 1), point(b, i), color);
    }
  }
}

function aircraft(p: Parts, lights: Parts, w: number, end: number) {
  const skin = "#8195a8";
  for (const z of [-end, end]) {
    p.box([0, 0.91, z], [w * 1.89, 2.69, 0.11], skin, 0.05);
  }
  loft(
    p,
    [
      [-end - 3.45, 0.01, 0.55, 0.01],
      [-end - 3.12, 0.95, 0.58, 0.66],
      [-end - 2.43, 1.46, 0.72, 1.12],
      [-end - 1.2, 1.78, 0.85, 1.49],
      [-end, w, 0.89, 1.55],
    ],
    skin,
    0.88,
  );
  loft(
    p,
    [
      [end, w, 0.89, 1.55],
      [end + 1.25, 1.56, 1.05, 1.32],
      [end + 4.9, 0.18, 1.54, 0.18],
      [end + 5, 0.01, 1.54, 0.01],
    ],
    skin,
    0.9,
  );
  loft(
    p,
    [
      [-end - 2.8, 1.28, 0.68, 0.98],
      [-end - 2.15, 1.63, 0.8, 1.28],
    ],
    glass,
    0.88,
    0.29,
    pi - 0.29,
  );
  for (const s of sides) {
    p.quad(
      [0, 1.9, end - 0.8],
      [0, 2.2, end + 3],
      [0, 5.12, end + 4.2],
      [0, 5.12, end + 3.16],
      "#246e65",
    );
    p.quad([0, 3, end + 1.05], [0, 3.28, end + 1.27], [0, 4.47, end + 4], [0, 4.16, end + 3.87], trim);
    p.quad(
      [0, 1.64, end + 1],
      [4.1 * s, 1.91, end + 3.8],
      [4.1 * s, 1.91, end + 4.42],
      [0, 1.64, end + 3.5],
      skin,
    );
    const a: XYZ = [s * 1.24, 0.11, -2.1],
      b: XYZ = [s * 10.55, 0.94, 2.36];
    const c: XYZ = [s * 10.55, 0.94, 3.36],
      d: XYZ = [s * 1.24, 0.11, 2.25];
    p.quad(a, b, c, d, "#adbbc9");
    p.quad(a, b, [b[0], 0.81, 2.47], [a[0], -0.22, -1.7], metal);
    p.quad(b, c, [s * 10.83, 1.96, 3.68], [s * 10.83, 1.96, 3.29], "#1a6b60");
    for (let j = 1; j <= 4; j++) {
      const x = s * (1.24 + j * 1.86);
      p.box([x, 0.12 + j * 0.166, 0.12 + j * 0.55], [0.024, 0.012, 4.08 - j * 0.64], metal);
    }
    p.box([s * 4.22, -0.08, -0.64], [0.24, 0.96, 1.85], skin, 0.07);
    const engine = new Parts();
    loft(
      engine,
      [
        [-2.87, 0.7, -0.57, 0.7],
        [-2.7, 0.77, -0.57, 0.77],
        [-1.21, 0.73, -0.57, 0.73],
        [-0.45, 0.52, -0.57, 0.52],
      ],
      "#536e82",
      1,
    );
    const g = engine.geometry().translate(s * 4.22, 0, 0);
    p.add(g, "#54748a");
    p.cylinder([s * 4.22, -0.57, -2.87], 0.71, 0.1, metal, "z", 36);
    p.cylinder([s * 4.22, -0.57, -2.94], 0.626, 0.05, "#101720", "z", 32);
    p.cylinder([s * 4.22, -0.57, -2.98], 0.119, 0.16, metal, "z");
    for (let i = 0; i < 18; i++) {
      const angle = (i * pi) / 9;
      p.box(
        [s * 4.22 + 0.36 * Math.cos(angle), -0.57 + 0.36 * Math.sin(angle), -2.98],
        [0.486, 0.039, 0.025],
        "#465262",
        0,
        [0, 0, angle],
      );
    }
    lights.box(b, [0.11, 0.13, 0.18], s < 0 ? "#fc6351" : "#6effbf");
  }
}

function rail(p: Parts, lights: Parts, w: number, h: number, end: number) {
  const nose: Section[] = [
    [-end - 3.66, 0.01, 0.23, 0.01],
    [-end - 3.55, 0.72, 0.24, 0.35],
    [-end - 3.22, 1.11, 0.31, 0.58],
    [-end - 2.6, 1.29, 0.46, 0.78],
    [-end - 1.75, 1.4, 0.78, 1.08],
    [-end - 0.8, 1.44, 1.02, 1.32],
    [-end, w, 1.1, h - 1.1],
  ];
  loft(p, nose, "#77949c", 0.55);
  const windshield: Section[] = nose
    .slice(3, 6)
    .map(([z, x, y, r]) => [z - 0.025, x + 0.015, y + 0.018, r + 0.02]);
  loft(p, windshield, "#11202c", 0.55, 0.41, pi - 0.41);
  for (const s of sides) {
    p.quad(
      [s * w, 0.52, -end],
      [s * 1.3, 0.41, -end - 2.6],
      [s * 1.3, 0.17, -end - 2.6],
      [s * w, 0.11, -end],
      "#21605b",
    );
    lights.box([s * 0.86, 0.49, -end - 3.41], [0.39, 0.085, 0.079], "#efffff", 0.03, [0, -s * 0.36, 0]);
    for (const z of [-end + 1.1, end - 1.1]) {
      p.box([s * 0.91, -0.52, z], [0.42, 0.35, 2.42], ink, 0.09);
      for (const o of [-0.78, 0.78]) {
        p.cylinder([s * 1.08, -0.62, z + o], 0.36, 0.2, ink, "x");
        p.cylinder([s * 1.19, -0.62, z + o], 0.24, 0.04, metal, "x");
      }
    }
    p.box([s * 1.07, -1.006, 0], [0.094, 0.085, 2 * end + 8], metal);
  }
  p.box([0, 1.08, end + 0.07], [2 * w, 2.87, 0.18], "#42616c", 0.087);
}

function coach(p: Parts, lights: Parts, w: number, end: number) {
  const z = -end - 0.93;
  p.box([0, -0.48, -0.41], [2 * w, 1.18, 2 * end + 1.06], "#32535c", 0.22);
  p.box([0, 0.19, z + 0.14], [2 * w, 0.48, 0.39], "#527784", 0.115);
  p.box([0, 2.08, z + 0.39], [2 * w, 0.32, 0.86], "#334251", 0.14);
  p.box([0, 1.04, end], [w * 2, 2.26, 0.15], "#334756", 0.06);
  p.box([0, 0.28, z + 0.28], [2.35, 0.32, 0.71], ink, 0.11);

  p.box([0, 1.103, z + 0.26], [0.05, 1.82, 0.04], metal, 0, [0.15, 0, 0]);
  for (const s of sides) {
    p.box([s * (w - 0.065), 1.17, z + 0.18], [0.14, 1.92, 0.24], ink, 0.06, [0.15, 0, 0]);
    p.box([s * (w + 0.15), 1.83, z + 0.21], [0.49, 0.083, 0.1], metal, 0.034);
    p.box([s * (w + 0.33), 1.49, z + 0.21], [0.145, 0.68, 0.23], ink, 0.062);
    for (const a of [-end + 1.77, end - 1.98, end - 0.83]) {
      p.cylinder([s * (w - 0.08), -0.91, a], 0.49, 0.3, "#0b0d11", "x", 32);
      p.cylinder([s * (w + 0.08), -0.91, a], 0.285, 0.04, metal, "x");
      p.cylinder([s * (w + 0.107), -0.91, a], 0.16, 0.03, ink, "x");
    }
    lights.box([s * 0.91, -0.31, z - 0.074], [0.5, 0.105, 0.075], "#efffff", 0.034);
    for (let i = 0; i < 4; i++)
      p.box([s * (w + 0.005), -0.49, -2.94 + i * 1.45], [0.015, 0.92, 0.025], ink);
  }
}

export function buildVehicle(parent: T.Object3D, trip: Trip) {
  const { rows, w, h, end } = dimensions(trip);
  const air = trip.mode === "Air",
    bus = trip.mode === "Coach";
  const skin = air ? "#93a7b9" : bus ? "#466071" : "#799099";
  const lower = air ? -0.66 : bus ? -1.09 : -0.37;
  const roofY = air ? 1.63 : bus ? 1.91 : 1.85;
  const body = new Parts(),
    glow = new Parts(),
    cap = new Parts(),
    platform = new Parts();
  if (air) aircraft(body, glow, w, end);
  else if (bus) coach(body, glow, w, end);
  else rail(body, glow, w, h, end);
  if (!bus) {
    body.box([0, 1, -end], [w * 1.94, 2.05, 0.09], "#394658");
    body.box([0, 1, end], [w * 1.94, 2.05, 0.09], "#354155");
    for (const z of [-end + 0.055, end - 0.055]) {
      body.box([0, 1, z], [0.91, 2, 0.062], "#1c2633", 0.02);
      body.box([0, 1.44, z * 0.998], [0.53, 0.54, 0.065], "#101622", 0.022);
      glow.box([0, 1.89, z * 0.997], [0.33, 0.038, 0.07], "#bcffda");
    }
  }
  loft(
    cap,
    [
      [-end, w, roofY, h - roofY],
      [end, w, roofY, h - roofY],
    ],
    skin,
    air ? 1 : 0.48,
    0,
    pi,
    28,
  );
  if (!bus)
    loft(
      body,
      [
        [-end, w, 0, -lower],
        [end, w, 0, -lower],
      ],
      skin,
      air ? 1 : 0.57,
      pi,
      2 * pi,
    );
  platform.box([0, -0.067, 0], [w * 2, 0.127, end * 2], "#202736");
  platform.box([0, 0.003, 0], [0.56, 0.012, end * 2], "#43505e");
  for (const s of sides) platform.box([s * 0.276, 0.014, 0], [0.016, 0.008, end * 2], trim);
  const floor = platform.mesh(parent),
    base = body.mesh(parent),
    headlamps = glow.mesh(parent, true);
  const roof = cap.mesh(parent);
  const wind = new Parts();
  if (bus) wind.box([0, 1.07, -end - 0.72], [2 * w - 0.2, 1.63, 0.04], glass, 0, [0.15, 0, 0]);
  const windshield = bus ? wind.mesh(parent) : null;
  const flanks = sides.map((s) => {
    const wall = new Parts(),
      lockers = new Parts(),
      bulbs = new Parts(),
      panes = new Parts();
    const profile = new T.Shape();
    rounded(profile, -end, 0, end * 2, roofY, 0.018);
    for (const row of rows) {
      const { width, height, y, r } = aperture(trip.mode, row);
      const u = -s * row.z - width / 2,
        v = y - height / 2;
      const hole = new T.Path();
      rounded(hole, u, v, width, height, r);
      profile.holes.push(hole);
      const ring = new T.Shape(),
        opening = new T.Path();
      rounded(ring, u - 0.052, v - 0.053, width + 0.104, height + 0.106, r + 0.05);
      rounded(opening, u + 0.012, v + 0.012, width - 0.024, height - 0.024, r - 0.012);
      ring.holes.push(opening);
      wall.add(panel(ring, 0.116), metal, [s * (w - 0.091), 0, 0], [0, (s * pi) / 2, 0]);
      for (let j = 0; j < 7; j++) {
        const color = bus
          ? ["#334354", "#465264", "#526979", "#6a8293", "#6e8495", "#4b6273", "#273746"]
          : ["#634e3e", "#8e7158", "#bfa183", "#d8b990", "#e3d4af", "#eadabd", "#79675a"];
        panes.box(
          [s * (w - 0.034), y + (height * (j - 3)) / 7, row.z],
          [0.018, height / 7 + 0.001, width],
          color[j],
        );
      }
      if (!air) {
        panes.box([s * (w - 0.016), y - 0.23, row.z], [0.018, 0.27, width * 0.31], "#5e5855");
        wall.box([s * (w + 0.006), 0.294, row.z - row.pitch / 2], [0.018, 0.54, 0.012], "#354456");
      }
      lockers.box(
        [s * (w - (air ? 0.381 : 0.299)), roofY + 0.085, row.z],
        [0.54, 0.32, row.pitch - 0.019],
        "#566478",
        0.075,
        [0, 0, s * 0.14],
      );
      lockers.box([s * (w - 0.572), roofY + 0.068, row.z], [0.032, 0.035, 0.16], trim);
      bulbs.box([s * (w - 0.29), roofY - 0.117, row.z], [0.105, 0.022, 0.145], "#ffe3bb");
      if (bus) wall.box([s * (w - 0.1), 1.2, row.z - row.pitch / 2], [0.087, 1.2, 0.117], ink);
    }
    wall.add(panel(profile, 0.073), skin, [s * (w - 0.073), 0, 0], [0, (s * pi) / 2, 0]);
    wall.box([s * (w + 0.008), 0.355, 0], [0.021, 0.296, end * 2], "#155456");
    wall.box([s * (w + 0.013), 0.55, 0], [0.025, 0.036, end * 2], trim);
    wall.box([s * (w - 0.09), 0.59, 0], [0.08, 0.055, end * 2], "#414b58");
    bulbs.box([s * (w - 0.594), roofY - 0.011, 0], [0.042, 0.039, end * 2], "#fff5e5");
    bulbs.box([s * 0.236, h - 0.12, 0], [0.053, 0.025, end * 2], "#dceaff");
    return {
      s,
      wall: wall.mesh(parent),
      bins: lockers.mesh(parent),
      strip: bulbs.mesh(parent, true),
      panes: panes.mesh(parent, true),
    };
  });
  return (rig: Rig, lamp: T.Color) => {
    const u = rig.open;
    floor.scale.set(1 + 0.45 * u, 1, 1 + 0.18 * u);
    roof.position.set(0, 3 * u, 0);
    roof.scale.x = Math.max(0.001, 1 - u * 1.22);
    roof.visible = u < 0.817;
    base.position.y = headlamps.position.y = -2.3 * u;
    base.visible = headlamps.visible = u < 0.87;
    if (windshield) windshield.visible = !rig.interior && u < 0.035;
    for (const { s, wall, bins, strip, panes } of flanks) {
      wall.position.set(s * u * (w * 0.65 + 1.8), 0.26 * u, 0);
      wall.rotation.z = -s * u * 1.03;
      bins.position.set(s * u * (w * 0.82 + 1.45), 1.86 * u, 0);
      strip.position.set(s * u * (w * 1.25 + 1.46), 2.96 * u, 0);
      strip.material.color.copy(lamp);
      panes.visible = !rig.interior && u < 0.035;
      panes.material.color.copy(lamp).multiplyScalar(0.82);
    }
  };
}
