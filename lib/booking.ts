import {
  documents,
  payments,
  type Details,
  type Extras,
  type Fare,
  type Mode,
  type Payment,
  type Search,
  type Seat,
  type Ticket,
  type Trip,
  type View,
} from "./types";
import { maxSeats, validSearch } from "./catalog";
import { available } from "./seats";

export const holdMs = 240_000;
export const confirmMs = 1_500;
export const demoOtp = "246810";

// Prototype amounts in taka per passenger
export const fees = { Rail: 20, Coach: 30, Air: 100 };
export const addOns = { meal: 180, luggage: 250 };
export const vatRate = 0.05;

export function quote(mode: Mode, seats: Seat[], extras: Extras): Fare {
  const base = seats.reduce((sum, s) => sum + s.price, 0);
  const fee = fees[mode] * seats.length;
  const meal = extras.meal ? addOns.meal * seats.length : 0;
  const luggage = extras.luggage ? addOns.luggage * seats.length : 0;
  const vat = Math.round((base + fee + meal + luggage) * vatRate);
  return { base, fee, meal, luggage, vat, total: base + fee + meal + luggage + vat };
}

export const refundTiers = [
  { hours: 48, percent: 10 },
  { hours: 24, percent: 25 },
  { hours: 12, percent: 50 },
  { hours: 6, percent: 75 },
];

export function refund(ticket: Ticket, now: number) {
  const hours = (ticket.trip.departure - now) / 3_600_000;
  const percent = refundTiers.find((t) => hours >= t.hours)?.percent ?? 100;
  return Math.round((ticket.fare.base * (100 - percent)) / 100);
}

export function validDetails(d: Details, count: number) {
  const mobile = d.mobile.replace(/[\s-]/g, "");
  const id = d.identifier.trim();
  const patterns = {
    NID: /^(?:\d{10}|\d{13}|\d{17})$/,
    "Birth Registration": /^\d{17}$/,
    Passport: /^[A-Z0-9]{6,12}$/i,
  };
  return (
    d.names.length === count &&
    d.names.every((n) => n.trim().length >= 2) &&
    /^(?:\+?88)?01[3-9]\d{8}$/.test(mobile) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim()) &&
    documents.includes(d.document) &&
    patterns[d.document].test(id)
  );
}

export function withHistory(trip: Trip, tickets: Ticket[]): Trip {
  const taken = new Set(
    tickets.filter((t) => t.trip.id === trip.id).flatMap((t) => t.seats.map((s) => s.code)),
  );
  return {
    ...trip,
    seats: trip.seats.map((s) => (taken.has(s.code) ? { ...s, booked: true } : s)),
  };
}

export interface Booking {
  step: "seats" | "details" | "otp" | "payment" | "ticket";
  search: Search;
  trip: Trip;
  selected: Seat[];
  view: View;
  extras: Extras;
  expiresAt: number | null;
  details: Details | null;
  payment: Payment | null;
  ticket: Ticket | null;
  error: string;
}

export function begin(search: Search, trip: Trip): Booking {
  return {
    search,
    trip,
    step: "seats",
    selected: [],
    extras: { meal: false, luggage: false },
    view: { light: "Day", degrees: 180, preview: null, exploded: true, windowOnly: false },
    expiresAt: null,
    details: null,
    payment: null,
    ticket: null,
    error: "",
  };
}

export type Action =
  | { type: "view"; changes: Partial<View> }
  | { type: "toggle"; code: string }
  | { type: "class"; cabin: Search["cabin"] }
  | { type: "reserve" | "tick" | "release" | "edit"; now: number }
  | { type: "extras"; extras: Extras; now: number }
  | { type: "submit"; details: Details; now: number }
  | { type: "verify"; otp: string; now: number }
  | { type: "pay"; payment: Payment; now: number }
  | { type: "confirm"; heldMs: number; pnr: string; now: number };

export function reduceBooking(b: Booking, a: Action): Booking {
  const { search, trip, selected, step, expiresAt } = b;
  const fail = (error: string) => ({ ...b, error });
  if (step === "ticket") return b;
  if ("now" in a && expiresAt !== null && a.now >= expiresAt) {
    return { ...begin(search, trip), error: "Your hold expired. Choose seats again." };
  }
  if (a.type === "release") return begin(search, trip);
  if (a.type === "tick") return b;
  if (step === "seats") {
    if (a.type === "view") {
      const view = { ...b.view, ...a.changes };
      if (view.preview && !trip.seats.some((s) => s.code === view.preview)) return b;
      return { ...b, view };
    }
    if (a.type === "class") {
      return { ...b, search: { ...search, cabin: a.cabin }, error: "" };
    }
    if (a.type === "toggle") {
      const next = selected.filter((s) => s.code !== a.code);
      if (next.length < selected.length) return { ...b, selected: next, error: "" };
      const seat = available(trip, search, b.view.windowOnly).find((s) => s.code === a.code);
      if (!seat) return fail("This seat is unavailable for your search.");
      if (selected.length >= Math.min(maxSeats, search.passengers)) {
        return fail("Remove a seat before adding another.");
      }
      return { ...b, selected: [...selected, seat], error: "" };
    }
    if (a.type !== "reserve") return b;
    if (!validSearch(search, a.now) || trip.departure <= a.now) {
      return fail("Choose a later departure.");
    }
    if (selected.length !== search.passengers) return fail("Select one seat per passenger.");
    return {
      ...b,
      step: "details",
      expiresAt: Math.min(a.now + holdMs, trip.departure),
      view: { ...b.view, preview: null },
      error: "",
    };
  }

  if (expiresAt === null) return b;
  if (a.type === "extras") return { ...b, extras: a.extras };
  if (a.type === "edit") return { ...b, step: "details", payment: null, error: "" };
  if (step === "details" && a.type === "submit") {
    if (!validDetails(a.details, selected.length)) return fail("Check your passenger details.");
    return { ...b, step: "otp", details: a.details, error: "" };
  }
  if (step === "otp" && a.type === "verify") {
    if (a.otp !== demoOtp) return fail("The demo code doesn't match.");
    return { ...b, step: "payment", error: "" };
  }
  if (step !== "payment" || !b.details) return b;
  if (a.type === "pay" && payments.includes(a.payment)) {
    return { ...b, payment: a.payment, error: "" };
  }
  if (a.type !== "confirm") return b;
  if (!b.payment) return fail("Choose a payment method.");
  if (!(a.heldMs >= confirmMs) || !a.pnr.trim()) return fail("Hold to confirm.");
  const { seats, ...journey } = trip;
  const ticket: Ticket = {
    pnr: a.pnr,
    issuedAt: a.now,
    trip: journey,
    seats: selected,
    names: b.details.names.map((name) => name.trim()),
    payment: b.payment,
    fare: quote(trip.mode, selected, b.extras),
  };
  return {
    ...b,
    step: "ticket",
    ticket,
    details: null,
    expiresAt: null,
    error: "",
    trip: withHistory(trip, [ticket]),
  };
}
