"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import { ArrowDown, ArrowLeft, ArrowUpRight, Box, Ticket as Stub } from "lucide-react";
import type { Search, Seat, Ticket as Pass, Trip, View } from "@/lib/types";
import { bdt, dhakaDate, findTrips } from "@/lib/catalog";
import { begin, reduceBooking, withHistory } from "@/lib/booking";
import {
  cloudEnabled,
  localHistory,
  mergeHistory,
  restoreCloud,
  saveCloud,
  saveLocal,
} from "@/lib/history";
import SearchForm, { changeMode, dateLabel, Modes, SearchPill } from "./Search";
import Trips from "./Trips";
import SeatPicker from "./SeatPicker";
import Checkout from "./Checkout";
import Ticket from "./Ticket";
import Cabin from "./scene/Cabin";

const exterior: View = { exploded: false, preview: null, windowOnly: false, light: "Day", degrees: 180 };

function Brand({ home }: { home: () => void }) {
  return (
    <button className="brand" type="button" aria-label="JATRA home" onClick={home}>
      <svg width="32" height="26" viewBox="0 0 40 32" aria-hidden="true">
        <path fill="currentColor" d="M1 28 15 4h7L8 28zm11 0L26 4h7L19 28zm11 0 10-17 5 9-5 8z" />
      </svg>
      JATRA
    </button>
  );
}

function BookingFlow({
  search,
  trip,
  seed,
  leave,
  finish,
}: {
  search: Search;
  trip: Trip;
  seed?: Seat;
  leave: () => void;
  finish: (p: Pass) => void;
}) {
  const [b, send] = useReducer(reduceBooking, null, () => {
    const state = begin(search, trip);
    return seed ? reduceBooking(state, { type: "toggle", code: seed.code }) : state;
  });
  const done = useRef(false);
  useEffect(() => {
    if (b.ticket && !done.current) {
      done.current = true;
      finish(b.ticket);
    }
  }, [b.ticket, finish]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [b.step]);
  const seats = b.step === "seats";
  if (b.ticket) return null;
  return (
    <>
      {!b.view.preview && (
        <header className="nav inner">
          <button
            className="back"
            onClick={() => (seats ? leave() : send({ type: "release", now: Date.now() }))}
          >
            <ArrowLeft size={17} /> {seats ? "Departures" : "Release seats"}
          </button>
          <span className="eyebrow">{seats ? "Seat selection" : "Demo checkout"}</span>
        </header>
      )}
      {seats ? <SeatPicker b={b} send={send} /> : <Checkout b={b} send={send} />}
    </>
  );
}

type Screen = "home" | "results" | "booking" | "history" | "pass";

export default function Jatra({ initial, now }: { initial: Search; now: number }) {
  const [query, setQuery] = useState(initial);
  const [screen, setScreen] = useState<Screen>("home");
  const [editing, edit] = useState(false);
  const [history, setHistory] = useState<Pass[]>([]);
  const [notice, report] = useState("");
  const [trip, pick] = useState<Trip | null>(null);
  const [seed, preselect] = useState<Seat>();
  const [pass, show] = useState<Pass | null>(null);
  const [view, setView] = useState(exterior);
  const [scrolled, setScrolled] = useState(false);
  const [inMap, map] = useState(false);
  const root = useRef<HTMLElement>(null);
  const change = useCallback((patch: Partial<View>) => setView((v) => ({ ...v, ...patch })), []);
  const demo = useMemo(() => {
    const first =
      findTrips({ ...query, cabin: "All", passengers: 1 }, now)[0] ??
      findTrips({ ...query, date: dhakaDate(now, 1), cabin: "All", passengers: 1 }, now)[0];
    return withHistory(first, history);
  }, [query, now, history]);

  useEffect(() => {
    let alive = true;
    const load = () => setHistory((prev) => mergeHistory(prev, localHistory()));
    load();
    window.addEventListener("storage", load);
    if (cloudEnabled)
      restoreCloud()
        .then((tickets) => {
          if (alive) setHistory((prev) => mergeHistory(prev, tickets));
        })
        .catch(() => {
          if (alive) report("Cloud history is unavailable. Showing local tickets.");
        });
    return () => {
      alive = false;
      window.removeEventListener("storage", load);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    if (screen !== "home") return;
    function move() {
      setScrolled(window.scrollY > 70);
      map(window.scrollY > window.innerHeight * 1.96);
    }
    move();
    window.addEventListener("scroll", move, { passive: true });
    return () => window.removeEventListener("scroll", move);
  }, [screen]);

  function home() {
    setView(exterior);
    setScreen("home");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function finish(ticket: Pass) {
    setHistory((prev) => mergeHistory(prev, [ticket]));
    show(ticket);
    setScreen("pass");
    try {
      saveLocal(ticket);
    } catch {
      report("Local storage is unavailable. Download your ticket now.");
    }
    if (cloudEnabled)
      saveCloud(ticket).catch(() => report("Cloud save failed. Download this ticket to keep a copy."));
  }
  function book(t: Trip, seat?: Seat) {
    pick(t);
    preselect(seat);
    setScreen("booking");
  }
  const isHome = screen === "home",
    inspecting = view.exploded || inMap,
    preview = !!view.preview;
  const historyButton = (
    <button className="my-trips" onClick={() => setScreen("history")}>
      <Stub size={18} /> My trips
    </button>
  );
  return (
    <MotionConfig reducedMotion="user">
      <main>
        {isHome && (
          <section className="journey" ref={root}>
            <div
              className={"hero stage " + (inspecting ? "inspecting " : "") + (preview ? "in-seat" : "")}
            >
              <div className="world">
                <Cabin
                  trip={demo}
                  view={view}
                  onView={change}
                  scrollRoot={root}
                  onSeat={(s) => book(demo, s)}
                />
              </div>
              {!preview && (
                <>
                  <header className="nav">
                    <Brand home={home} />
                    <Modes
                      value={query.mode}
                      onChange={(mode) => {
                        setQuery(changeMode(query, mode));
                        change({ preview: null });
                      }}
                    />
                    {historyButton}
                  </header>
                  <div className="journey-base">
                    <div className="scene-bar">
                      <button
                        className="inspect"
                        onClick={() => {
                          if (inspecting) home();
                          else change({ exploded: true });
                        }}
                      >
                        <Box size={17} /> {inspecting ? "Exterior view" : "Inspect cabin"}
                      </button>
                      <span className="scene-hint">
                        {inspecting
                          ? "Choose a seat to preview"
                          : scrolled
                            ? "Explore the cabin"
                            : "Scroll to explore"}{" "}
                        <ArrowDown size={15} />
                      </span>
                    </div>
                    <SearchPill query={query} open={() => edit(true)} />
                  </div>
                </>
              )}
            </div>
          </section>
        )}
        {screen !== "booking" && !isHome && (
          <header className="nav inner no-print">
            <button className="back" onClick={home}>
              <ArrowLeft size={17} /> Home
            </button>
            <Brand home={home} />
            {historyButton}
          </header>
        )}
        {screen === "results" && (
          <Trips search={query} history={history} edit={() => edit(true)} pick={book} />
        )}
        {screen === "booking" && trip && (
          <BookingFlow
            search={query}
            trip={trip}
            seed={seed}
            leave={() => setScreen("results")}
            finish={finish}
          />
        )}
        {screen === "history" && (
          <section className="workspace">
            <p className="eyebrow">Purchase history</p>
            <h1>My trips</h1>
            <p className="fine">
              {cloudEnabled
                ? "Tickets for this guest session and browser"
                : "Tickets saved in this browser"}
            </p>
            {!history.length && (
              <div className="panel stack">
                <h2>No trips yet</h2>
                <button className="outline" onClick={home}>
                  Find a journey <ArrowUpRight size={16} />
                </button>
              </div>
            )}
            {history.map((t) => (
              <motion.button
                key={t.pnr}
                className="panel history-row"
                whileHover={{ y: -2 }}
                onClick={() => {
                  show(t);
                  setScreen("pass");
                }}
              >
                <span>
                  <strong>
                    {t.trip.from} → {t.trip.to}
                  </strong>
                  <small>
                    {dateLabel(dhakaDate(t.trip.departure))} · {t.trip.service}
                  </small>
                </span>
                <span>
                  {bdt(t.fare.total)}
                  <small>{t.pnr}</small>
                </span>
                <ArrowUpRight size={19} />
              </motion.button>
            ))}
          </section>
        )}
        {screen === "pass" && pass && <Ticket ticket={pass} home={home} />}
        {notice && (screen === "history" || screen === "pass") && (
          <p role="status" className="notice no-print">
            {notice}
          </p>
        )}
        {editing && (
          <SearchForm
            query={query}
            close={() => edit(false)}
            submit={(q) => {
              setQuery(q);
              edit(false);
              setView(exterior);
              setScreen("results");
            }}
          />
        )}
      </main>
    </MotionConfig>
  );
}
