import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getBiometricServiceUrl } from "@/lib/biometricService";

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const serviceUrl = getBiometricServiceUrl();
  if (!serviceUrl) {
    return NextResponse.json(
      { error: "Biometric service is not configured" },
      { status: 503 },
    );
  }

  try {
    const response = await fetch(`${serviceUrl}/phrases`, {
      cache: "no-store",
    });
    const body = await response.json();
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json(
      { error: "Biometric service is unavailable" },
      { status: 503 },
    );
  }
}
