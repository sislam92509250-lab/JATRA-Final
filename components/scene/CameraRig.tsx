"use client";

import * as T from "three";
import type { Seat, Trip, View } from "@/lib/types";
import { dimensions } from "./Vehicle";
import { seatPoint } from "./Seats";

const { clamp, lerp, smoothstep, damp } = T.MathUtils;
const pi = Math.PI;
const up = new T.Vector3(0, 1, 0);
const front = new T.Vector3(0, 0, -1);

export function eye(seat: Seat, out = new T.Vector3()) {
  const reverse = seat.facing === "Backward";
  const offset = seat.cabin === "AC Berth" ? 0.5 : -0.057;
  return out.set(seat.x, 1.193, seat.z + (reverse ? -offset : offset));
}

export class Rig {
  camera = new T.PerspectiveCamera(39, 1, 0.024, 190);
  focus = new T.Vector3();
  open = 0;
  interior = false;
  travel = 0;
  flight = 0;
  yaw = 0;
  pitch = 0;
  private yawTarget = 0;
  private pitchTarget = 0;
  private active: Seat | null = null;
  private limit = pi / 2;
  private started = false;
  private dims;
  private at = new T.Vector3();
  private target = new T.Vector3();
  private temp = new T.Vector3();
  private direction = new T.Quaternion();
  private turn = new T.Euler();

  constructor(readonly trip: Trip) {
    this.dims = dimensions(trip);
  }

  center() {
    const seat = this.active;
    if (!seat) return;
    const side = Math.sign(seat.x) * (seat.facing === "Backward" ? -1 : 1);
    this.yawTarget = side * (seat.window ? (this.trip.mode === "Air" ? 1.39 : 1.08) : 0.36);
    this.pitchTarget = this.trip.mode === "Air" ? -0.18 : -0.09;
  }

  move(dx: number, dy: number) {
    this.yawTarget += dx;
    if (this.limit < pi) this.yawTarget = clamp(this.yawTarget, -this.limit, this.limit);
    this.pitchTarget = clamp(this.pitchTarget + dy, -1.24, 1.21);
  }

  bind(canvas: HTMLCanvasElement) {
    let pointer = -1,
      x = 0,
      y = 0;
    const down = (e: PointerEvent) => {
      if (!this.active || e.button !== 0 || pointer !== -1) return;
      pointer = e.pointerId;
      x = e.clientX;
      y = e.clientY;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(pointer);
    };
    const drag = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      const speed = 3.4 / Math.max(280, Math.min(canvas.clientWidth, canvas.clientHeight));
      this.move((x - e.clientX) * speed, (e.clientY - y) * speed);
      x = e.clientX;
      y = e.clientY;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId === pointer) pointer = -1;
    };
    const key = (e: KeyboardEvent) => {
      if (!this.active) return;
      if (e.key === "Home") this.center();
      else if (e.key === "ArrowLeft") this.move(-0.17, 0);
      else if (e.key === "ArrowRight") this.move(0.17, 0);
      else if (e.key === "ArrowDown") this.move(0, -0.13);
      else if (e.key === "ArrowUp") this.move(0, 0.13);
      else return;
      e.preventDefault();
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", drag);
    canvas.addEventListener("lostpointercapture", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("keydown", key);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", drag);
      canvas.removeEventListener("lostpointercapture", end);
      canvas.removeEventListener("pointercancel", end);
      canvas.removeEventListener("keydown", key);
    };
  }

  step(view: View, scroll: number, aspect: number, dt: number, reduced: boolean, hover: string | null) {
    const { camera, at, target, temp } = this;
    const seat = this.trip.seats.find((s) => s.code === view.preview);
    const snap = reduced || !this.started;
    const ease = (x: number, y: number, k: number) =>
      snap || Math.abs(x - y) < 0.0004 ? y : damp(x, y, k, dt);
    if (seat && seat !== this.active) {
      this.active = seat;
      this.center();
      this.yaw = this.yawTarget;
      this.pitch = this.pitchTarget;
    }
    if (view.degrees === 180 && this.limit === pi) {
      this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
      this.center();
    }
    this.limit = view.degrees === 180 ? pi / 2 : pi;
    this.yaw = ease(this.yaw, this.yawTarget, 13);
    this.pitch = ease(this.pitch, this.pitchTarget, 13);
    const to = view.exploded ? 1 : clamp(scroll, 0, 1);
    const speed = dt * 1.03;
    this.travel = snap ? to : this.travel + clamp(to - this.travel, -speed, speed);
    this.flight = snap ? Number(!!seat) : clamp(this.flight + (seat ? 1 : -1) * dt * 1.04, 0, 1);
    if (this.flight === 0) this.active = null;
    this.started = true;
    const p = this.travel,
      fly = smoothstep(this.flight, 0, 1);
    const { end, w } = this.dims;
    const fit = 2 * Math.tan((39 * pi) / 360);
    const length = end * 2 + (this.trip.mode === "Air" ? 9 : this.trip.mode === "Rail" ? 4.2 : 1.35);
    const radius = Math.max(length * 0.81, (length * (aspect < 0.85 ? 1.02 : 1.28)) / (fit * aspect));
    const theta = lerp(0.97, 1.86, smoothstep(p, 0, 0.36));
    const landscape = aspect > 1.05;
    const high =
      Math.max(
        (end * 2.36 + 1.8) / (fit * (landscape ? aspect : 1)),
        (w * 3.2 + 2.9) / (fit * (landscape ? 1 : aspect)),
      ) + 1.83;
    const rise = smoothstep(p, 0.17, 0.42);
    const aisle = smoothstep(p, 0.42, 0.57) * (1 - smoothstep(p, 0.75, 0.94));
    const top = smoothstep(p, 0.75, 0.97);
    const glide = smoothstep(p, 0.51, 0.76);
    this.open =
      Math.max(smoothstep(p, 0.18, 0.39) * (1 - smoothstep(p, 0.46, 0.57)), smoothstep(p, 0.75, 0.94)) *
      (1 - smoothstep(fly, 0.3, 0.89));
    this.interior = fly > 0.66 || aisle > 0.8;
    const offset = this.trip.mode === "Air" ? 0.45 : this.trip.mode === "Rail" ? -3.72 : -1.65;

    at.set(
      -Math.sin(theta) * radius,
      radius * (this.trip.mode === "Air" ? 0.153 : 0.094) + 1.33,
      -Math.cos(theta) * radius + offset,
    );
    target.set(0, 1.0 + radius * (this.trip.mode === "Air" ? 0.012 : 0.046), offset);
    at.lerp(temp.set(-high * 0.29, high * 0.77, end * 0.68), rise);
    target.lerp(temp.set(0, 0.7, 0), rise);
    const railZ = lerp(end * 0.66, -end * 0.56, glide);
    at.lerp(temp.set(0.085 * Math.sin(pi * glide), 1.495, railZ), aisle);
    target.lerp(temp.set(0.98 * Math.sin(pi * glide), 1.23, railZ - 2.73), aisle);
    at.lerp(temp.set(landscape ? -high * 0.168 : 0, high, landscape ? 0 : high * 0.126), top);
    target.lerp(temp.set(0, 0.62, 0), top);
    camera.position.copy(at);
    camera.up.copy(up);
    camera.lookAt(target);
    if (this.active) {
      const s = this.active;
      const landing = eye(s, temp);
      camera.position.lerp(landing, fly);
      camera.position.y += Math.sin(pi * fly) * 1.12;
      this.turn.set(this.pitch, (s.facing === "Backward" ? pi : 0) - this.yaw, 0, "YXZ");
      this.direction.setFromEuler(this.turn);
      camera.quaternion.slerp(this.direction, smoothstep(fly, 0.36, 1));
    }
    camera.aspect = aspect;
    camera.fov = lerp(39 + aisle * 25, aspect < 1 ? 86 : 72, fly);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const active = this.trip.seats.find((s) => s.code === hover);
    if (this.interior) {
      this.focus.copy(front).applyQuaternion(camera.quaternion).multiplyScalar(1.7).add(camera.position);
    } else if (active && this.open > 0.88) {
      seatPoint(active, this.open, this.focus).y = 0.95;
    } else this.focus.copy(target);
  }
}
