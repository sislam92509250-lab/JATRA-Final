"use client";

import * as T from "three";
import type { Trip } from "@/lib/types";
import type { Rig } from "./CameraRig";
import { Parts } from "./Vehicle";

function randomSource() {
  let state = 271999;
  return () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
}

function cloudBank(p: Parts, random: () => number) {
  for (let i = 0; i < 58; i++) {
    const x = (random() < 0.5 ? -1 : 1) * (11 + random() * 48);
    const y = -5 - random() * 10,
      z = random() * 80 - 40;
    for (let j = 0; j < 4; j++) {
      const width = 1 + random() * 4.8;
      const g = new T.SphereGeometry(1, 10, 6).scale(width, width * 0.55, width * 1.31);
      p.add(g, j === 0 ? "#a5bdd5" : "#f1f5ff", [x + random() * 6, y + random() * 3, z + random() * 6]);
    }
  }
}

function bridge(p: Parts, lamps: Parts, jamuna: boolean) {
  const tint = jamuna ? "#ad613f" : "#798f9c";
  p.box([0, -1.24, 0], [6, 0.42, 84], "#435466");
  for (const s of [-1, 1]) {
    const x = s * 2.86;
    for (const y of [-0.11, 0.24, 3.64]) p.box([x, y, 0], [0.14, 0.14, 84], tint);
    for (let j = -10; j < 10; j++) {
      const z = 4 * j;
      p.box([x, 1.51, z], [0.14, 4.56, 0.17], tint);
      p.box([x, 1.65, z + 2], [0.14, 5.55, 0.21], tint, 0, [j % 2 ? 0.79 : -0.79, 0, 0]);
      lamps.box([x - s * 0.1, 0.25, z], [0.09, 0.07, 0.46], "#ffc483");
    }
  }
}

export function buildScenery(root: T.Object3D, trip: Trip) {
  const bus = trip.mode === "Coach",
    air = trip.mode === "Air";
  const random = randomSource();
  const river = trip.via.some((v) => v.includes("Bridge")) && !bus;
  const group = new T.Group();
  root.add(group);
  const floor = new Parts(),
    near = new Parts(),
    far = new Parts(),
    lights = new Parts(),
    cityLights = new Parts();
  if (air) cloudBank(far, random);
  else {
    floor.box(
      [0, river ? -5.38 : bus ? -1.44 : -1.14, 0],
      [196, 0.21, 190],
      river ? "#507987" : "#749257",
    );
    if (river) bridge(near, lights, trip.via.includes("Jamuna Bridge"));
    if (bus) {
      floor.box([0, -1.37, 0], [12, 0.15, 180], "#3a424c");
      for (const side of [-1, 1]) {
        floor.box([side * 5.68, -1.24, 0], [0.105, 0.02, 180], "#ffe4a4");
        floor.box([side * 5.95, -0.73, 0], [0.1, 0.24, 180], "#9fabb3");
        for (let i = -10; i < 10; i++) {
          near.box([side * 1.88, -1.25, i * 4.2], [0.101, 0.02, 2.11], "#eee9d8");
          lights.box([side * 5.76, -0.71, i * 4.2], [0.08, 0.037, 1.22], "#ffb672");
          if (i % 3 === 0) {
            near.box([side * 6.42, 1.98, i * 4.2], [0.105, 7.1, 0.105], "#505d64");
            near.box([side * 5.74, 5.4, i * 4.2], [1.47, 0.125, 0.19], "#64747b");
            lights.box([side * 5.16, 5.3, i * 4.2], [0.46, 0.107, 0.19], "#fff4d1");
          }
        }
      }
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 36; i++) {
        const z = random() * 80 - 40,
          x = side * (28 + random() * 27);
        const h = 2 + random() * 10;
        far.box([x, h / 2 - 1.81, z], [4, h, 3.5], i % 3 ? "#819399" : "#a5afb6");
        for (let k = 0; k < 3; k++) {
          cityLights.box(
            [x - side * 2.021, random() * (h - 1), z + random() * 1.5],
            [0.03, 0.19, 0.55],
            "#ffd99a",
          );
        }
        if (!river || i % 6 === 0) {
          const tx = side * (river ? 24 + random() * 4 : 7.1 + random() * 10);
          const size = 0.65 + random() * 1.9;
          near.cylinder([tx, 0.31, z], 0.13, 3.8, "#544439", "y", 6);
          near.add(new T.IcosahedronGeometry(size, 0), i % 2 ? "#2e694e" : "#54855b", [
            tx,
            1.67 + random() * 1.5,
            z,
          ]);
        }
      }
      for (let j = 0; j < 30; j++) {
        const z = j * 2.7 - 40;
        if (river) {
          near.box([side * (4 + random() * 24), -5.26, z], [0.065, 0.01, 1 + random() * 5], "#a6bfbd");
        } else {
          near.box(
            [side * (11 + random() * 11), -0.89, z],
            [5, 0.13, 2.59],
            j % 2 ? "#a1a959" : "#748639",
          );
        }
      }
    }
  }
  const base = air ? null : floor.mesh(group);
  const close = air ? null : near.mesh(group);
  const distant = far.mesh(group);
  const lit = air ? null : lights.mesh(group, true);
  const windows = air ? null : cityLights.mesh(group, true);
  const sets = [close, lit, distant, windows].filter((m) => m !== null);
  const copies = sets.map((m) => {
    const twins = [m.clone(), m.clone()];
    group.add(...twins);
    return twins;
  });
  let elapsed = 0;
  return (rig: Rig, dt: number, reduced: boolean, night: number) => {
    group.visible = rig.interior;
    if (!group.visible) return;
    if (!reduced) elapsed += dt;
    if (base) base.material.color.setScalar(1 - night * 0.82);
    if (lit) lit.visible = night > 0.23;
    if (windows) windows.visible = night > 0.23;
    sets.forEach((m, i) => {
      const far = m === distant || m === windows;
      const length = far ? 80 : 84;
      const speed = air ? 2.8 : bus ? 11.5 : 14;
      m.position.z = (elapsed * speed * (far && !air ? 0.32 : 1)) % length;
      const [behind, ahead] = copies[i];
      behind.position.z = m.position.z - length;
      ahead.position.z = m.position.z + length;
      ahead.visible = behind.visible = m.visible;
    });
  };
}
