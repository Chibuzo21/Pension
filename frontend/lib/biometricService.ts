export function getBiometricServiceUrl(): string | null {
  const configuredUrl = process.env.SPEAKER_SERVICE_URL?.trim();
  if (configuredUrl) return configuredUrl.replace(/\/+$/, "");

  // Keep local development convenient, but fail clearly in deployed builds
  // instead of silently trying to reach localhost inside a Vercel function.
  return process.env.NODE_ENV === "development"
    ? "http://localhost:8000"
    : null;
}
