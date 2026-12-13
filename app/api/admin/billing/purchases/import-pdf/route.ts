
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      message: "PDF import API is not implemented yet.",
      data: null,
    },
    { status: 501 }
  );
}
