import { NextResponse } from "next/server";
import { fetchAllDolaresFresh } from "@/lib/dolar";

export async function GET() {
  const quotes = await fetchAllDolaresFresh();

  if (quotes.length === 0) {
    return NextResponse.json(
      { error: "No se pudo obtener la cotización en este momento." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { quotes },
    { headers: { "Cache-Control": "no-store" } }
  );
}
