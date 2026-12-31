"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DepthOfField, EffectComposer } from "@react-three/postprocessing";
import type { DepthOfFieldEffect } from "postprocessing";
import * as T from "three";
import type { Light } from "@/lib/types";
import type { Rig } from "./CameraRig";

export const scenes = {
  Day: { top: "#4e93c4", low: "#fbf5df", lamp: "#f4f8ff", sky: "#d9edff", sun: "#fff1d9", night: 0 },
  Dusk: { top: "#364071", low: "#ffb06f", lamp: "#ffce91", sky: "#c6bcf7", sun: "#ffa467", night: 0.46 },
  Night: { top: "#050923", low: "#304669", lamp: "#ffb675", sky: "#7f9de1", sun: "#8eb8ff", night: 1 },
};

export function buildLights(root: T.Scene) {
  const sky = new T.HemisphereLight(0xe8f3ff, 0x6c768b, 1.37);
  const key = new T.DirectionalLight(0xffefdc, 2.05);
  const rim = new T.DirectionalLight(0x97dff8, 3.48);
  const warm = new T.PointLight(0xffd19b, 3.9, 6.2, 1.7);
  key.position.set(-5, 8, -6);
  rim.position.set(3, 3, 4);
  root.add(sky, key, rim, warm);
  root.fog = new T.Fog("#101420", 41, 94);
  const lamp = new T.Color(),
    target = new T.Color();
  let night = -1;
  return (rig: Rig, light: Light, dt: number, reduced: boolean) => {
    const theme = scenes[light];
    const t = night < 0 || reduced ? 1 : 1 - Math.exp(-dt * 6);
    night = T.MathUtils.lerp(night, theme.night, t);
    sky.color.lerp(target.set(theme.sky), t);
    key.color.lerp(target.set(theme.sun), t);
    lamp.lerp(target.set(theme.lamp), t);
    sky.intensity = 1.52 - night * 0.53;
    key.intensity = 2.32 - night * 1.2;
    rim.intensity = rig.interior ? 1.08 : 3.2;
    warm.visible = rig.interior;
    warm.intensity = 1.35 + night * 1.95;
    warm.position.set(0, 1.92, rig.camera.position.z - 0.2);
    warm.color.copy(lamp);
    const fog = root.fog as T.Fog;
    fog.near = rig.interior ? 11 : Math.max(35, rig.camera.position.length() + 10);
    fog.far = rig.interior ? 71 : fog.near + 48;
    fog.color.set(rig.interior ? theme.low : "#101420");
    return { lamp, night };
  };
}

export function Lens({ rig }: { rig: Rig }) {
  const lens = useRef<DepthOfFieldEffect>(null);
  useFrame(() => {
    const effect = lens.current;
    if (!effect) return;
    effect.target?.copy(rig.focus);
    effect.bokehScale = rig.interior ? 1.18 : rig.open > 0.88 ? 0.16 : 0.54;
  });
  return (
    <EffectComposer multisampling={0}>
      <DepthOfField
        ref={lens}
        target={[0, 1, 0]}
        worldFocusRange={1.9}
        resolutionScale={0.5}
        bokehScale={0.54}
      />
    </EffectComposer>
  );
}
