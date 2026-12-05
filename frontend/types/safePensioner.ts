import type { Doc } from "@/convex/_generated/dataModel";

export type SafePensioner = Omit<
  Doc<"pensioners">,
  | "nin"
  | "bvn"
  | "faceEncoding"
  | "faceEmbedding"
  | "voiceEncoding"
  | "referencePhotoStorageId"
  | "fingerprintCredentialId"
  | "fingerprintPublicKey"
  | "fingerprintSignCount"
  | "fingerprintAaguid"
  | "verificationCode"
  | "accountNumber"
  | "faceReviewViewedByUserId"
  | "faceReviewedByUserId"
  | "faceReviewNote"
> & {
  hasNin: boolean;
  hasBvn: boolean;
  hasFace: boolean;
  hasVoice: boolean;
  hasReferencePhoto: boolean;
  hasBankAccount: boolean;
};

export type SafeNextOfKin = Omit<Doc<"nextOfKin">, "nin" | "bvn"> & {
  hasNin: boolean;
  hasBvn: boolean;
};
