import { findTrips, validSearch } from "@/lib/catalog";
import { summary } from "@/lib/seats";
import type { Search } from "@/lib/types";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = {
    mode: params.get("mode"),
    from: params.get("from"),
    to: params.get("to"),
    date: params.get("date"),
    cabin: params.get("cabin") ?? "All",
    passengers: Number(params.get("passengers") ?? 1),
  } as Partial<Search>;
  const now = Date.now();
  if (!validSearch(query, now)) {
    return Response.json({ error: "Invalid route, date, class or passenger count." }, { status: 400 });
  }
  const trips = findTrips(query, now).map((t) => ({ ...t, ...summary(t, query) }));
  return Response.json({ now, trips }, { headers: { "Cache-Control": "no-store" } });
}
