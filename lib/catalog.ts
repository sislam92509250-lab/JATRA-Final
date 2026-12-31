import { cities, classes, modes, type City, type Mode, type Search, type Trip } from "./types";
import { seatsFor, summary } from "./seats";

export const maxSeats = 4;
const day = 86_400_000;
const offset = 6 * 3_600_000;

export function dhakaDate(time = Date.now(), days = 0) {
  return new Date(time + offset + days * day).toISOString().slice(0, 10);
}

export function clock(time: number) {
  return new Date(time + offset).toISOString().slice(11, 16);
}

export function bdt(value: number) {
  return "৳" + value.toLocaleString("en-BD");
}

export function initialSearch(now: number): Search {
  return {
    from: "Khulna",
    to: "Dhaka",
    mode: "Rail",
    date: dhakaDate(now, 1),
    cabin: "All",
    passengers: 1,
  };
}

type Terminal = Exclude<City, "Airport" | "Dhaka">;
type Service = [name: string, out: string, back: string, minutes: number];
type Corridor = {
  via: string[];
  Rail: [number, number, number, number];
  Coach: [number, number, number];
  Air: [number, number];
  trains: [Service, Service];
  road: number;
  flight: number;
};

// Daily demo services. Fares follow the class order in types.ts
export const routes: Record<Terminal, Corridor> = {
  Khulna: {
    via: ["Padma Bridge", "Bhanga", "Jashore"],
    Rail: [505, 966, 1450, 1950],
    Coach: [650, 1000, 1400],
    Air: [4200, 7200],
    trains: [
      ["Sundarban Express", "08:15", "21:45", 455],
      ["Chitra Express", "19:30", "09:00", 510],
    ],
    road: 285,
    flight: 45,
  },
  Chattogram: {
    via: ["Bhairab", "Cumilla", "Feni"],
    Rail: [345, 656, 980, 1480],
    Coach: [680, 1250, 1800],
    Air: [4500, 8200],
    trains: [
      ["Sonar Bangla Express", "07:00", "17:00", 300],
      ["Subarna Express", "16:30", "07:00", 315],
    ],
    road: 360,
    flight: 55,
  },
  Sylhet: {
    via: ["Bhairab", "Shaistaganj", "Sreemangal"],
    Rail: [320, 610, 920, 1350],
    Coach: [620, 1100, 1550],
    Air: [3900, 6800],
    trains: [
      ["Parabat Express", "06:30", "15:00", 395],
      ["Jayantika Express", "11:15", "11:45", 435],
    ],
    road: 330,
    flight: 50,
  },
  Rajshahi: {
    via: ["Tangail", "Jamuna Bridge", "Ishwardi"],
    Rail: [340, 650, 950, 1400],
    Coach: [700, 1200, 1650],
    Air: [4100, 7300],
    trains: [
      ["Silk City Express", "14:40", "07:40", 350],
      ["Padma Express", "22:45", "16:00", 360],
    ],
    road: 345,
    flight: 50,
  },
  "Cox's Bazar": {
    via: ["Cumilla", "Chattogram", "Dohazari"],
    Rail: [695, 1325, 1750, 2360],
    Coach: [1050, 1850, 2550],
    Air: [5600, 9800],
    trains: [
      ["Cox's Bazar Express", "22:30", "12:30", 540],
      ["Parjatak Express", "06:15", "20:00", 510],
    ],
    road: 590,
    flight: 70,
  },
};

const stops: Record<City, [string, string, string]> = {
  Dhaka: ["Kamalapur", "Arambagh", "Hazrat Shahjalal · DAC"],
  Airport: ["Biman Bandar", "Airport Road", "Hazrat Shahjalal · DAC"],
  Khulna: ["Khulna Railway Station", "Sonadanga", "via Jashore Airport · JSR"],
  Chattogram: ["Chattogram Railway Station", "Dampara", "Shah Amanat · CGP"],
  Sylhet: ["Sylhet Railway Station", "Kadamtali", "Osmani · ZYL"],
  Rajshahi: ["Rajshahi Railway Station", "Shiroil", "Shah Makhdum · RJH"],
  "Cox's Bazar": ["Cox's Bazar Railway Station", "Kolatoli", "Cox's Bazar Airport · CXB"],
};

export function station(city: City, mode: Mode) {
  const index = mode === "Rail" ? 0 : mode === "Coach" ? 1 : 2;
  return city + " · " + stops[city][index];
}

function hub(city: City) {
  return city === "Dhaka" || city === "Airport";
}

export function destinations(from: City, mode: Mode) {
  return cities.filter(
    (to) =>
      hub(from) !== hub(to) &&
      (![from, to].includes("Airport") || (mode === "Rail" && ![from, to].includes("Khulna"))),
  );
}

export function validSearch(q: Partial<Search>, now: number): q is Search {
  const { mode, from, to, date, cabin, passengers } = q;
  if (
    !mode ||
    !modes.includes(mode) ||
    !from ||
    !cities.includes(from) ||
    !to ||
    !destinations(from, mode).includes(to)
  )
    return false;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const time = Date.parse(date + "T00:00:00+06:00");
  return (
    Number.isFinite(time) &&
    dhakaDate(time) === date &&
    date >= dhakaDate(now) &&
    (mode !== "Rail" || date <= dhakaDate(now, 10)) &&
    (cabin === "All" || classes[mode].some((c) => c === cabin)) &&
    typeof passengers === "number" &&
    Number.isInteger(passengers) &&
    passengers >= 1 &&
    passengers <= maxSeats
  );
}

export function findTrips(q: Search, now = Date.now()): Trip[] {
  if (!validSearch(q, now)) return [];
  const { mode, date, from, to } = q;
  const outward = hub(from);
  const end = (outward ? to : from) as Terminal;
  const route = routes[end];
  const airport = from === "Airport" || to === "Airport";
  const services: Service[] =
    mode === "Rail"
      ? route.trains
      : mode === "Air"
        ? [
            ["Biman Bangladesh Airlines", "08:40", "10:20", route.flight],
            ["US-Bangla Airlines", "16:15", "18:10", route.flight],
          ]
        : [
            ["Green Line", "07:30", "13:30", route.road],
            ["Shyamoli", "22:00", "22:30", route.road + 30],
          ];

  return services
    .map(([service, out, back, duration], i) => {
      const start = Date.parse(date + "T" + (outward ? out : back) + ":00+06:00");
      const departure = start + (from === "Airport" ? 25 * 60_000 : 0);
      const minutes = duration - (airport ? 25 : 0);
      const id = [mode, end, outward ? "out" : "back", date, i].join("/");
      const boarding = { Rail: "Platform ", Air: "Gate ", Coach: "Bay " }[mode] + (i + 2);
      const via = mode === "Air" ? [] : [...route.via];
      if (mode === "Rail" && service === "Chitra Express") {
        via.splice(0, 2, "Jamuna Bridge", "Ishwardi");
      }
      return {
        id,
        mode,
        from,
        to,
        origin: station(from, mode),
        destination: station(to, mode),
        service,
        boarding,
        via: outward ? via : via.reverse(),
        departure,
        arrival: departure + minutes * 60_000,
        minutes,
        seats: seatsFor(id, mode, route[mode]),
      };
    })
    .filter((t) => t.departure > now && summary(t, q).remaining >= q.passengers)
    .sort((a, b) => a.departure - b.departure);
}
