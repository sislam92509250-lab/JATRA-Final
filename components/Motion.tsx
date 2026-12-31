"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { ArrowUpRight, Check, Fingerprint } from "lucide-react";
import { confirmMs } from "@/lib/booking";

export const spring = { type: "spring" as const, damping: 28, stiffness: 310, mass: 0.82 };

export function Glide<T extends string>({
  items,
  value,
  onChange,
  render,
  label,
}: {
  items: readonly T[];
  value: T;
  onChange: (t: T) => void;
  render?: (t: T) => ReactNode;
  label: string;
}) {
  const id = useId();
  return (
    <div className="glide" role="group" aria-label={label}>
      {items.map((item) => (
        <button key={item} type="button" aria-pressed={value === item} onClick={() => onChange(item)}>
          {item === value && <motion.i layoutId={id} transition={spring} />}
          <span>{render ? render(item) : item}</span>
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  value,
  onChange,
  label,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  const reduced = useReducedMotion();
  return (
    <button
      type="button"
      className="switch"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
    >
      {label}
      <motion.span whileTap={reduced ? {} : { scaleX: 1.1, scaleY: 0.78 }}>
        <motion.b
          animate={{ x: value ? 18 : 0, scaleX: reduced ? 1 : [1, 1.42, 1] }}
          transition={{ duration: 0.26 }}
        />
        {!reduced && (
          <motion.i
            key={String(value)}
            initial={{ scale: 0.5, opacity: 0.55 }}
            animate={{ scale: 3, opacity: 0 }}
            transition={{ duration: 0.45 }}
          />
        )}
      </motion.span>
    </button>
  );
}

export function Tilt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const x = useSpring(0, spring),
    y = useSpring(0, spring);
  const reduced = useReducedMotion();
  const last = useRef({ x: 0, y: 0, time: 0 });
  const reset = useRef(0);
  useEffect(() => () => window.clearTimeout(reset.current), []);
  return (
    <motion.div
      className={className}
      style={{ rotateX: x, rotateY: y, transformPerspective: 940 }}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse") return;
        const now = performance.now(),
          dt = Math.max(8, now - last.current.time);
        const clamp = (v: number) => Math.max(-2.9, Math.min(2.9, (v * 2.1) / dt));
        x.set(clamp(last.current.y - e.clientY));
        y.set(clamp(e.clientX - last.current.x));
        last.current = { x: e.clientX, y: e.clientY, time: now };
        clearTimeout(reset.current);
        reset.current = window.setTimeout(() => {
          x.set(0);
          y.set(0);
        }, 125);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

export function ActionButton({
  children,
  onPress,
  disabled = false,
  submit = false,
  className = "",
}: {
  children: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  submit?: boolean;
  className?: string;
}) {
  const x = useSpring(0, spring),
    y = useSpring(0, spring);
  const reduced = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <motion.button
      type={submit ? "submit" : "button"}
      className={"primary " + className}
      disabled={disabled || busy}
      aria-busy={busy}
      whileTap={{ scale: reduced ? 1 : 0.98 }}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left - r.width / 2) * 0.065);
        y.set((e.clientY - r.top - r.height / 2) * 0.16);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
      onClick={() => {
        if (!onPress || busy) return;
        if (reduced) return onPress();
        setBusy(true);
        timer.current = window.setTimeout(() => {
          setBusy(false);
          onPress();
        }, 440);
      }}
    >
      <span>{children}</span>
      {busy ? (
        <motion.i
          className="track"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.43 }}
        />
      ) : (
        <motion.b layout transition={spring}>
          <ArrowUpRight size={17} />
        </motion.b>
      )}
    </motion.button>
  );
}

export function Hold({ disabled, done }: { disabled: boolean; done: (elapsed: number) => void }) {
  const progress = useMotionValue(0);
  const start = useRef<number | null>(null),
    frame = useRef(0);
  const [holding, setHolding] = useState(false);
  const latest = useRef(done);
  useEffect(() => {
    latest.current = done;
  }, [done]);
  function cancel() {
    cancelAnimationFrame(frame.current);
    start.current = null;
    progress.set(0);
    setHolding(false);
  }
  useEffect(() => {
    const stop = () => cancel();
    document.addEventListener("visibilitychange", stop);
    window.addEventListener("blur", stop);
    return () => {
      cancelAnimationFrame(frame.current);
      document.removeEventListener("visibilitychange", stop);
      window.removeEventListener("blur", stop);
    };
  }, []);
  function begin() {
    if (disabled || start.current !== null) return;
    start.current = performance.now();
    setHolding(true);
    const update = () => {
      if (start.current === null) return;
      const elapsed = performance.now() - start.current;
      progress.set(Math.min(1, elapsed / confirmMs));
      if (elapsed >= confirmMs) {
        cancel();
        latest.current(elapsed);
      } else frame.current = requestAnimationFrame(update);
    };
    frame.current = requestAnimationFrame(update);
  }
  return (
    <motion.button
      className="hold"
      type="button"
      disabled={disabled}
      aria-label="Hold to confirm payment for 1.5 seconds"
      animate={{ scale: holding ? 0.975 : 1 }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        begin();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onBlur={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          if (!e.repeat) begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") cancel();
      }}
    >
      <motion.i style={{ scaleX: progress }} />
      <span>
        {holding ? <Check size={20} /> : <Fingerprint size={21} />}
        {holding ? "Keep holding…" : "Hold to confirm"} · 1.5s
      </span>
    </motion.button>
  );
}
