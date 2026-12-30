import React, { useState } from 'react';
import { Flag, ShieldCheck, Star } from 'lucide-react';
import { checkReviewEligibility, computePublishedRatingSummary } from '../lib/domainRules';
import { formatDateShort } from '../lib/currency';
import { EmptyState, SignInPromptCard } from './PortalLayout';
import {
  REVIEW_STATUS_LABELS,
  type BookingRequest,
  type PropertyReview,
  type ReviewStatus,
} from '../types/stayscope';

const REVIEW_BADGE: Record<ReviewStatus, string> = {
  draft: 'bg-slate-100 text-[#64748B] border-slate-200',
  submitted: 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/25',
  under_review: 'bg-amber-50 text-[#B45309] border-amber-200',
  published: 'bg-emerald-50 text-[#10B981] border-emerald-200',
  changes_requested: 'bg-amber-50 text-[#B45309] border-amber-200',
  rejected: 'bg-red-50 text-[#DC2626] border-red-200',
  hidden: 'bg-slate-100 text-[#64748B] border-slate-200',
};

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${REVIEW_BADGE[status]}`}>
      {REVIEW_STATUS_LABELS[status]}
    </span>
  );
}

// Public Property Details Section — published reviews ONLY, zero fake ratings
export function PropertyReviewsSection({
  reviews,
}: {
  reviews: PropertyReview[];
}) {
  const published = reviews.filter((r) => r.status === 'published');
  const summary = computePublishedRatingSummary(published);

  return (
    <section className="border-t border-slate-200 pt-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#1E293B]">Student reviews</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Calculated strictly from moderated, published reviews linked to confirmed stays.
          </p>
        </div>
        {summary.count > 0 && summary.averageOverall !== null && (
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3.5 py-2">
            <Star className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B]" />
            <span className="font-mono text-base font-bold text-[#1E293B]">{summary.averageOverall}</span>
            <span className="text-xs text-[#64748B]">({summary.count} published review{summary.count === 1 ? '' : 's'})</span>
          </div>
        )}
      </div>

      {published.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-[#64748B]">
          No published reviews yet for this property. Ratings are never fabricated.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            {[
              ['Room accuracy', summary.breakdown.roomAccuracy],
              ['Cleanliness', summary.breakdown.cleanliness],
              ['Facilities', summary.breakdown.facilities],
              ['Location', summary.breakdown.locationExperience],
              ['Communication', summary.breakdown.communicationSupport],
              ['Value', summary.breakdown.valueForMoney],
            ].map(([label, score]) => (
              <div key={String(label)} className="bg-white border border-slate-200 rounded-lg p-3">
                <p className="text-[#64748B] truncate">{label}</p>
                <p className="font-mono font-semibold text-[#1E293B] mt-0.5">{score ?? 'N/A'}</p>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            {published.map((r) => (
              <article key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#1E293B]">{r.reviewerDisplayName}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#047857] bg-[#10B981]/12 px-2 py-0.5 rounded">
                      <ShieldCheck className="w-3 h-3" />
                      {r.verificationLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#1E293B] flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                      {r.overallRating}/5
                    </span>
                    <span className="font-mono text-[#64748B]">{formatDateShort(r.submittedAt)}</span>
                  </div>
                </div>
                {r.comment && <p className="text-sm text-[#1E293B] leading-relaxed">{r.comment}</p>}
                {r.providerResponse && (
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3 text-xs">
                    <p className="font-semibold text-[#2563EB]">Provider response</p>
                    <p className="text-[#1E293B] mt-1 leading-relaxed">{r.providerResponse}</p>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export function StudentReviewsView({
  bookings,
  reviews,
  user,
  signingIn,
  onSignIn,
  onSubmitReview,
}: {
  bookings: BookingRequest[];
  reviews: PropertyReview[];
  user: { uid: string; displayName: string | null } | null;
  signingIn: boolean;
  onSignIn: () => void;
  onSubmitReview: (payload: {
    booking: BookingRequest;
    isAnonymous: boolean;
    overallRating: number;
    roomAccuracy: number;
    cleanliness: number;
    facilities: number;
    locationExperience: number;
    communicationSupport: number;
    valueForMoney: number;
    comment: string;
  }) => Promise<void>;
}) {
  const eligibleBookings = bookings.filter((b) =>
    checkReviewEligibility({ booking: b, studentId: user?.uid || '', existingReviews: reviews }).eligible
  );
  const [bookingId, setBookingId] = useState(eligibleBookings[0]?.id || '');
  const [scores, setScores] = useState({
    overallRating: 5,
    roomAccuracy: 5,
    cleanliness: 5,
    facilities: 5,
    locationExperience: 5,
    communicationSupport: 5,
    valueForMoney: 5,
  });
  const [comment, setComment] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!user) {
    return (
      <SignInPromptCard
        title="Sign in to manage reviews"
        description="Submit Verified Stay reviews once your confirmed stay is marked completed."
        onSignIn={onSignIn}
        signingIn={signingIn}
      />
    );
  }

  const chosen = eligibleBookings.find((b) => b.id === bookingId) || eligibleBookings[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosen) return;
    setBusy(true);
    setMsg(null);
    try {
      await onSubmitReview({ booking: chosen, isAnonymous, comment: comment.trim(), ...scores });
      setComment('');
      setMsg('Review submitted for admin moderation. It will appear publicly only after approval.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1E293B]">My Reviews</h1>
        <p className="text-sm text-[#64748B] mt-1">Only confirmed, completed stays are eligible. One review per booking.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#1E293B]">Submit a Verified Stay Review</h2>
        {eligibleBookings.length === 0 ? (
          <p className="text-xs text-[#64748B]">
            No eligible stays yet. Reviews require a <strong>Confirmed</strong> booking that has been marked as <strong>Stay Completed</strong> and not already reviewed.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <label className="block">
              <span className="font-medium text-[#1E293B] block mb-1">Eligible booking</span>
              <select
                value={chosen?.id || ''}
                onChange={(e) => setBookingId(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white"
              >
                {eligibleBookings.map((b) => (
                  <option key={b.id} value={b.id}>{b.referenceId} — {b.propertyTitle}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {([
                ['overallRating', 'Overall'],
                ['roomAccuracy', 'Room accuracy'],
                ['cleanliness', 'Cleanliness'],
                ['facilities', 'Facilities'],
                ['locationExperience', 'Location'],
                ['communicationSupport', 'Communication'],
                ['valueForMoney', 'Value for money'],
              ] as const).map(([key, label]) => (
                <label key={key}>
                  <span className="text-[#64748B] block mb-1">{label} (1–5)</span>
                  <select
                    value={scores[key]}
                    onChange={(e) => setScores({ ...scores, [key]: Number(e.target.value) })}
                    className="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-white font-mono"
                  >
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <label className="block">
              <span className="font-medium text-[#1E293B] block mb-1">Written feedback (optional)</span>
              <textarea
                rows={3}
                maxLength={1500}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share specific, respectful details about room accuracy, cleanliness, and support."
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
              />
            </label>
            <label className="flex items-center gap-2 text-[#1E293B]">
              <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} />
              <span>Display as Anonymous Student instead of my first name</span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              {busy ? 'Submitting...' : 'Submit for Moderation'}
            </button>
            {msg && <p className="text-[#2563EB] font-medium">{msg}</p>}
          </form>
        )}
      </div>

      {reviews.length === 0 ? (
        <EmptyState title="No reviews submitted" description="Your submitted reviews and moderation status will appear here." />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <article key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#1E293B] text-sm">{r.propertyTitle}</span>
                  <ReviewStatusBadge status={r.status} />
                </div>
                <span className="font-mono text-[#64748B]">{r.bookingRef} · {r.overallRating}/5</span>
              </div>
              {r.comment && <p className="text-[#1E293B]">{r.comment}</p>}
              {r.adminFeedback && <p className="text-[#B45309] font-medium">Admin note: {r.adminFeedback}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function SupplyReviewsView({
  reviews,
  onRespond,
  onReport,
}: {
  reviews: PropertyReview[];
  onRespond: (review: PropertyReview, response: string) => Promise<void>;
  onReport: (review: PropertyReview, reason: string) => Promise<void>;
}) {
  const published = reviews.filter((r) => r.status === 'published');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Reviews &amp; Feedback</h1>
        <p className="text-sm text-[#64748B] mt-1">Read published student feedback for your properties and post one public response per review.</p>
      </div>
      {published.length === 0 ? (
        <EmptyState title="No published reviews yet" description="Published reviews for your properties will appear here once moderated by Admin." />
      ) : (
        <div className="space-y-4">
          {published.map((r) => (
            <article key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-sm text-[#1E293B]">{r.propertyTitle}</span>
                  <span className="ml-2 text-[#64748B]">{r.reviewerDisplayName} · {r.overallRating}/5</span>
                </div>
                <button
                  type="button"
                  onClick={() => void onReport(r, 'Flagged for admin policy review.')}
                  className="inline-flex items-center gap-1 text-[#64748B] hover:text-[#DC2626]"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{r.reportedByProvider ? 'Reported' : 'Report'}</span>
                </button>
              </div>
              {r.comment && <p className="text-[#1E293B] text-sm">{r.comment}</p>}
              {r.providerResponse ? (
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
                  <p className="font-semibold text-[#2563EB]">Your response</p>
                  <p className="text-[#1E293B] mt-1">{r.providerResponse}</p>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={drafts[r.id] || ''}
                    onChange={(e) => setDrafts({ ...drafts, [r.id]: e.target.value })}
                    placeholder="Write one public response (cannot alter student review)..."
                    className="flex-1 border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => drafts[r.id]?.trim() && void onRespond(r, drafts[r.id].trim())}
                    className="px-4 py-2 font-semibold bg-[#2563EB] text-white rounded-lg whitespace-nowrap"
                  >
                    Post Response
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminReviewsView({
  reviews,
  onModerate,
}: {
  reviews: PropertyReview[];
  onModerate: (review: PropertyReview, nextStatus: ReviewStatus, reason: string) => Promise<void>;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Review Moderation</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Moderate for spam, abuse, discrimination, or privacy leaks. Do not reject legitimate negative feedback.
        </p>
      </div>
      {reviews.length === 0 ? (
        <EmptyState title="No reviews awaiting moderation" description="Student reviews will appear here once submitted." />
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <article key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-[#1E293B]">{r.propertyTitle}</span>
                  <ReviewStatusBadge status={r.status} />
                  <span className="font-mono text-[#64748B]">{r.overallRating}/5</span>
                </div>
                <span className="text-[#64748B]">{r.reviewerDisplayName} · {r.bookingRef}</span>
              </div>
              {r.comment && <p className="text-sm text-[#1E293B]">{r.comment}</p>}
              {r.reportedByProvider && (
                <p className="text-[#B45309] font-medium">Flagged by provider: {r.reportReason || 'Review requested'}</p>
              )}
              <input
                type="text"
                value={notes[r.id] || ''}
                onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                placeholder="Moderation note / reason (required for changes or rejection)..."
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onModerate(r, 'published', notes[r.id]?.trim() || 'Approved for publication.')}
                  className="px-3.5 py-1.5 font-semibold bg-[#10B981] text-white rounded-lg"
                >
                  Approve &amp; Publish
                </button>
                <button
                  type="button"
                  onClick={() => notes[r.id]?.trim() && void onModerate(r, 'changes_requested', notes[r.id].trim())}
                  className="px-3.5 py-1.5 font-medium border border-amber-300 bg-amber-50 text-[#B45309] rounded-lg"
                >
                  Request Changes
                </button>
                <button
                  type="button"
                  onClick={() => notes[r.id]?.trim() && void onModerate(r, 'rejected', notes[r.id].trim())}
                  className="px-3.5 py-1.5 font-medium border border-red-200 text-[#DC2626] rounded-lg"
                >
                  Reject
                </button>
                {r.status === 'published' && (
                  <button
                    type="button"
                    onClick={() => void onModerate(r, 'hidden', notes[r.id]?.trim() || 'Hidden by admin moderation.')}
                    className="px-3.5 py-1.5 font-medium border border-slate-200 text-[#64748B] rounded-lg"
                  >
                    Hide
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
