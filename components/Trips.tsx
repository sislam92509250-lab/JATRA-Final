"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, SlidersHorizontal } from "lucide-react";
import { bdt, clock, dhakaDate } from "@/lib/catalog";
import { withHistory } from "@/lib/booking";
import { summary } from "@/lib/seats";
import { type Search, type Ticket, type Trip } from "@/lib/types";
import { ActionButton, Tilt } from "./Motion";
import { dateLabel } from "./Search";

export function Times({
  trip: t,
}: {
  trip: Pick<Trip, "departure" | "arrival" | "minutes" | "from" | "to">;
}) {
  return (
    <div className="times">
      <div>
        <strong>{clock(t.departure)}</strong>
        <small>{t.from}</small>
      </div>
      <div>
        <small>
          {Math.floor(t.minutes / 60)}h {t.minutes % 60}m
        </small>
        <span>
          <ArrowRight size={15} />
        </span>
      </div>
      <div>
        <strong>
          {clock(t.arrival)}
          {dhakaDate(t.departure) !== dhakaDate(t.arrival) && <sup>+1</sup>}
        </strong>
        <small>{t.to}</small>
      </div>
    </div>
  );
}

export default function Trips({
  search,
  history,
  edit,
  pick,
}: {
  search: Search;
  history: Ticket[];
  edit: () => void;
  pick: (t: Trip) => void;
}) {
  const [results, setResults] = useState<Trip[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ ...search, passengers: String(search.passengers) });
    setResults(null);
    setError("");
    fetch("/api/trips?" + params, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw Error("search failed");
        const data = await res.json();
        if (!controller.signal.aborted) setResults(data.trips);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load departures. Check the route or try again.");
      });
    return () => controller.abort();
  }, [search, attempt]);
  const trips = results
    ?.map((t) => withHistory(t, history))
    .filter((t) => summary(t, search).remaining >= search.passengers);
  return (
    <section className="workspace">
      <div className="spread wrap">
        <div>
          <p className="eyebrow">
            {search.mode} · {search.cabin === "All" ? "All classes" : search.cabin}
          </p>
          <h1>
            {search.from} → {search.to}
          </h1>
        </div>
        <button className="outline" onClick={edit}>
          <SlidersHorizontal size={16} /> Edit search
        </button>
      </div>
      <p className="caption">
        <CalendarDays size={16} />
        {dateLabel(search.date)} · {search.passengers} traveller{search.passengers > 1 ? "s" : ""} ·
        Bangladesh time
      </p>
      {error ? (
        <div role="alert" className="panel">
          <p>{error}</p>
          <button className="outline" onClick={() => retry((a) => a + 1)}>
            Retry
          </button>
        </div>
      ) : !trips ? (
        <div role="status" aria-label="Loading trips" className="stack">
          <div className="shimmer trip-row" />
          <div className="shimmer trip-row" />
        </div>
      ) : !trips.length ? (
        <div className="panel">
          <h2>No departures available</h2>
          <p className="fine">Try another date or seat class.</p>
          <ActionButton onPress={edit}>Change search</ActionButton>
        </div>
      ) : (
        trips.map((t) => {
          const { price, remaining } = summary(t, search);
          return (
            <Tilt key={t.id} className="trip-row">
              <div>
                <h3>{t.service}</h3>
                <p className="fine">
                  {t.origin}
                  <br />
                  {t.destination}
                </p>
              </div>
              <Times trip={t} />
              <div className="quote">
                <small>{search.cabin === "All" ? "From" : "Per seat"}</small>
                <strong>{bdt(price ?? 0)}</strong>
                <small>{remaining} seats left</small>
              </div>
              <ActionButton onPress={() => pick(t)}>Choose seats</ActionButton>
            </Tilt>
          );
        })
      )}
      <small>Demo schedules and fares · No live inventory</small>
    </section>
  );
}
