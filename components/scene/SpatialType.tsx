"use client";

import * as T from "three";
import type { Trip } from "@/lib/types";
import type { Rig } from "./CameraRig";

export function buildType(root: T.Object3D, trip: Trip) {
  const planes = ["JATRA", trip.from.toUpperCase() + "   →   " + trip.to.toUpperCase()].map((line, i) => {
    const art = document.createElement("canvas");
    art.width = i ? 1536 : 2560;
    art.height = i ? 144 : 1000;
    const ctx = art.getContext("2d")!;
    const map = new T.CanvasTexture(art);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    function paint() {
      ctx.clearRect(0, 0, art.width, art.height);
      ctx.save();
      ctx.font = i
        ? '800 102px "Manrope Variable", sans-serif'
        : '700 860px "Antonio Variable", sans-serif';
      ctx.textBaseline = "alphabetic";
      const metrics = ctx.measureText(line);
      const ascent = metrics.actualBoundingBoxAscent || art.height * 0.8;
      const height = ascent + metrics.actualBoundingBoxDescent;
      const gradient = ctx.createLinearGradient(0, -ascent, 0, 0);
      gradient.addColorStop(0, "#f8f9fc");
      gradient.addColorStop(0.6, "#cdd2da");
      gradient.addColorStop(1, "#747c88");
      ctx.scale((art.width - 28) / metrics.width, (art.height - 16) / height);
      ctx.fillStyle = i ? "#eeefe9" : gradient;
      ctx.translate(9, ascent + 5);
      ctx.fillText(line, 0, 0);
      ctx.restore();
      map.needsUpdate = true;
    }
    paint();
    void document.fonts
      .load(i ? '800 102px "Manrope Variable"' : '700 860px "Antonio Variable"')
      .then(paint)
      .catch(paint);
    const material = new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(), material);
    mesh.renderOrder = i ? 3 : 1;
    root.add(mesh);
    return { mesh, art, opacity: 1, x: 0, y: 0, w: 0, h: 0 };
  });
  const local = new T.Vector3();
  function update(rig: Rig) {
    const camera = rig.camera;
    const distance = camera.position.length();
    planes.forEach((p, i) => {
      p.opacity = 1 - T.MathUtils.smoothstep(Math.max(rig.travel, rig.flight), 0.055, 0.242);
      p.mesh.visible = p.opacity > 0;
      if (!p.mesh.visible) return;
      const z = distance * (i ? 0.56 : 1.64);
      const vertical = 2 * z * Math.tan((camera.fov * Math.PI) / 360),
        horizontal = vertical * camera.aspect;
      const aspect = camera.aspect;
      p.w = i ? Math.min(0.53, 0.31 / aspect) : Math.min(0.84, 1.16 / aspect);
      p.h = p.w * aspect * (i ? 0.074 : aspect < 0.85 ? 0.545 : 0.374);
      p.x = (1 - p.w) * 0.5 + rig.travel * (i ? -0.39 : 0.71);
      p.y =
        (i ? (trip.mode === "Air" ? 0.762 : 0.718) : aspect < 0.85 ? 0.404 : 0.359) -
        p.h / 2 -
        rig.travel * (i ? -0.21 : 0.54);
      local.set((p.x + p.w / 2 - 0.5) * horizontal, (0.5 - p.y - p.h / 2) * vertical, -z);
      p.mesh.position.copy(local.applyMatrix4(camera.matrixWorld));
      p.mesh.quaternion.copy(camera.quaternion);
      p.mesh.scale.set(horizontal * p.w, vertical * p.h, 1);
      p.mesh.material.opacity = p.opacity;
    });
  }
  function draw(ctx: CanvasRenderingContext2D, i: number) {
    const p = planes[i],
      { width, height } = ctx.canvas;
    if (!p.mesh.visible) return;
    ctx.globalAlpha = p.opacity;
    ctx.drawImage(p.art, p.x * width, p.y * height, p.w * width, p.h * height);
    ctx.globalAlpha = 1;
  }
  return { update, draw };
}
