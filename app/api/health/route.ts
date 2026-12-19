import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "nimbuslab-ps1",
      roll_no: "YOUR_FULL_ROLL_NO", // replace with your actual roll number
      problem: "PS1",
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}