"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { MapPinned, ReceiptText, X } from "lucide-react";
import type { Fare, Ticket } from "@/lib/types";
import { bdt, clock } from "@/lib/catalog";
import { refund, refundTiers } from "@/lib/booking";
import { spring } from "./Motion";

export function Breakdown({ fare }: { fare: Fare }) {
  const lines = [
    ["Base fare", fare.base],
    ["Online fee", fare.fee],
    ["Meal", fare.meal],
    ["Extra luggage", fare.luggage],
    ["VAT · 5%", fare.vat],
  ] as const;
  return (
    <dl className="breakdown">
      {lines
        .filter(([, amount]) => amount > 0)
        .map(([label, amount]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{bdt(amount)}</dd>
          </div>
        ))}
      <div>
        <dt>Total</dt>
        <dd>{bdt(fare.total)}</dd>
      </div>
    </dl>
  );
}

export default function JourneyTools({ ticket }: { ticket: Ticket }) {
  const [tool, open] = useState<"tracker" | "refund" | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  const [now, tick] = useState(ticket.issuedAt);
  const [hours, setHours] = useState<number | null>(null);
  useEffect(() => {
    if (!tool) return;
    const el = ref.current!;
    el.showModal();
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => {
      el.close();
      clearInterval(timer);
    };
  }, [tool]);
  const { trip } = ticket;
  const stops = [trip.from, ...trip.via, trip.to];
  const progress = Math.min(1, Math.max(0, (now - trip.departure) / (trip.arrival - trip.departure)));
  const remaining = (trip.departure - now) / 3600000;
  return (
    <>
      <div className="actions">
        <button className="outline" onClick={() => open("tracker")}>
          <MapPinned size={16} /> Route tracker
        </button>
        <button className="outline" onClick={() => open("refund")}>
          <ReceiptText size={16} /> Refund policy
        </button>
      </div>
      {tool && (
        <dialog
          ref={ref}
          className="drawer"
          onCancel={() => open(null)}
          onClick={(e) => {
            if (e.target === ref.current) open(null);
          }}
          aria-label={tool === "tracker" ? "Route tracker" : "Refund policy"}
        >
          <motion.section
            initial={{ x: 120, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={spring}
          >
            <div className="spread">
              <span className="eyebrow">Journey · {ticket.pnr}</span>
              <button className="circle" aria-label="Close drawer" onClick={() => open(null)}>
                <X size={18} />
              </button>
            </div>
            {tool === "tracker" ? (
              <>
                <h2>Route tracker</h2>
                <p className="fine">Schedule preview · estimated position</p>
                <h3>
                  {now < trip.departure
                    ? "Awaiting departure"
                    : now >= trip.arrival
                      ? "Arrived"
                      : Math.round(progress * 100) + "% complete"}
                </h3>
                <progress value={progress} max={1} aria-label="Journey progress" />
                <ol className="stops">
                  {stops.map((s, i) => {
                    const time =
                      trip.departure + ((trip.arrival - trip.departure) * i) / (stops.length - 1);
                    return (
                      <li key={s + i} className={time <= now ? "passed" : ""}>
                        {s}
                        <span>{clock(time)}</span>
                      </li>
                    );
                  })}
                </ol>
                <p className="fine">
                  Intermediate times are estimates. This demo uses the schedule and your device clock.
                </p>
              </>
            ) : (
              <>
                <h2>Refund estimate</h2>
                <p className="fine">
                  Demo policy · deductions apply to the base fare. Fees, VAT and extras are excluded.
                </p>
                <div className="breakdown">
                  {refundTiers.map(({ hours, percent }, i) => (
                    <div key={hours}>
                      {hours}
                      {i === 0 ? "+" : "–" + refundTiers[i - 1].hours} hours{" "}
                      <span>{percent}% deducted</span>
                    </div>
                  ))}
                  <div>
                    Under 6 hours <span>No refund</span>
                  </div>
                </div>
                <label className="field">
                  Hours before departure
                  <input
                    type="range"
                    min="0"
                    max="72"
                    step="1"
                    value={hours ?? Math.min(72, Math.max(0, remaining))}
                    onChange={(e) => setHours(+e.target.value)}
                  />
                </label>
                <button className="fine" onClick={() => setHours(null)}>
                  Use current time
                </button>
                <h3>
                  {hours === null ? "Refund now" : "Refund at " + hours + "h"} ·{" "}
                  {bdt(refund(ticket, hours === null ? now : trip.departure - hours * 3600000))}
                </h3>
              </>
            )}
          </motion.section>
        </dialog>
      )}
    </>
  );
}
