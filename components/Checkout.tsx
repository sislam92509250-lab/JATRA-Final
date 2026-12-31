"use client";

import { useEffect, useState, type Dispatch, type FormEvent } from "react";
import { Check, Clock3, CreditCard, Smartphone, Wallet } from "lucide-react";
import { documents, payments, type Details } from "@/lib/types";
import { bdt, clock } from "@/lib/catalog";
import { addOns, demoOtp, quote, type Action, type Booking } from "@/lib/booking";
import { ActionButton, Hold, Tilt, Toggle } from "./Motion";
import { Breakdown } from "./JourneyTools";
import { dateLabel } from "./Search";

function Passengers({ b, send }: { b: Booking; send: Dispatch<Action> }) {
  const [details, set] = useState<Details>(
    b.details ?? {
      names: b.selected.map(() => ""),
      email: "",
      mobile: "",
      document: "NID",
      identifier: "",
    },
  );
  function patch(next: Partial<Details>) {
    set((d) => ({ ...d, ...next }));
  }
  const example = { NID: "1234567890", "Birth Registration": "12345678901234567", Passport: "DEMO12345" };
  function demo() {
    patch({
      names: b.selected.map((_, i) => ["Asha Khan", "Rafi Islam", "Nila Ahmed", "Imran Ali"][i]),
      mobile: "01700000000",
      email: "traveller@example.com",
      identifier: example[details.document],
    });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    send({ type: "submit", details, now: Date.now() });
  }
  return (
    <form className="panel stack" onSubmit={submit} autoComplete="off">
      <div className="spread wrap">
        <h2>Passenger details</h2>
        <button type="button" onClick={demo} className="subtle">
          Use demo details
        </button>
      </div>
      <p className="fine">
        Use fictional details only. Your demo passenger names appear on the ticket and in history.
      </p>
      {b.selected.map((s, i) => (
        <label className="field" key={s.code}>
          Passenger {i + 1} · {s.code}
          <input
            required
            maxLength={70}
            minLength={2}
            value={details.names[i]}
            placeholder="Full name"
            onChange={(e) =>
              patch({ names: details.names.map((n, k) => (k === i ? e.target.value : n)) })
            }
          />
        </label>
      ))}
      <div className="field-row">
        <label className="field">
          Mobile
          <input
            type="tel"
            autoComplete="off"
            required
            maxLength={20}
            value={details.mobile}
            onChange={(e) => patch({ mobile: e.target.value })}
            placeholder="01XXXXXXXXX"
          />
        </label>
        <label className="field">
          Email
          <input
            type="email"
            required
            maxLength={150}
            value={details.email}
            onChange={(e) => patch({ email: e.target.value })}
            placeholder="you@example.com"
          />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          Identity document
          <select
            value={details.document}
            onChange={(e) => patch({ document: e.target.value as Details["document"], identifier: "" })}
          >
            {documents.map((doc) => (
              <option key={doc}>{doc}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Demo {details.document} number
          <input
            required
            maxLength={17}
            value={details.identifier}
            placeholder={example[details.document]}
            onChange={(e) => patch({ identifier: e.target.value })}
          />
        </label>
      </div>
      <p className="fine">
        {details.document === "NID"
          ? "10, 13 or 17 digits"
          : details.document === "Passport"
            ? "6–12 letters or numbers"
            : "17 digits"}{" "}
        · Format check only
      </p>
      <ActionButton submit>Verify mobile</ActionButton>
    </form>
  );
}

function OTP({ b, send }: { b: Booking; send: Dispatch<Action> }) {
  const [otp, set] = useState("");
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault();
        send({ type: "verify", otp, now: Date.now() });
      }}
    >
      <Smartphone />
      <h2>Verify your mobile</h2>
      <p>Demo verification for {b.details?.mobile}</p>
      <p className="fine">
        Use <b>{demoOtp}</b> below. No SMS will be sent.
      </p>
      <label className="field">
        Six-digit code
        <input
          required
          inputMode="numeric"
          autoComplete="off"
          className="otp"
          maxLength={6}
          value={otp}
          onChange={(e) => set(e.target.value.replace(/\D/g, ""))}
        />
      </label>
      <ActionButton submit disabled={otp.length !== 6}>
        Verify code
      </ActionButton>
      <button type="button" className="subtle" onClick={() => send({ type: "edit", now: Date.now() })}>
        Edit passenger details
      </button>
    </form>
  );
}

function Payment({ b, send }: { b: Booking; send: Dispatch<Action> }) {
  return (
    <div className="panel stack">
      <h2>Payment method</h2>
      <p className="fine">Simulated checkout. No credentials, transfer or actual charge.</p>
      {["Mobile wallet", "Debit or credit card"].map((title, i) => (
        <div key={title}>
          <div className="caption">
            {i ? <CreditCard size={15} /> : <Wallet size={15} />}
            {title}
          </div>
          <div className="methods">
            {(i ? payments.slice(4) : payments.slice(0, 4)).map((payment) => (
              <button
                key={payment}
                aria-pressed={b.payment === payment}
                onClick={() => send({ type: "pay", payment, now: Date.now() })}
              >
                {payment}
                {b.payment === payment && <Check size={15} />}
              </button>
            ))}
          </div>
        </div>
      ))}
      {b.payment && (
        <p className="fine">
          {payments.slice(0, 4).includes(b.payment)
            ? b.payment + " · Demo wallet ending 0000"
            : b.payment + " · Demo card ending 4242"}
        </p>
      )}
      <Hold
        disabled={!b.payment}
        done={(heldMs) =>
          send({
            type: "confirm",
            heldMs,
            now: Date.now(),
            pnr: "JT" + crypto.randomUUID().slice(0, 8).toUpperCase(),
          })
        }
      />
      <button className="subtle" onClick={() => send({ type: "edit", now: Date.now() })}>
        Edit passenger details
      </button>
    </div>
  );
}

export default function Checkout({ b, send }: { b: Booking; send: Dispatch<Action> }) {
  const { trip, step, expiresAt, selected, extras } = b;
  const [now, refresh] = useState(() => Date.now());
  useEffect(() => {
    const update = () => {
      const time = Date.now();
      refresh(time);
      send({ type: "tick", now: time });
    };
    const timer = setInterval(update, 250);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [send]);
  const remaining = Math.max(0, Math.ceil(((expiresAt ?? now) - now) / 1000));
  const fare = quote(trip.mode, selected, extras);
  return (
    <section className="workspace">
      <div className="spread checkout-head">
        <div>
          <p className="eyebrow">Step {step === "details" ? 1 : step === "otp" ? 2 : 3} / 3 · Checkout</p>
          <h1>
            {trip.from} → {trip.to}
          </h1>
        </div>
        <div className={"timer " + (remaining < 60 ? "error" : "")} role="timer">
          <Clock3 size={16} /> {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
        </div>
      </div>
      <div className="checkout">
        <div className="stack">
          {b.error && (
            <p role="alert" className="error">
              {b.error}
            </p>
          )}
          {step === "details" ? (
            <Passengers b={b} send={send} />
          ) : step === "otp" ? (
            <OTP b={b} send={send} />
          ) : (
            <Payment b={b} send={send} />
          )}
        </div>
        <Tilt className="panel stack">
          <h3>{trip.service}</h3>
          <p className="fine">
            {dateLabel(b.search.date)} · {clock(trip.departure)} · {trip.boarding}
          </p>
          <p>{selected.map((s) => s.code + " · " + s.cabin).join(", ")}</p>
          {(["meal", "luggage"] as const).map((key) => (
            <Toggle
              key={key}
              value={extras[key]}
              label={(key === "meal" ? "Meal" : "Extra luggage") + " · " + bdt(addOns[key]) + " each"}
              onChange={(v) => send({ type: "extras", extras: { ...extras, [key]: v }, now: Date.now() })}
            />
          ))}
          <Breakdown fare={fare} />
          <p className="fine">
            Your seats are held for up to four minutes. Leaving checkout releases the hold.
          </p>
        </Tilt>
      </div>
    </section>
  );
}
