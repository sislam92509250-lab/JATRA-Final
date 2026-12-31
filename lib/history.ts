"use client";

import type { Ticket } from "./types";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const cloudEnabled = Boolean(url && key);
let instance: Promise<SupabaseClient> | undefined;
const storage = "jatra:history:v1";

function client() {
  if (!url || !key) throw Error("Supabase is disabled");
  const endpoint = url,
    publicKey = key;
  return (instance ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(endpoint, publicKey, { auth: { persistSession: true, detectSessionInUrl: false } }),
  ));
}

function isTicket(t: unknown): t is Ticket {
  if (!t || typeof t !== "object") return false;
  const pass = t as Ticket;
  return (
    typeof pass.pnr === "string" &&
    typeof pass.issuedAt === "number" &&
    typeof pass.trip?.id === "string" &&
    Number.isFinite(pass.trip.departure) &&
    Number.isFinite(pass.trip.arrival) &&
    Array.isArray(pass.trip.via) &&
    Array.isArray(pass.seats) &&
    pass.seats.length > 0 &&
    Array.isArray(pass.names) &&
    Number.isFinite(pass.fare?.total)
  );
}

export function mergeHistory(...lists: Ticket[][]) {
  return Array.from(
    new Map(
      lists
        .flat()
        .filter(isTicket)
        .map((t) => [t.pnr, t]),
    ).values(),
  ).sort((a, b) => b.issuedAt - a.issuedAt);
}

export function localHistory(): Ticket[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storage) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isTicket) : [];
  } catch {
    return [];
  }
}

export function saveLocal(ticket: Ticket) {
  localStorage.setItem(storage, JSON.stringify(mergeHistory(localHistory(), [ticket])));
}

export async function restoreCloud(): Promise<Ticket[]> {
  const db = await client();
  const session = await db.auth.getSession();
  if (session.error) throw session.error;
  if (!session.data.session) return [];
  const { data, error } = await db
    .from("jatra_tickets")
    .select("ticket")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((row) => row.ticket).filter(isTicket);
}

export async function saveCloud(ticket: Ticket) {
  const db = await client();
  const session = await db.auth.getSession();
  if (session.error) throw session.error;
  if (!session.data.session) {
    const { error } = await db.auth.signInAnonymously();
    if (error) throw error;
  }
  const { error } = await db.from("jatra_tickets").insert({ pnr: ticket.pnr, ticket });
  if (error && error.code !== "23505") throw error;
}
