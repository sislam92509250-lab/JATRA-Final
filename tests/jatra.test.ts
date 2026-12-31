import assert from "node:assert/strict";
import * as T from "three";
import { classes, cities, modes, payments, type Search, type View } from "../lib/types";
import { destinations, dhakaDate, findTrips, initialSearch, routes, validSearch } from "../lib/catalog";
import { available, summary } from "../lib/seats";
import { begin, reduceBooking, refund, demoOtp, holdMs, type Action } from "../lib/booking";
import { Rig, eye } from "../components/scene/CameraRig";
import { buildSeats } from "../components/scene/Seats";
import { buildVehicle } from "../components/scene/Vehicle";

const now = Date.parse("2026-12-31T18:00:00Z");
const initial = initialSearch(now);
assert.equal(dhakaDate(now), "2027-01-01");
assert.equal(dhakaDate(now - 1), "2026-12-31");
assert(validSearch({ ...initial, date: dhakaDate(now, 10) }, now));
for (const invalid of [
  { date: dhakaDate(now, 11) },
  { date: "2027-02-30" },
  { passengers: 0 },
  { passengers: 5 },
  { passengers: 1.5 },
  { to: initial.from },
  { date: dhakaDate(now, -1) },
]) {
  assert(!validSearch({ ...initial, ...invalid }, now));
}
let listings = 0,
  checkouts = 0,
  positions = 0,
  windows = 0;
for (const mode of modes) {
  for (const from of cities)
    for (const to of destinations(from, mode)) {
      const q: Search = { ...initial, mode, from, to, passengers: 4 };
      const trips = findTrips(q, now);
      assert.equal(trips.length, 2);
      assert.deepEqual(trips, findTrips(q, now));
      for (const trip of trips) {
        listings++;
        assert.equal(trip.departure + trip.minutes * 60000, trip.arrival);
        assert.equal(new Set(trip.seats.map((s) => s.code)).size, trip.seats.length);
        assert.equal(new Set(trip.seats.map((s) => [s.x, s.z].join("/"))).size, trip.seats.length);
        const city = ([from, to] as const).find((c) => c !== "Dhaka" && c !== "Airport")!;
        const fares = routes[city][mode];
        for (const [i, cabin] of classes[mode].entries()) {
          const details = { ...q, cabin };
          assert.equal(summary(trip, details).price, fares[i]);
          assert(available(trip, details, true).every((s) => s.window && s.cabin === cabin));
        }
        const seats = available(trip, q);
        for (const payment of payments) {
          let state = begin(q, trip);
          const send = (a: Action) => {
            state = reduceBooking(state, a);
          };
          const booked = trip.seats.find((s) => s.booked);
          if (booked) send({ type: "toggle", code: booked.code });
          assert.equal(state.selected.length, 0);
          for (const s of seats.slice(0, 5)) send({ type: "toggle", code: s.code });
          assert.equal(state.selected.length, 4);
          send({ type: "reserve", now });
          assert.equal(state.expiresAt, now + 240000);
          const expired = reduceBooking(state, { type: "tick", now: now + holdMs });
          assert.equal(expired.step, "seats");
          assert.equal(expired.selected.length, 0);
          const details = {
            names: ["Asha", "Imran", "Mila", "Rafi"],
            mobile: "01700000000",
            email: "demo@example.com",
            document: "NID" as const,
            identifier: "1234567890",
          };
          send({ type: "submit", details: { ...details, identifier: "abc" }, now });
          assert.equal(state.step, "details");
          send({ type: "submit", details, now });
          send({ type: "verify", otp: "000000", now });
          assert.equal(state.step, "otp");
          send({ type: "verify", otp: demoOtp, now });
          send({ type: "extras", extras: { meal: true, luggage: true }, now });
          send({ type: "pay", payment, now });
          send({ type: "confirm", heldMs: 400, pnr: "JTDEMO1", now });
          assert.equal(Boolean(state.ticket), false);
          assert.equal(
            reduceBooking(state, { type: "confirm", now: now + holdMs, heldMs: 1600, pnr: "JTDEMO1" })
              .ticket,
            null,
          );
          send({ type: "confirm", heldMs: 1550, now: now + 2000, pnr: "JTDEMO1" });
          const ticket = state.ticket;
          if (!ticket) throw Error("Ticket missing");
          assert.equal(ticket.payment, payment);
          assert(!("identifier" in ticket));
          const f = ticket.fare;
          assert.equal(f.total, f.base + f.fee + f.meal + f.luggage + f.vat);
          if (mode === "Rail") assert.equal(f.fee, 80);
          assert.equal(available(state.trip, q).length, seats.length - 4);
          assert.equal(refund(ticket, trip.departure - 21600000), Math.round(f.base * 0.25));
          assert.equal(refund(ticket, trip.departure - 21599999), 0);
          checkouts++;
        }
      }
    }
  const trip = findTrips({ ...initial, mode }, now)[0];
  const root = new T.Scene();
  const rig = new Rig(trip);
  const body = buildVehicle(root, trip),
    chairs = buildSeats(root, trip);
  const view: View = { light: "Day", degrees: 180, preview: null, windowOnly: false, exploded: true };
  const ray = new T.Raycaster();
  for (const seat of trip.seats) {
    view.preview = seat.code;
    view.degrees = 180;
    for (let frame = 0; frame < 65; frame++) rig.step(view, 0, 1.6, 1 / 60, false, null);
    assert(rig.camera.position.distanceTo(eye(seat)) < 0.00001);
    assert.equal(rig.open, 0);
    body(rig, new T.Color("white"));
    chairs(rig, { trip, view, onView: () => {} }, null);
    root.updateMatrixWorld();
    ray.set(rig.camera.position, rig.camera.getWorldDirection(new T.Vector3()));
    const hits = ray.intersectObjects(root.children).filter((h) => h.object.visible);
    assert((hits[0]?.distance ?? Infinity) > 0.08, mode + " " + seat.code + " eye obstruction");
    if (seat.window) {
      ray.set(eye(seat), new T.Vector3(Math.sign(seat.x), 0, 0));
      const wall = ray.intersectObjects(root.children).find((h) => h.object.visible);
      assert((wall?.distance ?? Infinity) > 1, mode + " " + seat.code + " window obstruction");
      windows++;
    }
    rig.move(9, 1);
    rig.step(view, 0, 0.6, 0.1, true, null);
    assert(Math.abs(rig.yaw) <= Math.PI / 2);
    view.degrees = 360;
    rig.move(5, 0);
    rig.step(view, 0, 0.6, 0.1, true, null);
    rig.move(5, 0);
    rig.step(view, 0, 0.6, 0.1, true, null);
    assert(rig.yaw > Math.PI);
    view.preview = null;
    rig.step(view, 0, 1, 0.1, true, null);
    positions++;
  }
}
console.log({ listings, checkouts, positions, windows });
