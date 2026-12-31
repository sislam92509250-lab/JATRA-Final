import { classes, type Mode, type Seat, type Search, type Trip } from "./types";

type Zone = [rows: number, left: number, right: number, pitch: number];

// Metres, with the front of the vehicle towards negative Z
const zones: Record<Mode, Zone[]> = {
  Rail: [
    [6, 2, 2, 0.89],
    [5, 1, 2, 1.02],
    [4, 1, 2, 1.16],
    [4, 1, 1, 1.96],
  ],
  Coach: [
    [6, 2, 2, 0.84],
    [4, 1, 2, 1.02],
    [3, 1, 1, 1.23],
  ],
  Air: [
    [12, 3, 3, 0.79],
    [3, 2, 2, 1.09],
  ],
};

export const halfWidth = { Rail: 1.46, Coach: 1.29, Air: 1.84 };

export function seatsFor(id: string, mode: Mode, fares: number[]): Seat[] {
  const seats: Seat[] = [];
  let seed = 7;
  for (const c of id) seed = (Math.imul(31, seed) + c.charCodeAt(0)) >>> 0;
  let row = 0;
  let z = 0;

  for (let i = zones[mode].length - 1; i >= 0; i--) {
    const [rows, left, right, pitch] = zones[mode][i];
    const cabin = classes[mode][i];
    const width = halfWidth[mode] - 0.25;
    const prefix = ["KA", "KHA", "GA", "GHA"][i];
    for (let r = 0; r < rows; r++) {
      row++;
      for (let c = 0; c < left + right; c++) {
        const side = c < left ? -1 : 1;
        const count = c < left ? left : right;
        const column = c < left ? left - c - 1 : c - left;
        const x = side * (0.25 + (width * (column + 0.5)) / count);
        const number = r * (left + right) + c + 1;
        const code = mode === "Rail" ? prefix + "-" + number : row + "ABCDEF"[c];
        const facing = mode === "Rail" && r % 4 >= 2 ? "Backward" : "Forward";
        const space = cabin === "AC Berth" ? "berth" : "pitch";
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        seats.push({
          code,
          cabin,
          price: fares[i],
          row,
          x,
          z: z + pitch / 2,
          pitch,
          facing,
          window: column === count - 1,
          aisle: column === 0,
          booked: seed % 100 < 23,
          note: Math.round(pitch * 100) + " cm " + space + " · " + facing,
        });
      }
      z += pitch;
    }
  }
  return seats.map((s) => ({ ...s, z: s.z - z / 2 }));
}

export function available(trip: Trip, search: Search, windowOnly = false) {
  return trip.seats.filter(
    (s) => !s.booked && (!windowOnly || s.window) && (search.cabin === "All" || search.cabin === s.cabin),
  );
}

export function summary(trip: Trip, search: Search) {
  const open = available(trip, search);
  return {
    remaining: open.length,
    price: open.length ? Math.min(...open.map((s) => s.price)) : null,
  };
}
