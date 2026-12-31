"use client";

import { Component, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { AdaptiveDpr } from "@react-three/drei";
import * as T from "three";
import type { Seat } from "@/lib/types";
import type { CabinProps } from "./Cabin";
import { Rig } from "./CameraRig";
import { buildVehicle } from "./Vehicle";
import { buildSeats, seatPoint } from "./Seats";
import { buildScenery } from "./Scenery";
import { buildLights, Lens, scenes } from "./Lighting";
import { buildType } from "./SpatialType";

export interface StageProps extends CabinProps {
  reduced: boolean;
  progress: RefObject<number>;
  labels: RefObject<HTMLDivElement | null>;
  hover: string | null;
  focusSeat: (s: Seat | null) => void;
  inspectSeat: (s: Seat) => void;
  ready: () => void;
  failed: () => void;
}

function world(trip: StageProps["trip"]) {
  const root = new T.Scene(),
    rig = new Rig(trip);
  const lights = buildLights(root),
    vehicle = buildVehicle(root, trip);
  const seats = buildSeats(root, trip),
    scenery = buildScenery(root, trip),
    type = buildType(root, trip);
  const pos = new T.Vector3();
  function update(
    props: StageProps,
    width: number,
    height: number,
    dt: number,
    canvas: HTMLCanvasElement,
  ) {
    const { view, progress, reduced, hover, labels } = props;
    rig.step(view, progress.current, width / height, dt, reduced, hover);
    const { lamp, night } = lights(rig, view.light, dt, reduced);
    vehicle(rig, lamp);
    seats(rig, props, hover);
    scenery(rig, dt, reduced, night);
    type.update(rig);
    const theme = scenes[view.light];
    const bg = rig.interior ? view.light : "Studio";
    if (canvas.dataset.scene !== bg) {
      canvas.dataset.scene = bg;
      canvas.style.background = rig.interior
        ? "linear-gradient(" + theme.top + ", " + theme.low + " 58%, " + theme.top + ")"
        : "transparent";
    }
    canvas.style.touchAction = view.preview ? "none" : "pan-y";
    canvas.style.cursor = view.preview ? "grab" : hover ? "pointer" : "auto";
    canvas.tabIndex = view.preview ? 0 : -1;
    canvas.setAttribute(
      "aria-label",
      trip.mode + " cabin. Drag or use arrow keys to look around. Home recentres.",
    );
    if (labels.current) {
      const show = rig.open > 0.93 && rig.travel > 0.925 && rig.flight === 0;
      labels.current.style.visibility = show ? "visible" : "hidden";
      if (show) {
        for (let i = 0; i < trip.seats.length; i++) {
          const seat = trip.seats[i],
            label = labels.current.children[i] as HTMLElement;
          if (!label) continue;
          seatPoint(seat, rig.open, pos).y = 0.83;
          pos.project(rig.camera);
          const x = Math.round((width * (1 + pos.x)) / 2),
            y = Math.round((height * (1 - pos.y)) / 2);
          const transform = "translate3d(" + x + "px," + y + "px,0) translate(-50%,-50%)";
          if (label.style.transform !== transform) label.style.transform = transform;
        }
      }
    }
  }
  function dispose() {
    root.traverse((obj) => {
      if (obj instanceof T.InstancedMesh) obj.dispose();
      if (!(obj instanceof T.Mesh)) return;
      obj.geometry.dispose();
      obj.material.map?.dispose();
      obj.material.dispose();
    });
  }
  return { root, rig, type, update, dispose };
}

type World = ReturnType<typeof world>;

function useSeatPicking(canvas: RefObject<HTMLCanvasElement | null>, scene: World, props: StageProps) {
  const current = useRef(props);
  useEffect(() => {
    current.current = props;
  }, [props]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ray = new T.Raycaster(),
      ndc = new T.Vector2();
    const targets = scene.root.children.filter((child) => child instanceof T.InstancedMesh);
    function pick(e: MouseEvent): Seat | null {
      const { rig } = scene;
      if (rig.open < 0.93 || rig.travel < 0.925 || rig.flight > 0 || current.current.view.preview)
        return null;
      const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
      ndc.set(
        ((e.clientX - rect.left) * 2) / rect.width - 1,
        1 - ((e.clientY - rect.top) * 2) / rect.height,
      );
      ray.setFromCamera(ndc, rig.camera);
      const hit = ray.intersectObjects(targets, false)[0];
      return hit?.instanceId !== undefined ? hit.object.userData.seats[hit.instanceId] : null;
    }
    const hover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const s = pick(e);
      if ((s?.code ?? null) !== current.current.hover) current.current.focusSeat(s);
    };
    const leave = () => {
      if (current.current.hover) current.current.focusSeat(null);
    };
    const click = (e: MouseEvent) => {
      const seat = pick(e);
      if (seat) current.current.inspectSeat(seat);
    };
    el.addEventListener("click", click);
    el.addEventListener("pointermove", hover);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("click", click);
      el.removeEventListener("pointermove", hover);
      el.removeEventListener("pointerleave", leave);
    };
  }, [canvas, scene]);
}

function GPU({ scene, props }: { scene: World; props: StageProps }) {
  const { gl, size } = useThree();
  const canvas = gl.domElement;
  const picking = useMemo(() => ({ current: canvas }), [canvas]);
  useSeatPicking(picking, scene, props);
  const initialized = useRef(false);
  useEffect(() => {
    const cleanup = scene.rig.bind(canvas);
    canvas.addEventListener("webglcontextlost", props.failed);
    return () => {
      cleanup();
      canvas.removeEventListener("webglcontextlost", props.failed);
    };
  }, [scene, canvas, props.failed]);
  useEffect(() => {
    if (initialized.current) return;
    const id = requestAnimationFrame(() => {
      initialized.current = true;
      props.ready();
    });
    return () => cancelAnimationFrame(id);
  }, [props.ready]);
  useFrame((_, delta) => {
    scene.update(props, size.width, size.height, Math.min(delta, 0.09), canvas);
  }, -1);
  return (
    <>
      <AdaptiveDpr />
      {size.width >= 820 && !props.reduced && gl.extensions.has("EXT_color_buffer_float") && (
        <Lens rig={scene.rig} />
      )}
    </>
  );
}

// The software path projects the same buffers, including instanced seats.
// Near-plane clipping keeps the immediately adjacent window frame visible.
function rasterizer() {
  const view = new T.Matrix4(),
    matrix = new T.Matrix4(),
    model = new T.Matrix4();
  const instance = new T.Matrix4(),
    normal = new T.Matrix3(),
    color = new T.Color();
  const sphere = new T.Sphere(),
    frustum = new T.Frustum();
  const sx = new Float64Array(5),
    sy = new Float64Array(5),
    sw = new Float64Array(5);
  const vx = new Float64Array(3),
    vy = new Float64Array(3),
    vw = new Float64Array(3);
  const lut = new Uint8Array(4096);
  for (let i = 0; i < lut.length; i++)
    lut[i] = Math.min(255, Math.round(255 * Math.pow(i / 1024, 1 / 2.2)));
  let image: ImageData,
    pixels: Uint32Array,
    depth: Float32Array,
    width = 0,
    height = 0;

  function triangle(a: number, b: number, c: number, rgba: number) {
    const x0 = sx[a],
      x1 = sx[b],
      x2 = sx[c],
      y0 = sy[a],
      y1 = sy[b],
      y2 = sy[c];
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2)));
    const right = Math.min(width - 1, Math.floor(Math.max(x0, x1, x2)));
    const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2)));
    const bottom = Math.min(height - 1, Math.floor(Math.max(y0, y1, y2)));
    if (left > right || top > bottom) return;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 0.00001) return;
    const ux = (y2 - y0) / area,
      uy = (x0 - x2) / area;
    const vx = (y0 - y1) / area,
      vy = (x1 - x0) / area;
    const da = sw[b] - sw[a],
      db = sw[c] - sw[a];
    for (let y = top; y <= bottom; y++) {
      let u = (left - x0) * ux + (y - y0) * uy,
        v = (left - x0) * vx + (y - y0) * vy;
      let offset = y * width + left;
      for (let x = left; x <= right; x++, offset++, u += ux, v += vx) {
        if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
        const w = sw[a] + da * u + db * v;
        if (w > depth[offset]) {
          depth[offset] = w;
          pixels[offset] = rgba;
        }
      }
    }
  }

  return (scene: World, ctx: CanvasRenderingContext2D, props: StageProps) => {
    const { root, rig, type } = scene;
    if (width !== ctx.canvas.width || height !== ctx.canvas.height) {
      width = ctx.canvas.width;
      height = ctx.canvas.height;
      image = ctx.createImageData(width, height);
      pixels = new Uint32Array(image.data.buffer);
      depth = new Float32Array(width * height);
    }
    pixels.fill(0);
    depth.fill(0);
    const { camera } = rig,
      near = camera.near;
    root.updateMatrixWorld();
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view);
    const night = scenes[props.view.light].night;
    const haze = (root.fog as T.Fog).color;
    root.traverseVisible((mesh) => {
      if (!(mesh instanceof T.Mesh) || mesh.material.map) return;
      const g = mesh.geometry as T.BufferGeometry;
      const p = g.getAttribute("position").array,
        n = g.getAttribute("normal").array;
      const cols = g.getAttribute("color").array;
      const instanced = mesh instanceof T.InstancedMesh;
      const count = instanced ? mesh.count : 1;
      const lit = !!mesh.material.isMeshBasicMaterial;
      for (let k = 0; k < count; k++) {
        if (instanced) {
          mesh.getMatrixAt(k, instance);
          model.multiplyMatrices(mesh.matrixWorld, instance);
          mesh.getColorAt(k, color);
        } else {
          model.copy(mesh.matrixWorld);
          color.copy(mesh.material.color);
        }
        if (
          g.boundingSphere &&
          !frustum.intersectsSphere(sphere.copy(g.boundingSphere).applyMatrix4(model))
        )
          continue;
        if (instanced && rig.interior && sphere.center.distanceToSquared(camera.position) > 55) continue;
        matrix.multiplyMatrices(view, model);
        normal.getNormalMatrix(model);
        const m = matrix.elements,
          v = normal.elements;
        for (let start = 0; start < p.length; start += 9) {
          let mask = 15,
            behind = 0;
          for (let j = 0; j < 3; j++) {
            const a = start + j * 3,
              x = p[a],
              y = p[a + 1],
              z = p[a + 2];
            const w = (vw[j] = m[3] * x + m[7] * y + m[11] * z + m[15]);
            const cx = (vx[j] = m[0] * x + m[4] * y + m[8] * z + m[12]);
            const cy = (vy[j] = m[1] * x + m[5] * y + m[9] * z + m[13]);
            if (w < near) behind++;
            mask &= (cx < -w ? 1 : 0) | (cx > w ? 2 : 0) | (cy < -w ? 4 : 0) | (cy > w ? 8 : 0);
          }
          if (behind === 3 || mask) continue;
          let len = 0;
          for (let j = 0; j < 3; j++) {
            const prev = (j + 2) % 3,
              w = vw[j];
            if (behind && w >= near !== vw[prev] >= near) {
              const d = (near - vw[prev]) / (w - vw[prev]);
              sx[len] = ((1 + (vx[prev] + (vx[j] - vx[prev]) * d) / near) * width) / 2;
              sy[len] = ((1 - (vy[prev] + (vy[j] - vy[prev]) * d) / near) * height) / 2;
              sw[len++] = 1 / near;
            }
            if (w >= near) {
              sx[len] = ((1 + vx[j] / w) * width) / 2;
              sy[len] = ((1 - vy[j] / w) * height) / 2;
              sw[len++] = 1 / w;
            }
          }
          const nx = n[start],
            ny = n[start + 1],
            nz = n[start + 2];
          const x = v[0] * nx + v[3] * ny + v[6] * nz;
          const y = v[1] * nx + v[4] * ny + v[7] * nz;
          const z = v[2] * nx + v[5] * ny + v[8] * nz;
          const key = Math.abs(-0.46 * x + 0.72 * y - 0.51 * z);
          const strength = lit ? 1 : (0.39 + key * 0.77 + Math.max(0, y) * 0.19) * (1 - night * 0.56);
          const rim = lit ? 0 : 0.19 * Math.pow(Math.min(1, Math.abs(0.49 * x + 0.74 * y + 0.45 * z)), 8);
          const fog = rig.interior ? T.MathUtils.smoothstep((vw[0] + vw[1] + vw[2]) / 3, 12, 77) : 0;
          const r = (cols[start] * color.r * strength + rim * 0.55) * (1 - fog) + haze.r * fog;
          const green = (cols[start + 1] * color.g * strength + rim * 0.79) * (1 - fog) + haze.g * fog;
          const b =
            (cols[start + 2] * color.b * strength * (1 + 0.28 * night) + rim) * (1 - fog) + haze.b * fog;
          const rgb =
            0xff000000 |
            lut[Math.min(4095, (r * 1024) | 0)] |
            (lut[Math.min(4095, (green * 1024) | 0)] << 8) |
            (lut[Math.min(4095, (b * 1024) | 0)] << 16);
          triangle(0, 1, 2, rgb);
          if (len === 4) triangle(0, 2, 3, rgb);
        }
      }
    });
    if (rig.travel < 0.18 && rig.flight === 0) {
      const weight = 1 - T.MathUtils.smoothstep(rig.travel, 0.04, 0.18);
      for (let y = 0; y < height; y++) {
        const v = y / height;
        const shine = Math.exp(-Math.pow((v - 0.49) / 0.058, 2));
        for (let j = 0; j < width; j++) {
          const idx = y * width + j;
          const px = pixels[idx];
          if (!px) continue;
          const u = j / width,
            r = px & 255,
            g = (px >> 8) & 255,
            b = (px >> 16) & 255;
          const f = 1 + weight * ((r > 160 ? 0.63 : 0.27) + 0.48 * shine + 0.19 * (1 - u) - 1);
          const glint = weight * shine * 13;
          pixels[idx] =
            0xff000000 |
            Math.min(255, r * f + glint) |
            (Math.min(255, g * f + glint * 1.16) << 8) |
            (Math.min(255, b * f + glint * 1.55) << 16);
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    ctx.globalCompositeOperation = "destination-over";
    type.draw(ctx, 0);
    ctx.globalCompositeOperation = "source-over";
    type.draw(ctx, 1);
  };
}

function CPU({ scene, props }: { scene: World; props: StageProps }) {
  const ref = useRef<HTMLCanvasElement>(null),
    current = useRef(props);
  useSeatPicking(ref, scene, props);
  useEffect(() => {
    current.current = props;
  }, [props]);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      current.current.failed();
      return;
    }
    const unbind = scene.rig.bind(canvas),
      render = rasterizer();
    let frame = 0,
      last = 0,
      notified = false,
      stamp = "",
      active = true;
    const observer = new IntersectionObserver((entries) => {
      active = entries[0].isIntersecting;
    });
    observer.observe(canvas);
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const p = current.current;
      if (!active || now - last < 34) return;
      const dt = Math.min((now - last) / 1000, 0.22);
      last = now;
      const width = canvas.clientWidth,
        height = canvas.clientHeight;
      if (!width || !height) return;
      const moving =
        (scene.rig.flight > 0 && scene.rig.flight < 1) || (scene.rig.travel > 0 && scene.rig.travel < 1);
      const budget = moving ? 250000 : scene.rig.interior ? 530000 : 1200000;
      const scale = Math.min(1.45, Math.sqrt(budget / (width * height)));
      const w = Math.max(1, Math.round(width * scale)),
        h = Math.max(1, Math.round(height * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      scene.update(p, width, height, dt, canvas);
      const { rig } = scene;
      const key = [
        w,
        h,
        rig.travel,
        rig.flight,
        rig.yaw,
        rig.pitch,
        p.hover,
        p.view.preview,
        p.view.light,
        p.cabin,
        p.view.windowOnly,
        p.selected?.map((s) => s.code),
        document.fonts.status,
      ].join("|");
      if (stamp === key && (!rig.interior || p.reduced)) return;
      stamp = key;
      render(scene, ctx, p);
      if (!notified) {
        notified = true;
        p.ready();
      }
    };
    void document.fonts.ready.then(() => {
      stamp = "";
    });
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      unbind();
      observer.disconnect();
    };
  }, [scene]);
  return <canvas ref={ref} style={{ display: "block", width: "100%", height: "100%" }} />;
}

class Guard extends Component<{ children: ReactNode; fallback: ReactNode }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? this.props.fallback : this.props.children;
  }
}

function supportsGPU() {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return false;
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return true;
}

export default function Stage(props: StageProps) {
  const [gpu, setGPU] = useState(supportsGPU);
  const scene = useMemo(() => world(props.trip), [props.trip]);
  const fallback = <CPU scene={scene} props={props} />;
  useEffect(() => () => scene.dispose(), [scene]);
  const lost = useMemo(() => () => setGPU(false), []);
  if (!gpu) return fallback;
  return (
    <Guard fallback={fallback}>
      <Canvas
        camera={scene.rig.camera}
        scene={scene.root}
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
        fallback={fallback}
        performance={{ min: 0.6 }}
      >
        <GPU scene={scene} props={{ ...props, failed: lost }} />
      </Canvas>
    </Guard>
  );
}
