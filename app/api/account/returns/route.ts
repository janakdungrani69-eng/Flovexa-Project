import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Flovexa maintains a strict No-Return Policy on luxury artisanal fragrances to preserve product hygiene, purity, and bottle seal integrity. Cancellations are only permitted within 24 hours of ordering prior to courier dispatch.",
    },
    { status: 400 }
  );
}
