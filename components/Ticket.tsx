"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { CheckCircle2, Download, Printer } from "lucide-react";
import type { Ticket as Pass } from "@/lib/types";
import { bdt, clock, dhakaDate } from "@/lib/catalog";
import { Times } from "./Trips";
import { Tilt } from "./Motion";
import JourneyTools, { Breakdown } from "./JourneyTools";

export default function Ticket({ ticket, home }: { ticket: Pass; home: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const { trip, seats, names, fare, payment, pnr } = ticket;
  const data = JSON.stringify({
    demo: "JATRA",
    pnr,
    service: trip.service,
    from: trip.origin,
    to: trip.destination,
    departure: trip.departure,
    seats: seats.map((s) => s.code),
    boarding: trip.boarding,
  });
  const [file, setFile] = useState("");
  useEffect(() => {
    let alive = true;
    let url = "";
    async function createDownload() {
      await document.fonts.ready;
      const code = holder.current?.querySelector("canvas");
      if (!code) return;
      const sheet = document.createElement("canvas");
      sheet.width = 1200;
      sheet.height = 1560;
      const ctx = sheet.getContext("2d")!;
      ctx.fillStyle = "#f5f7f4";
      ctx.fillRect(0, 0, 1200, 1560);
      function print(text: string, y: number, size = 32, x = 72, max = 1056) {
        ctx.fillStyle = "#102123";
        ctx.font = "700 " + size + 'px "Manrope Variable","Noto Sans Bengali",sans-serif';
        ctx.fillText(text, x, y, max);
      }
      print("JATRA     /     DEMO E-TICKET", 110, 38);
      print(pnr, 110, 38, 815, 315);
      print(trip.from + "  →  " + trip.to, 230, 76);
      print(trip.mode + "   ·   " + trip.service + "   ·   " + trip.boarding, 305);
      print(
        "DEPART     " +
          dhakaDate(trip.departure) +
          "     " +
          clock(trip.departure) +
          "     " +
          trip.origin,
        400,
        30,
      );
      print(
        "ARRIVE       " +
          dhakaDate(trip.arrival) +
          "     " +
          clock(trip.arrival) +
          "     " +
          trip.destination,
        458,
        30,
      );
      ctx.fillStyle = "#bac8c7";
      ctx.fillRect(72, 510, 1056, 3);
      seats.forEach((s, i) =>
        print(s.code + "     /     " + s.cabin + "     /     " + names[i], 590 + i * 70, 34),
      );
      print("Paid via " + payment + "     ·     " + bdt(fare.total), 927, 46);
      print(
        "Base " +
          bdt(fare.base) +
          "   ·   Fee " +
          bdt(fare.fee) +
          "   ·   VAT " +
          bdt(fare.vat) +
          "   ·   Extras " +
          bdt(fare.meal + fare.luggage),
        994,
        28,
      );
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(code, 72, 1050, 420, 420);
      print("Bangladesh time  ·  UTC+6", 1210, 30, 540, 580);
      print("Simulation only", 1290, 35, 540, 580);
      print("Invalid for travel", 1350, 30, 540, 580);
      sheet.toBlob((blob) => {
        if (!alive || !blob) return;
        url = URL.createObjectURL(blob);
        setFile(url);
      }, "image/png");
    }
    void createDownload();
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ticket]);
  return (
    <div className="pass-page">
      <p className="caption no-print">
        <CheckCircle2 size={18} /> Demo booking confirmed
      </p>
      <Tilt className="ticket">
        <div className="spread">
          <strong className="brand">JATRA</strong>
          <b>PNR · {pnr}</b>
        </div>
        <p>
          {trip.mode} · {trip.service}
        </p>
        <Times trip={trip} />
        <div className="pass-stations">
          <div>
            {dhakaDate(trip.departure)} · {trip.origin}
          </div>
          <div>
            {dhakaDate(trip.arrival)} · {trip.destination}
          </div>
        </div>
        <div className="pass-info">
          <div>
            <b>{trip.boarding}</b>
            {seats.map((s, i) => (
              <p key={s.code}>
                <b>{s.code}</b> · {s.cabin}
                <br />
                {names[i]}
              </p>
            ))}
            <p>
              {payment} · {bdt(fare.total)}
            </p>
          </div>
          <div className="qr" ref={holder}>
            <QRCodeCanvas
              value={data}
              size={420}
              level="M"
              marginSize={4}
              title={"Demo boarding pass " + pnr}
            />
          </div>
        </div>
        <small>Demo e-ticket · Invalid for travel · Bangladesh time</small>
      </Tilt>
      <div className="stack no-print">
        <div className="actions">
          <a
            className="outline"
            aria-disabled={!file}
            href={file || undefined}
            download={"JATRA-" + pnr + ".png"}
          >
            <Download size={16} /> {file ? "Download PNG" : "Preparing PNG"}
          </a>
          <button className="outline" onClick={() => window.print()}>
            <Printer size={16} /> Print / PDF
          </button>
        </div>
        <JourneyTools ticket={ticket} />
        <details className="panel">
          <summary>Fare breakdown</summary>
          <Breakdown fare={fare} />
        </details>
        <button className="subtle" onClick={home}>
          Book another journey →
        </button>
      </div>
    </div>
  );
}
