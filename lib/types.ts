export const modes = ["Air", "Rail", "Coach"] as const;
export type Mode = (typeof modes)[number];

export const classes = {
  Rail: ["Shovan Chair", "Snigdha", "AC Seat", "AC Berth"],
  Coach: ["Economy", "Business", "First"],
  Air: ["Economy", "Business"],
} as const;
export type Cabin = (typeof classes)[Mode][number];

export const cities = [
  "Dhaka",
  "Airport",
  "Khulna",
  "Chattogram",
  "Sylhet",
  "Rajshahi",
  "Cox's Bazar",
] as const;
export type City = (typeof cities)[number];

export interface Search {
  mode: Mode;
  from: City;
  to: City;
  date: string;
  cabin: Cabin | "All";
  passengers: number;
}

export interface Seat {
  code: string;
  cabin: Cabin;
  price: number;
  row: number;
  x: number;
  z: number;
  pitch: number;
  facing: "Forward" | "Backward";
  window: boolean;
  aisle: boolean;
  booked: boolean;
  note: string;
}

export interface Trip {
  id: string;
  mode: Mode;
  from: City;
  to: City;
  origin: string;
  destination: string;
  service: string;
  boarding: string;
  via: string[];
  departure: number;
  arrival: number;
  minutes: number;
  seats: Seat[];
}

export type Light = "Day" | "Dusk" | "Night";
export interface View {
  light: Light;
  degrees: 180 | 360;
  preview: string | null;
  exploded: boolean;
  windowOnly: boolean;
}

export const documents = ["NID", "Birth Registration", "Passport"] as const;
export const payments = ["bKash", "Nagad", "Rocket", "Upay", "Visa", "Mastercard", "DBBL Nexus"] as const;
export type Payment = (typeof payments)[number];

export interface Details {
  names: string[];
  mobile: string;
  email: string;
  document: (typeof documents)[number];
  identifier: string;
}

export interface Extras {
  meal: boolean;
  luggage: boolean;
}

export interface Fare {
  base: number;
  fee: number;
  vat: number;
  meal: number;
  luggage: number;
  total: number;
}

export interface Ticket {
  pnr: string;
  issuedAt: number;
  trip: Omit<Trip, "seats">;
  seats: Seat[];
  names: string[];
  fare: Fare;
  payment: Payment;
}
