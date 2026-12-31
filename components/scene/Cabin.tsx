"use client";

import dynamic from "next/dynamic";
import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Armchair, Check, List, Moon, Rotate3D, Sun, Sunset, X } from "lucide-react";
import type { Cabin as SeatClass, Seat, Trip, View } from "@/lib/types";
import { Tilt } from "../Motion";
import { bdt } from "@/lib/catalog";

const Stage = dynamic(() => import("./Stage"), { ssr: false });
const Scroll = dynamic(() => import("./Scroll"), { ssr: false });

export interface CabinProps {
  trip: Trip;
  view: View;
  onView: (changes: Partial<View>) => void;
  selected?: Seat[];
  cabin?: SeatClass | "All";
  onSeat?: (seat: Seat) => void;
  onHover?: (seat: Seat | null) => void;
  onReady?: () => void;
  scrollRoot?: RefObject<HTMLElement | null>;
  controls?: boolean;
  className?: string;
}

class SafeScene extends Component<{ children: ReactNode; onFailure: () => void }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}

const pill =
  "flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-full border border-white/15 bg-ink/90 px-3 text-xs font-bold text-snow shadow-lg backdrop-blur-md hover:bg-hull";
const toggle =
  "scene-toggle flex size-9 items-center justify-center rounded-full transition-colors aria-pressed:bg-snow aria-pressed:text-ink";

function Viewer(props: CabinProps) {
  const { trip, view, onView, selected = [], cabin = "All", controls = true } = props;
  const progress = useRef(0);
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const reduced = !!useReducedMotion();
  const [list, setList] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const scrollable = !!(view.exploded && !view.preview && !list);
  const [hover, setHover] = useState<Seat | null>(null);
  const active = trip.seats.find((s) => s.code === view.preview);
  const detail = active ?? hover;
  const ready = useCallback(() => {
    setLoaded(true);
    props.onReady?.();
  }, [props.onReady]);
  const failure = useCallback(() => {
    setFailed(true);
    setList(true);
    setLoaded(true);
  }, []);
  const eligible = (s: Seat) => (cabin === "All" || cabin === s.cabin) && (!view.windowOnly || s.window);
  const picked = (s: Seat) => selected.some((active) => active.code === s.code);
  const describe = (s: Seat) =>
    [
      s.code,
      s.cabin,
      s.note,
      bdt(s.price),
      s.window ? "Window" : "",
      s.aisle ? "Aisle" : "",
      s.booked ? "Booked" : picked(s) ? "Selected" : "Available",
    ]
      .filter(Boolean)
      .join(" · ");
  function focus(seat: Seat | null) {
    setHover(seat);
    props.onHover?.(seat);
  }
  function preview(s: Seat) {
    focus(null);
    if (failed) {
      if (!s.booked && eligible(s)) props.onSeat?.(s);
      return;
    }
    setList(false);
    onView({ preview: s.code });
  }
  useEffect(() => {
    if (!active) return;
    const canvas = host.current?.querySelector("canvas");
    if (canvas) {
      canvas.tabIndex = 0;
      canvas.focus({ preventScroll: true });
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onView({ preview: null });
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [active, onView]);

  return (
    <div
      ref={host}
      className={"cabin-host relative isolate h-full w-full overflow-hidden " + (props.className ?? "")}
      role="region"
      aria-label={trip.mode + " seat view"}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 49% 49%, #34404d 0%, #151a22 38%, #080a0e 68%, #060608 94%)",
        }}
      />
      {props.scrollRoot && <Scroll section={props.scrollRoot} progress={progress} reduced={reduced} />}
      <div
        className={"absolute inset-0 " + (scrollable ? "map-scroll" : "overflow-hidden")}
        data-lenis-prevent={scrollable ? "" : undefined}
        style={{ visibility: list ? "hidden" : "visible" }}
      >
        <div className={"relative h-full w-full " + (scrollable ? "map-stage " + trip.mode : "")}>
          <SafeScene onFailure={failure}>
            <Stage
              {...props}
              progress={progress}
              labels={labels}
              reduced={reduced}
              hover={hover?.code ?? null}
              ready={ready}
              failed={failure}
              focusSeat={focus}
              inspectSeat={preview}
            />
          </SafeScene>
          <AnimatePresence>
            {!loaded && (
              <motion.div
                role="status"
                className="pointer-events-none absolute inset-0 grid place-items-center bg-ink"
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
              >
                <div className="shimmer grid h-1/3 w-4/5 place-items-center rounded-[5rem]">
                  <span className="eyebrow">Preparing {trip.mode} cabin</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {active && !reduced && (
            <motion.div
              key={active.code}
              className="shimmer pointer-events-none absolute inset-0"
              initial={{ opacity: 0.44 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.55 }}
            />
          )}
          {!list && !active && (
            <div ref={labels} className="pointer-events-none invisible absolute inset-0">
              {trip.seats.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  aria-label={describe(s)}
                  aria-pressed={picked(s)}
                  data-code={s.code.split("-").pop()}
                  onClick={() => preview(s)}
                  onMouseEnter={() => focus(s)}
                  onMouseLeave={() => focus(null)}
                  onFocus={() => focus(s)}
                  onBlur={() => focus(null)}
                  className="seat-label pointer-events-auto absolute top-0 left-0 flex h-6 min-w-5 items-center justify-center rounded-md px-1 text-[10px] font-extrabold whitespace-nowrap shadow-md hover:ring-2 hover:ring-white"
                  style={{
                    background: picked(s) ? "#bbf5d9" : s.booked ? "#292d36" : "#101820ee",
                    color: picked(s) ? "#06150c" : s.booked ? "#c0c4cc" : "#fff",
                    border: s.window ? "1px solid #acdfd4" : "1px solid #ffffff38",
                    opacity: eligible(s) || picked(s) ? 1 : 0.43,
                  }}
                >
                  {picked(s) ? (
                    <Check size={13} />
                  ) : s.booked ? (
                    <X size={12} />
                  ) : (
                    <>
                      <span>{s.code}</span>
                      <b>
                        {s.code.includes("-") && <em>{s.code.split("-")[0]}</em>}
                        {s.code.split("-").pop()}
                      </b>
                    </>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {list && (
        <div data-lenis-prevent className="absolute inset-0 overflow-y-auto bg-hull px-5 pt-16 pb-8">
          {failed && (
            <p role="status" className="mb-4 text-sm text-mist">
              3D is unavailable. Choose a seat from the list.
            </p>
          )}
          {trip.seats
            .filter((s) => eligible(s) || picked(s))
            .map((s) => (
              <button
                key={s.code}
                type="button"
                disabled={failed && s.booked}
                onClick={() => preview(s)}
                className="flex w-full items-center gap-4 border-b border-line py-4 text-left text-xs hover:bg-white/5"
              >
                <Armchair size={17} color={picked(s) ? "#b8ffdc" : "currentColor"} />
                <strong className="min-w-14">{s.code}</strong>
                <div className="flex-1">
                  {s.cabin} · {s.window ? "Window" : "Aisle"}
                  <br />
                  {s.note}
                </div>
                <span>{s.booked ? "Booked" : picked(s) ? "Selected" : bdt(s.price)}</span>
              </button>
            ))}
        </div>
      )}
      {controls && !failed && !active && view.exploded && (
        <button type="button" className={pill + " absolute top-3 right-3"} onClick={() => setList(!list)}>
          {list ? <Rotate3D size={16} /> : <List size={16} />}
          {list ? "Cabin" : "Seat list"}
        </button>
      )}
      {controls && detail && !list && (
        <Tilt className="absolute top-3 left-3 max-w-[calc(100%-7.5rem)] rounded-xl border border-white/15 bg-ink/90 px-3 py-2 text-xs text-white backdrop-blur-md">
          <strong>
            {detail.code} · {detail.cabin} · {bdt(detail.price)}
          </strong>
          <div className="mt-1 text-[11px] text-mist">
            {detail.note} · {detail.window ? "Window" : "Aisle"}
            {detail.booked ? " · Booked" : ""}
          </div>
        </Tilt>
      )}
      {controls && active && !list && (
        <>
          <button
            type="button"
            className={pill + " absolute top-3 right-3"}
            onClick={() => onView({ preview: null })}
          >
            <X size={15} /> Back
          </button>
          <div
            data-lenis-prevent
            className="absolute inset-x-2 bottom-4 flex flex-wrap items-center justify-center gap-2"
          >
            <div className={pill + " !p-1"} role="group" aria-label="Journey lighting">
              {(["Day", "Dusk", "Night"] as const).map((light, i) => {
                const Icon = [Sun, Sunset, Moon][i];
                return (
                  <button
                    key={light}
                    type="button"
                    aria-label={light}
                    title={light}
                    className={toggle}
                    aria-pressed={view.light === light}
                    onClick={() => onView({ light })}
                  >
                    <Icon size={16} />
                  </button>
                );
              })}
            </div>
            <div className={pill + " !p-1"} role="group" aria-label="Look around">
              {([180, 360] as const).map((degrees) => (
                <button
                  type="button"
                  key={degrees}
                  className={toggle + " !w-13"}
                  aria-pressed={view.degrees === degrees}
                  onClick={() => onView({ degrees })}
                >
                  {degrees}°
                </button>
              ))}
            </div>
            {props.onSeat && !active.booked && (eligible(active) || picked(active)) && (
              <button
                type="button"
                className={pill + " !bg-signal !text-ink"}
                onClick={() => {
                  props.onSeat?.(active);
                  onView({ preview: null });
                }}
              >
                {picked(active) ? "Remove" : "Select"} {active.code}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function Cabin(props: CabinProps) {
  return <Viewer key={props.trip.id} {...props} />;
}
