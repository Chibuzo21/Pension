"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "sonner";
import { Eye, Loader2, X } from "lucide-react";

type ReviewDecision = "matched" | "mismatch" | "recapture";
type ReviewMaterial = {
  selfieUrl: string;
  documents: { filename: string; mimeType: string; url: string }[];
};

const STATUS_LABELS: Record<string, string> = {
  matched: "Reviewed · matched",
  mismatch: "Reviewed · mismatch",
  recapture: "Reviewed · recapture requested",
};

export function AdminFaceReview({
  pensionerId,
  fullName,
  hasReferencePhoto,
  faceReviewStatus,
}: {
  pensionerId: Id<"pensioners">;
  fullName: string;
  hasReferencePhoto: boolean;
  faceReviewStatus?: string;
}) {
  const beginReview = useMutation(api.biometrics.beginFaceReview);
  const completeReview = useMutation(api.biometrics.completeFaceReview);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [material, setMaterial] = useState<ReviewMaterial | null>(null);
  const [note, setNote] = useState("");

  async function handleOpen() {
    setOpen(true);
    setLoading(true);
    setMaterial(null);
    try {
      setMaterial(await beginReview({ pensionerId }));
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not open the selfie review"));
    } finally {
      setLoading(false);
    }
  }

  async function handleDecision(decision: ReviewDecision) {
    setSaving(true);
    try {
      await completeReview({ pensionerId, decision, note: note.trim() || undefined });
      toast.success("Face enrollment review recorded");
      setOpen(false);
      setMaterial(null);
      setNote("");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save the review"));
    } finally {
      setSaving(false);
    }
  }

  if (!hasReferencePhoto) {
    return (
      <p className='mt-3 rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground'>
        No enrollment selfie is available for admin review.
      </p>
    );
  }

  if (faceReviewStatus && faceReviewStatus !== "pending") {
    return (
      <p className='mt-3 rounded-xl border border-border bg-card px-4 py-3 text-xs font-medium text-primary'>
        {STATUS_LABELS[faceReviewStatus] ?? "Face enrollment reviewed"}
      </p>
    );
  }

  return (
    <>
      <div className='mt-3 rounded-xl border border-border bg-card p-4'>
        <p className='text-xs font-semibold text-foreground'>Face enrollment review</p>
        <p className='mt-1 text-[11px] text-muted-foreground'>
          Compare the enrollment selfie with the submitted ID card. This review does not change the pensioner’s verification status.
        </p>
        <Button className='mt-3 w-full' size='sm' onClick={handleOpen}>
          <Eye className='mr-1.5 h-3.5 w-3.5' /> Review selfie
        </Button>
      </div>

      {open && (
        <div
          className='fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 sm:p-6'
          role='presentation'
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setOpen(false);
          }}>
          <section
            role='dialog'
            aria-modal='true'
            aria-labelledby='face-review-title'
            className='max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-background shadow-2xl'>
            <div className='sticky top-0 z-10 flex items-center justify-between border-b bg-background px-4 py-3 sm:px-6'>
              <div>
                <h2 id='face-review-title' className='text-sm font-semibold'>
                  Review enrollment photo
                </h2>
                <p className='text-xs text-muted-foreground'>{fullName}</p>
              </div>
              <Button
                variant='ghost'
                size='icon'
                aria-label='Close review'
                disabled={saving}
                onClick={() => setOpen(false)}>
                <X className='h-4 w-4' />
              </Button>
            </div>

            {loading ? (
              <div className='flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground'>
                <Loader2 className='h-4 w-4 animate-spin' /> Opening protected review…
              </div>
            ) : material ? (
              <div className='space-y-5 p-4 sm:p-6'>
                <div className='grid gap-4 md:grid-cols-2'>
                  <ReviewImage title='Enrollment selfie' src={material.selfieUrl} />
                  <div className='space-y-3'>
                    <h3 className='text-xs font-semibold text-foreground'>Submitted ID card</h3>
                    {material.documents.length ? (
                      material.documents.map((document, index) => (
                        <div key={`${document.filename}-${index}`} className='space-y-1'>
                          <p className='truncate text-[10px] text-muted-foreground'>
                            {document.filename}
                          </p>
                          <ReviewDocument document={document} />
                        </div>
                      ))
                    ) : (
                      <div className='flex min-h-64 items-center justify-center rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground'>
                  No ID Card document has been uploaded. You can request a new selfie or mark a mismatch, but a match requires an ID card to compare.
                      </div>
                    )}
                  </div>
                </div>

                <label className='block space-y-1.5'>
                  <span className='text-xs font-medium'>Review note (optional)</span>
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={500}
                    rows={2}
                    className='w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
                    placeholder='Add a short reason or observation'
                  />
                </label>

                <div className='flex flex-wrap justify-end gap-2 border-t pt-4'>
                  <Button variant='outline' disabled={saving} onClick={() => handleDecision("recapture")}>
                    Request new selfie
                  </Button>
                  <Button variant='destructive' disabled={saving} onClick={() => handleDecision("mismatch")}>
                    Mark mismatch
                  </Button>
                  <Button disabled={saving || material.documents.length === 0} onClick={() => handleDecision("matched")}>
                    {saving && <Loader2 className='mr-1.5 h-3.5 w-3.5 animate-spin' />}
                    Matches ID photo
                  </Button>
                </div>
              </div>
            ) : (
              <div className='p-8 text-center text-sm text-muted-foreground'>
                Could not load review images. Close this panel and try again.
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function ReviewImage({ title, src }: { title: string; src: string }) {
  return (
    <div className='space-y-1.5'>
      <h3 className='text-xs font-semibold text-foreground'>{title}</h3>
      <img
        src={src}
        alt={title}
        className='max-h-[60vh] min-h-64 w-full rounded-xl border bg-muted object-contain'
      />
    </div>
  );
}

function ReviewDocument({
  document,
}: {
  document: { filename: string; mimeType: string; url: string };
}) {
  if (document.mimeType.startsWith("image/")) {
    return <ReviewImage title={document.filename} src={document.url} />;
  }
  if (document.mimeType === "application/pdf") {
    return (
      <iframe
        title={document.filename}
        src={document.url}
        className='h-[60vh] min-h-64 w-full rounded-xl border bg-muted'
      />
    );
  }
  return (
    <a
      href={document.url}
      target='_blank'
      rel='noopener noreferrer'
      className='flex min-h-32 items-center justify-center rounded-xl border border-dashed text-xs text-primary underline'>
      Open submitted document
    </a>
  );
}
