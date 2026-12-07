import { NextRequest, NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { getBiometricServiceUrl } from "@/lib/biometricService";

const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

export async function POST(req: NextRequest) {
  const { userId, sessionClaims, getToken } = await auth();
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const speakerService = getBiometricServiceUrl();
  if (!speakerService) {
    return NextResponse.json(
      { error: "Biometric service is not configured" },
      { status: 503 },
    );
  }

  const convexToken = await getToken({ template: "convex" });
  if (!convexToken) return NextResponse.json({ error: "Could not verify session" }, { status: 401 });
  convex.setAuth(convexToken);

  const {
    audioBase64,
    audioList,
    phraseIndex,
    pensionerId,
    mode = "verify",
  } = await req.json();

  // ── Enrol ──────────────────────────────────────────────────────────────
  if (mode === "enrol") {
    const list: string[] = audioList ?? (audioBase64 ? [audioBase64] : []);
    if (!list.length)
      return NextResponse.json({ error: "Missing audio" }, { status: 400 });

    const res = await fetch(`${speakerService}/enrol/voice`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Service-Token": process.env.BIOMETRIC_SERVICE_API_KEY ?? "",
      },
      body: JSON.stringify({ audio_list: list }),
    });
    const data = await res.json();
    if (!res.ok)
      return NextResponse.json(
        { error: data.detail ?? "Enrolment failed" },
        { status: res.status },
      );

    // ── Advance onboarding step after voice enrolment ───────────────────
    // VoiceEnrolWidget saves the embedding via convex mutation directly,
    // so here we only need to advance the Clerk metadata step.
    const currentStep = sessionClaims?.metadata?.onboardingStep as
      | string
      | undefined;
    if (currentStep === "voice") {
      // Determine new biometric level from Convex if pensionerId provided
      let newLevel = "L2";
      if (pensionerId) {
        try {
          const p = await convex.query(api.pensioners.getById, {
            id: pensionerId as Id<"pensioners">,
          });
          newLevel = p?.hasFace ? "L3" : "L2";
        } catch {
          // Non-fatal
        }
      }

      const client = await clerkClient();
      await client.users.updateUserMetadata(userId, {
        publicMetadata: {
          ...sessionClaims?.metadata,
          onboardingStep: "docs",
          biometricLevel: newLevel,
        },
      });
    }

    return NextResponse.json({
      embedding: data.embedding,
      samples_used: data.samples_used,
    });
  }

  // ── Verify ─────────────────────────────────────────────────────────────
  if (!audioBase64)
    return NextResponse.json({ error: "Missing audio" }, { status: 400 });
  if (typeof pensionerId !== "string")
    return NextResponse.json(
      { error: "Missing pensioner ID" },
      { status: 400 },
    );
  if (phraseIndex === undefined || phraseIndex === null)
    return NextResponse.json({ error: "Missing phraseIndex" }, { status: 400 });

  let referenceEmbedding: unknown;
  try {
    const templates = await convex.query(api.biometrics.getVerificationTemplates, {
      pensionerId: pensionerId as Id<"pensioners">,
    });
    referenceEmbedding = templates?.voiceEncoding
      ? JSON.parse(templates.voiceEncoding)
      : null;
  } catch {
    return NextResponse.json({ error: "Could not load voice reference" }, { status: 403 });
  }
  if (!Array.isArray(referenceEmbedding))
    return NextResponse.json({ error: "No voice reference — re-enrol" }, { status: 422 });

  const res = await fetch(`${speakerService}/verify/voice`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Service-Token": process.env.BIOMETRIC_SERVICE_API_KEY ?? "",
    },
    body: JSON.stringify({
      audio_base64: audioBase64,
      embedding: referenceEmbedding,
      phrase_index: phraseIndex,
    }),
  });
  const data = await res.json();
  if (!res.ok)
    return NextResponse.json(
      { error: data.detail ?? "Verification failed" },
      { status: res.status },
    );

  return NextResponse.json({
    score: data.score,
    passed: data.passed,
    threshold: data.threshold,
    reason: data.reason,
    transcript: data.transcript,
    overlap: data.overlap,
    expected_phrase: data.expected_phrase,
  });
}
