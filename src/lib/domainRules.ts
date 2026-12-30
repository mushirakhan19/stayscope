import type {
  AnalyticsEventRecord,
  BookingRequest,
  BookingStatus,
  PropertyListing,
  PropertyReview,
  ReviewStatus,
  SupportAttachmentMeta,
  SupportTicketStatus,
  VerificationStatus,
} from '../types/stayscope.ts';

// Pure business logic, state machines & validation rules shared across UI and unit tests.

export function generateReference(prefix: 'BK' | 'TK' | 'RV' | 'NT', seed?: number): string {
  const ts = (seed ?? Date.now()).toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 5);
  return `${prefix}-${ts}${rand}`;
}

export function createPseudoId(rawUid: string): string {
  let hash = 2166136261;
  for (let i = 0; i < rawUid.length; i += 1) {
    hash ^= rawUid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `usr_${(hash >>> 0).toString(16)}`;
}

// ---------- V6 Booking State Machine ----------
export const BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  request_submitted: ['under_review', 'more_info_required', 'offer_sent', 'rejected', 'cancelled', 'expired'],
  under_review: ['more_info_required', 'offer_sent', 'rejected', 'cancelled', 'expired'],
  more_info_required: ['under_review', 'offer_sent', 'rejected', 'cancelled', 'expired'],
  offer_sent: ['awaiting_student_decision', 'confirmed', 'rejected', 'cancelled', 'expired'],
  awaiting_student_decision: ['confirmed', 'rejected', 'cancelled', 'expired'],
  confirmed: ['cancelled'],
  rejected: [],
  cancelled: [],
  expired: [],
};

export function canTransitionBooking(
  from: BookingStatus,
  to: BookingStatus,
  actorRole: 'student' | 'provider' | 'admin',
  options?: { inventoryChecked?: boolean }
): { allowed: boolean; reason?: string } {
  if (from === to) return { allowed: false, reason: 'Booking is already in that status.' };
  const allowedTargets = BOOKING_TRANSITIONS[from] || [];
  if (!allowedTargets.includes(to)) {
    return { allowed: false, reason: `Cannot transition booking from ${from} to ${to}.` };
  }
  if (actorRole === 'student') {
    if (to === 'cancelled' && ['request_submitted', 'under_review', 'more_info_required', 'offer_sent', 'awaiting_student_decision'].includes(from)) {
      return { allowed: true };
    }
    if (to === 'rejected' && ['offer_sent', 'awaiting_student_decision'].includes(from)) {
      return { allowed: true };
    }
    if (to === 'awaiting_student_decision' && from === 'offer_sent') {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Students cannot confirm bookings or set provider statuses.' };
  }
  if (to === 'confirmed') {
    if (options && options.inventoryChecked === false) {
      return { allowed: false, reason: 'Explicit room inventory check is required before confirming.' };
    }
    if (!['offer_sent', 'awaiting_student_decision'].includes(from)) {
      return { allowed: false, reason: 'Send an offer before confirming the reservation.' };
    }
  }
  return { allowed: true };
}

export function buildBookingDedupeKey(
  studentId: string,
  propertyId: string,
  roomLabel: string,
  moveInDate: string
): string {
  return `${studentId}|${propertyId}|${roomLabel.trim().toLowerCase()}|${moveInDate}`;
}

export function hasActiveDuplicateBooking(
  existing: BookingRequest[],
  studentId: string,
  propertyId: string,
  roomLabel: string,
  moveInDate: string
): boolean {
  const key = buildBookingDedupeKey(studentId, propertyId, roomLabel, moveInDate);
  const terminal: BookingStatus[] = ['rejected', 'cancelled', 'expired'];
  return existing.some(
    (b) =>
      !terminal.includes(b.status) &&
      buildBookingDedupeKey(b.studentId, b.propertyId, b.roomLabel, b.moveInDate) === key
  );
}

// ---------- V4 Verification Transition Guard ----------
export function canTransitionVerification(
  from: VerificationStatus,
  to: VerificationStatus,
  actorRole: 'provider' | 'admin'
): boolean {
  if (actorRole === 'provider') {
    return to === 'under_review' && from !== 'verified';
  }
  return ['verified', 'changes_required', 'rejected'].includes(to);
}

// ---------- V7 Support Ticket Rules ----------
export const ALLOWED_SUPPORT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_SUPPORT_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateSupportAttachment(file: {
  name: string;
  size: number;
  type: string;
}): { valid: boolean; error?: string; meta?: SupportAttachmentMeta } {
  if (!ALLOWED_SUPPORT_MIME_TYPES.includes(file.type as (typeof ALLOWED_SUPPORT_MIME_TYPES)[number])) {
    return { valid: false, error: 'Only JPG, PNG, WebP, or PDF attachments are permitted.' };
  }
  if (file.size <= 0 || file.size > MAX_SUPPORT_ATTACHMENT_BYTES) {
    return { valid: false, error: 'Attachment must be smaller than 5 MB.' };
  }
  return {
    valid: true,
    meta: {
      fileName: file.name.slice(0, 120),
      fileSizeBytes: file.size,
      mimeType: file.type,
      isLocalMetadataOnly: true,
    },
  };
}

export const SUPPORT_TRANSITIONS: Record<SupportTicketStatus, SupportTicketStatus[]> = {
  open: ['assigned', 'in_progress', 'waiting_for_student', 'waiting_for_provider', 'resolved', 'closed'],
  assigned: ['in_progress', 'waiting_for_student', 'waiting_for_provider', 'resolved', 'closed'],
  in_progress: ['waiting_for_student', 'waiting_for_provider', 'resolved', 'closed'],
  waiting_for_student: ['in_progress', 'waiting_for_provider', 'resolved', 'closed'],
  waiting_for_provider: ['in_progress', 'waiting_for_student', 'resolved', 'closed'],
  resolved: ['closed', 'in_progress'],
  closed: ['open'],
};

// ---------- V8 Reviews & Rating Integrity ----------
export function checkReviewEligibility(params: {
  booking: BookingRequest;
  studentId: string;
  existingReviews: PropertyReview[];
}): { eligible: boolean; label?: 'Verified Stay' | 'Verified Booking'; reason?: string } {
  const { booking, studentId, existingReviews } = params;
  if (booking.studentId !== studentId) {
    return { eligible: false, reason: 'Only the student linked to this booking can submit a review.' };
  }
  if (booking.status !== 'confirmed') {
    return { eligible: false, reason: 'Only confirmed bookings are eligible for review.' };
  }
  if (existingReviews.some((r) => r.bookingId === booking.id)) {
    return { eligible: false, reason: 'A review has already been submitted for this booking.' };
  }
  if (!booking.stayCompleted) {
    return {
      eligible: false,
      reason: 'Stay must be marked as completed before submitting a Verified Stay review.',
    };
  }
  return { eligible: true, label: 'Verified Stay' };
}

export function computePublishedRatingSummary(reviews: PropertyReview[]): {
  count: number;
  averageOverall: number | null;
  breakdown: {
    roomAccuracy: number | null;
    cleanliness: number | null;
    facilities: number | null;
    locationExperience: number | null;
    communicationSupport: number | null;
    valueForMoney: number | null;
  };
} {
  const published = reviews.filter((r) => r.status === 'published');
  if (published.length === 0) {
    return {
      count: 0,
      averageOverall: null,
      breakdown: {
        roomAccuracy: null,
        cleanliness: null,
        facilities: null,
        locationExperience: null,
        communicationSupport: null,
        valueForMoney: null,
      },
    };
  }
  const avg = (getter: (r: PropertyReview) => number) =>
    Number((published.reduce((sum, r) => sum + getter(r), 0) / published.length).toFixed(1));

  return {
    count: published.length,
    averageOverall: avg((r) => r.overallRating),
    breakdown: {
      roomAccuracy: avg((r) => r.roomAccuracy),
      cleanliness: avg((r) => r.cleanliness),
      facilities: avg((r) => r.facilities),
      locationExperience: avg((r) => r.locationExperience),
      communicationSupport: avg((r) => r.communicationSupport),
      valueForMoney: avg((r) => r.valueForMoney),
    },
  };
}

export function canReviewBeModerated(from: ReviewStatus, to: ReviewStatus): boolean {
  if (from === to) return false;
  return ['under_review', 'published', 'changes_requested', 'rejected', 'hidden'].includes(to);
}

// ---------- V10 Analytics Calculations ----------
export function computeRateOrNull(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return Number(((numerator / denominator) * 100).toFixed(1));
}

export function formatMetricRate(numerator: number, denominator: number): string {
  const rate = computeRateOrNull(numerator, denominator);
  if (rate === null) return 'Insufficient data';
  return `${rate}%`;
}

export function filterByDateRange<T>(
  items: T[],
  getDate: (item: T) => string | undefined,
  rangeDays: number | 'all',
  nowMs: number = Date.now()
): T[] {
  if (rangeDays === 'all') return items;
  const cutoff = nowMs - rangeDays * 24 * 60 * 60 * 1000;
  return items.filter((item) => {
    const raw = getDate(item);
    if (!raw) return false;
    const ms = Date.parse(raw);
    return !Number.isNaN(ms) && ms >= cutoff;
  });
}

export function computeAvgResponseHours(
  enquiries: { submittedDate: string; statusHistory: { status: string; actorRole: string; timestamp: string }[] }[]
): number | null {
  const diffs: number[] = [];
  for (const enq of enquiries) {
    const startMs = Date.parse(enq.submittedDate);
    if (Number.isNaN(startMs)) continue;
    const firstReply = enq.statusHistory.find(
      (h) => h.actorRole === 'provider' && (h.status === 'replied' || h.status === 'follow_up_needed')
    );
    if (!firstReply) continue;
    const replyMs = Date.parse(firstReply.timestamp);
    if (Number.isNaN(replyMs) || replyMs < startMs) continue;
    diffs.push((replyMs - startMs) / (1000 * 60 * 60));
  }
  if (diffs.length === 0) return null;
  return Number((diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(1));
}

export function computeFunnelMetrics(events: AnalyticsEventRecord[]) {
  const countUniqueActors = (names: AnalyticsEventRecord['eventName'][]) => {
    const set = new Set<string>();
    for (const e of events) {
      if (names.includes(e.eventName)) {
        set.add(`${e.eventName}|${e.actorPseudoId}|${e.propertyId || ''}`);
      }
    }
    return set.size;
  };
  const stages = [
    { key: 'search', label: 'Search Performed', count: countUniqueActors(['search_performed']) },
    { key: 'view', label: 'Property Viewed', count: countUniqueActors(['property_viewed']) },
    { key: 'save_compare', label: 'Saved or Compared', count: countUniqueActors(['property_saved', 'property_compared']) },
    { key: 'enquiry', label: 'Enquiry Submitted', count: countUniqueActors(['enquiry_submitted']) },
    { key: 'booking_req', label: 'Booking Request Submitted', count: countUniqueActors(['booking_request_submitted']) },
    { key: 'booking_conf', label: 'Booking Confirmed', count: countUniqueActors(['booking_confirmed']) },
  ];
  return stages.map((stage, i) => ({
    ...stage,
    stepConversionPct: i === 0 ? null : computeRateOrNull(stage.count, stages[i - 1].count),
  }));
}

export function computeVerificationRate(properties: PropertyListing[]): string {
  const eligible = properties.filter((p) => p.status !== 'archived' && p.status !== 'rejected');
  const verified = eligible.filter((p) => p.verificationStatus === 'verified');
  return formatMetricRate(verified.length, eligible.length);
}
