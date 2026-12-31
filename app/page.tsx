import { connection } from "next/server";
import Jatra from "@/components/Jatra";
import { initialSearch } from "@/lib/catalog";
import "@/components/interface.css";

export default async function Page() {
  await connection();
  const now = Date.now();
  return <Jatra initial={initialSearch(now)} now={now} />;
}
