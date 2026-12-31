"use client";

import { useCallback, useState, type Dispatch } from "react";
import { X } from "lucide-react";
import Cabin from "./scene/Cabin";
import { ActionButton, Glide, Tilt, Toggle } from "./Motion";
import { classes, type View } from "@/lib/types";
import { type Action, type Booking, quote } from "@/lib/booking";
import { bdt, clock } from "@/lib/catalog";
import { available } from "@/lib/seats";
import { dateLabel } from "./Search";

export default function SeatPicker({ b, send }: { b: Booking; send: Dispatch<Action> }) {
  const { trip, view, selected, search } = b;
  const [showLegend, legend] = useState(false);
  const change = useCallback((changes: Partial<View>) => send({ type: "view", changes }), [send]);
  const count = available(trip, search, view.windowOnly).length;
  const fare = quote(trip.mode, selected, b.extras);
  return (
    <section className={"picker " + (view.preview ? "previewing" : "")}>
      <div className="picker-tools">
        <div>
          <p className="eyebrow">
            {trip.from} → {trip.to}
          </p>
          <h2>{trip.service}</h2>
          <small>
            {dateLabel(search.date)} · {clock(trip.departure)}
          </small>
        </div>
        <Glide
          label="Seat class"
          items={["All", ...classes[trip.mode]]}
          value={search.cabin}
          onChange={(cabin) => send({ type: "class", cabin })}
        />
        <Toggle
          label="Window only"
          value={view.windowOnly}
          onChange={(windowOnly) => change({ windowOnly })}
        />
      </div>
      <div className="viewport">
        <Cabin
          trip={trip}
          view={view}
          onView={change}
          selected={selected}
          cabin={search.cabin}
          onSeat={(s) => send({ type: "toggle", code: s.code })}
        />
      </div>
      <div className="picker-foot">
        <div className="picker-help">
          <button className="fine" aria-expanded={showLegend} onClick={() => legend(!showLegend)}>
            {count} available · {showLegend ? "Hide key" : "Seat key"}
          </button>
          {showLegend ? (
            <p className="fine">Mint border · window &nbsp; × · booked &nbsp; ✓ · selected</p>
          ) : (
            <p className="fine">Choose a seat to see its view and price.</p>
          )}
        </div>
        <div className="chips">
          {selected.map((s) => (
            <button
              className="outline"
              key={s.code}
              aria-label={"Remove " + s.code}
              onClick={() => send({ type: "toggle", code: s.code })}
            >
              {s.code}
              <X size={12} />
            </button>
          ))}
        </div>
        <Tilt className="quote">
          <small>
            {selected.length} of {search.passengers} selected
          </small>
          <strong>{bdt(fare.total)}</strong>
        </Tilt>
        <ActionButton
          disabled={selected.length !== search.passengers}
          onPress={() => send({ type: "reserve", now: Date.now() })}
        >
          Reserve {search.passengers > 1 ? "seats" : "seat"}
        </ActionButton>
        {b.error && (
          <div className="error" role="alert">
            {b.error}
          </div>
        )}
      </div>
    </section>
  );
}
