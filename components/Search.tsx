"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  BusFront,
  CalendarDays,
  MapPin,
  Plane,
  Search as Lens,
  TrainFront,
  Users,
  X,
} from "lucide-react";
import { cities, classes, modes, type City, type Mode, type Search } from "@/lib/types";
import { destinations, dhakaDate, station, validSearch } from "@/lib/catalog";
import { ActionButton, Glide, spring } from "./Motion";

const icons = { Air: Plane, Rail: TrainFront, Coach: BusFront };
export function Modes({ value, onChange }: { value: Mode; onChange: (mode: Mode) => void }) {
  return (
    <Glide
      label="Transport mode"
      items={modes}
      value={value}
      onChange={onChange}
      render={(mode) => {
        const Icon = icons[mode];
        return (
          <>
            <Icon size={16} />
            {mode}
          </>
        );
      }}
    />
  );
}

export function changeMode(q: Search, mode: Mode): Search {
  const from = q.from === "Airport" && mode !== "Rail" ? "Dhaka" : q.from;
  const to = q.to === "Airport" && mode !== "Rail" ? "Dhaka" : q.to;
  const now = Date.now();
  const date =
    q.date < dhakaDate(now) || (mode === "Rail" && q.date > dhakaDate(now, 10))
      ? dhakaDate(now, 1)
      : q.date;
  return { ...q, from, to, date, mode, cabin: "All" };
}

export function dateLabel(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    weekday: "short",
    timeZone: "UTC",
  });
}

function Station({
  value,
  mode,
  items,
  set,
  label,
}: {
  value: City;
  mode: Mode;
  items: readonly City[];
  set: (city: City) => void;
  label: string;
}) {
  const [term, write] = useState<string | null>(null);
  const [index, highlight] = useState(0);
  const filtered = items.filter((c) =>
    station(c, mode)
      .toLowerCase()
      .includes((term ?? "").trim().toLowerCase()),
  );
  const ref = useRef<HTMLInputElement>(null);
  function select(city: City) {
    set(city);
    write(null);
    ref.current?.blur();
  }
  return (
    <div className="station field">
      <label>
        {label}
        <input
          ref={ref}
          value={term ?? value}
          autoComplete="off"
          placeholder={value}
          onFocus={() => {
            write("");
            highlight(0);
          }}
          onBlur={() => write(null)}
          onChange={(e) => {
            write(e.target.value);
            highlight(0);
          }}
          onKeyDown={(e) => {
            if (term === null) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              highlight(Math.min(filtered.length - 1, index + 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              highlight(Math.max(0, index - 1));
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (filtered[index]) select(filtered[index]);
            }
            if (e.key === "Escape") {
              e.preventDefault();
              ref.current?.blur();
            }
          }}
        />
      </label>
      {term !== null && (
        <div className="suggestions" data-lenis-prevent>
          {filtered.map((city, i) => (
            <button
              key={city}
              type="button"
              className={i === index ? "chosen" : ""}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => select(city)}
            >
              {station(city, mode)}
            </button>
          ))}
          {!filtered.length && <p>No matching station</p>}
        </div>
      )}
    </div>
  );
}

export function SearchPill({ query, open }: { query: Search; open: () => void }) {
  return (
    <button type="button" onClick={open} className="search-pill" aria-label="Search trips">
      <span>
        <MapPin />
        <span>
          <small>From</small>
          {query.from}
        </span>
      </span>
      <ArrowLeftRight className="route-swap" size={16} />
      <span>
        <MapPin />
        <span>
          <small>To</small>
          {query.to}
        </span>
      </span>
      <span>
        <CalendarDays />
        <span>
          <small>Departure</small>
          {dateLabel(query.date)}
        </span>
      </span>
      <span>
        <Users />
        <span>
          <small>Travellers</small>
          {query.passengers}
        </span>
      </span>
      <b>
        <Lens size={20} />
        <span>Search trips</span>
      </b>
    </button>
  );
}

export default function SearchForm({
  query,
  close,
  submit,
}: {
  query: Search;
  close: () => void;
  submit: (q: Search) => void;
}) {
  const [q, update] = useState(query);
  const [error, showError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [today] = useState(() => Date.now());
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const patch = (v: Partial<Search>) => {
    update((old) => ({ ...old, ...v }));
    showError("");
  };
  return (
    <dialog
      ref={dialog}
      className="search-dialog"
      aria-label="Find a journey"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
      data-lenis-prevent
    >
      <motion.form
        initial={{ y: 80, opacity: 0, scaleX: 0.9, scaleY: 0.4, borderRadius: 70 }}
        animate={{ y: 0, opacity: 1, scaleX: 1, scaleY: 1, borderRadius: 26 }}
        transition={spring}
        onSubmit={(e) => {
          e.preventDefault();
          if (!validSearch(q, Date.now())) return showError("Check your date and station pair.");
          submit(q);
        }}
      >
        <div className="spread">
          <h2>Find a journey</h2>
          <button type="button" className="circle" aria-label="Close search" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <Modes value={q.mode} onChange={(mode) => patch(changeMode(q, mode))} />
        <div className="field-row route-fields">
          <Station
            label="From"
            mode={q.mode}
            value={q.from}
            items={cities.filter((c) => c !== "Airport" || q.mode === "Rail")}
            set={(from) => {
              const options = destinations(from, q.mode);
              patch({
                from,
                to: options.includes(q.to) ? q.to : options.includes(q.from) ? q.from : options[0],
              });
            }}
          />
          <button
            type="button"
            className="circle"
            aria-label="Swap stations"
            onClick={() => patch({ to: q.from, from: q.to })}
          >
            <ArrowLeftRight size={16} />
          </button>
          <Station
            label="To"
            mode={q.mode}
            value={q.to}
            items={destinations(q.from, q.mode)}
            set={(to) => patch({ to })}
          />
        </div>
        <p className="fine">
          {station(q.from, q.mode)} → {station(q.to, q.mode)}
        </p>
        <div className="field-row">
          <label className="field">
            Journey date
            <input
              required
              type="date"
              value={q.date}
              min={dhakaDate(today)}
              max={q.mode === "Rail" ? dhakaDate(today, 10) : undefined}
              onChange={(e) => patch({ date: e.target.value })}
            />
          </label>
          <label className="field">
            Travellers
            <select value={q.passengers} onChange={(e) => patch({ passengers: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "person" : "people"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="field">Seat class</div>
        <Glide
          label="Seat class"
          items={["All", ...classes[q.mode]]}
          value={q.cabin}
          onChange={(cabin) => patch({ cabin })}
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <ActionButton submit>Show departures</ActionButton>
      </motion.form>
    </dialog>
  );
}
