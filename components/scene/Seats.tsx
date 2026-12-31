"use client";

import * as T from "three";
import type { Seat, Trip } from "@/lib/types";
import type { Rig } from "./CameraRig";
import { Parts } from "./Vehicle";
import type { CabinProps } from "./Cabin";

export function seatPoint(seat: Seat, open: number, out: T.Vector3) {
  return out.set(seat.x * (1 + 0.45 * open), 0.09 * open, seat.z * (1 + 0.18 * open));
}

function seatShape(s: Seat, mode: Trip["mode"]) {
  const p = new Parts();
  const berth = s.cabin === "AC Berth";
  const width = berth ? 0.86 : s.window && s.aisle ? 0.72 : mode === "Coach" ? 0.46 : 0.49;
  const premium = s.pitch > 1;
  const leather = premium ? "#e5e6e8" : "#bec8d2";
  const arm = width / 2 - 0.018;
  const depth = berth ? 1.73 : 0.455;
  const z = berth ? -0.03 : 0;
  p.box([0, 0.22, z], [width * 0.67, 0.4, depth * 0.81], "#424956");
  p.box([0, 0.405, z], [width, 0.145, depth], leather, 0.054);
  if (berth) {
    p.box([0, 0.526, 0.67], [width - 0.07, 0.117, 0.33], "#fff4d9", 0.054);
    p.box([0, 0.502, -0.54], [width, 0.061, 0.63], "#8499a7");
    p.box([0, 0.68, 0.86], [width, 0.66, 0.057], "#66798a");
  } else {
    const a = mode === "Coach" ? 0.165 : 0.106;
    p.box([0, 0.85, 0.203], [width - 0.039, 0.966, 0.122], "#6b7985", 0.05, [a, 0, 0]);
    p.box([0, 0.829, 0.137], [width - 0.067, 0.816, 0.117], leather, 0.057, [a, 0, 0]);
    p.box([0, 1.198, 0.126], [width - 0.091, 0.26, 0.135], "#f0f4fc", 0.061, [a, 0, 0]);
    p.box([0, 1.228, 0.056], [width * 0.53, 0.018, 0.012], "#ffe8b2");
    p.box([0, 0.87, 0.276], [width * 0.742, 0.306, 0.033], "#a5bac6", 0, [a, 0, 0]);
    p.box([0, 1.028, 0.308], [0.087, 0.028, 0.019], "#e0e3df");
    p.box([0, 0.613, 0.263], [width * 0.74, 0.177, 0.03], "#465061");
    for (const side of [-1, 1]) {
      p.box([arm * side, 0.63, 0.006], [0.048, 0.079, 0.42], "#899aa9", 0.021);
      p.box([arm * side, 0.53, 0.124], [0.038, 0.17, 0.072], "#48535f");
      p.box([side * (arm - 0.045), 0.83, 0.07], [0.038, 0.566, 0.055], "#9cabb2", 0, [a, 0, 0]);
    }
  }
  return p.geometry();
}

const colors = {
  "AC Berth": "#ba9f76",
  "AC Seat": "#73a99d",
  Snigdha: "#7a97ba",
  "Shovan Chair": "#6c8095",
  First: "#c7ae8c",
  Business: "#659f9a",
  Economy: "#6f89a8",
};

export function buildSeats(parent: T.Object3D, trip: Trip) {
  const batches = new Map<string, Seat[]>();
  for (const seat of trip.seats) {
    const key = seat.cabin + String(seat.window && seat.aisle);
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key)!.push(seat);
  }
  const groups = Array.from(batches.values(), (seats) => {
    const mesh = new T.InstancedMesh(
      seatShape(seats[0], trip.mode),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, side: T.DoubleSide }),
      seats.length,
    );
    mesh.frustumCulled = false;
    mesh.userData.seats = seats;
    parent.add(mesh);
    return { mesh, seats };
  });
  const m = new T.Matrix4(),
    pos = new T.Vector3(),
    tint = new T.Color();
  let previous = -1,
    lastColor = "";
  return (rig: Rig, props: CabinProps, hover: string | null) => {
    const selected = props.selected?.map((s) => s.code) ?? [];
    const key = [
      rig.flight > 0.97,
      hover,
      props.cabin,
      props.view.windowOnly,
      props.view.preview,
      ...selected,
    ].join("|");
    if (rig.open === previous && key === lastColor) return;
    for (const { mesh, seats } of groups) {
      seats.forEach((s, i) => {
        const denied =
          (props.view.windowOnly && !s.window) ||
          (props.cabin && props.cabin !== "All" && props.cabin !== s.cabin);
        const color =
          hover === s.code
            ? "#ffffff"
            : selected.includes(s.code)
              ? "#94ffd5"
              : s.booked
                ? "#3f4755"
                : denied
                  ? "#2e3640"
                  : colors[s.cabin];
        mesh.setColorAt(i, tint.set(color));
        seatPoint(s, rig.open, pos);
        m.makeRotationY(s.facing === "Backward" ? Math.PI : 0).setPosition(pos);
        if (s.code === props.view.preview && rig.flight > 0.97) m.scale(new T.Vector3(1, 0.71, 1));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    previous = rig.open;
    lastColor = key;
  };
}
