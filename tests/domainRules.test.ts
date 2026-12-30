import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBookingDedupeKey,
  canReviewBeModerated,
  canTransitionBooking,
  canTransitionVerification,
  checkReviewEligibility,
  computeAvgResponseHours,
  computeFunnelMetrics,
  computePublishedRatingSummary,
  computeRateOrNull,
  computeVerificationRate,
  filterByDateRange,
  formatMetricRate,
  hasActiveDuplicateBooking,
  validateSupportAttachment,
} from '../src/lib/domainRules.ts';
import {
  computeCostBreakdown,
  isListingStale,
  weeklyToMonthly,
} from '../src/lib/currency.ts';
import type {
  AnalyticsEventRecord,
  BookingRequest,
  PropertyListing,
  PropertyReview,
  StudentEnquiry,
} from '../src/types/stayscope.ts';

const baseBooking: BookingRequest = {
  id: 'bk-test-1',
  referenceId: 'BK-TEST1',
  studentId: 'stu-1',
  studentName: 'Aarav',
  studentEmail: 'aarav@example.edu',
  studentPhone: '+91 9876543210',
  propertyId: 'prop-1',
  propertyOwnerId: 'own-1',
  propertyTitle: 'Aldgate House',
  propertyCity: 'London',
  propertyCountry: 'United Kingdom',
  providerName: 'Aldgate Living',
  roomLabel: 'Classic Ensuite',
  roomType: 'ensuite',
  moveInDate: '2026-09-14',
  occupants: 1,
  currency: 'GBP',
  quotedWeeklyRent: 250,
  quotedDepositLocal: 500,
  quotedBookingFeeLocal: 0,
  billsIncluded: true,
  cancellationPolicy: '14-day cooling off',
  status: 'request_submitted',
  statusHistory: [],
  submittedAt: '2026-06-01T10:00:00.000Z',
  lastUpdatedAt: '2026-06-01T10:00:00.000Z',
};

const baseReview: PropertyReview = {
  id: 'bk-test-1',
  bookingId: 'bk-test-1',
  bookingRef: 'BK-TEST1',
  propertyId: 'prop-1',
  propertyOwnerId: 'own-1',
  propertyTitle: 'Aldgate House',
  studentId: 'stu-1',
  reviewerDisplayName: 'Aarav',
  isAnonymous: false,
  verificationLabel: 'Verified Stay',
  overallRating: 4,
  roomAccuracy: 4,
  cleanliness: 5,
  facilities: 4,
  locationExperience: 5,
  communicationSupport: 4,
  valueForMoney: 3,
  comment: 'Clean and close to transit.',
  status: 'published',
  moderationHistory: [],
  submittedAt: '2026-09-30T10:00:00.000Z',
  lastUpdatedAt: '2026-09-30T10:00:00.000Z',
};

describe('V6 booking state machine & deduplication', () => {
  it('blocks student from confirming a submitted request directly', () => {
    const res = canTransitionBooking('request_submitted', 'confirmed', 'student');
    assert.equal(res.allowed, false);
  });

  it('allows provider to move request_submitted -> under_review -> offer_sent', () => {
    assert.equal(canTransitionBooking('request_submitted', 'under_review', 'provider').allowed, true);
    assert.equal(canTransitionBooking('under_review', 'offer_sent', 'provider').allowed, true);
  });

  it('requires inventoryChecked flag before confirming a booking', () => {
    assert.equal(
      canTransitionBooking('offer_sent', 'confirmed', 'provider', { inventoryChecked: false }).allowed,
      false
    );
    assert.equal(
      canTransitionBooking('offer_sent', 'confirmed', 'provider', { inventoryChecked: true }).allowed,
      true
    );
  });

  it('prevents duplicate active booking requests while allowing re-request after cancellation', () => {
    assert.equal(hasActiveDuplicateBooking([baseBooking], 'stu-1', 'prop-1', 'Classic Ensuite', '2026-09-14'), true);
    assert.equal(
      hasActiveDuplicateBooking([{ ...baseBooking, status: 'cancelled' }], 'stu-1', 'prop-1', 'Classic Ensuite', '2026-09-14'),
      false
    );
    assert.ok(buildBookingDedupeKey('stu-1', 'prop-1', 'Classic Ensuite', '2026-09-14').includes('classic ensuite'));
  });
});

describe('V4 verification transition guards', () => {
  it('prevents providers from self-verifying properties', () => {
    assert.equal(canTransitionVerification('under_review', 'verified', 'provider'), false);
    assert.equal(canTransitionVerification('under_review', 'verified', 'admin'), true);
  });
});

describe('V7 support attachment validation', () => {
  it('accepts valid PDF/image files under 5 MB', () => {
    assert.equal(validateSupportAttachment({ name: 'lease.pdf', type: 'application/pdf', size: 1024 * 500 }).valid, true);
    assert.equal(validateSupportAttachment({ name: 'room.png', type: 'image/png', size: 1024 * 1024 }).valid, true);
  });

  it('rejects unsupported MIME types and oversized files', () => {
    assert.equal(validateSupportAttachment({ name: 'bad.exe', type: 'application/x-msdownload', size: 1000 }).valid, false);
    assert.equal(validateSupportAttachment({ name: 'huge.jpg', type: 'image/jpeg', size: 6 * 1024 * 1024 }).valid, false);
  });
});

describe('V8 review eligibility & published-only aggregation', () => {
  it('rejects reviews for unconfirmed or uncompleted stays', () => {
    assert.equal(
      checkReviewEligibility({ booking: baseBooking, studentId: 'stu-1', existingReviews: [] }).eligible,
      false
    );
    assert.equal(
      checkReviewEligibility({
        booking: { ...baseBooking, status: 'confirmed', stayCompleted: false },
        studentId: 'stu-1',
        existingReviews: [],
      }).eligible,
      false
    );
  });

  it('allows one review for confirmed completed stay and blocks duplicates', () => {
    const eligibleBooking: BookingRequest = { ...baseBooking, status: 'confirmed', stayCompleted: true };
    assert.equal(
      checkReviewEligibility({ booking: eligibleBooking, studentId: 'stu-1', existingReviews: [] }).eligible,
      true
    );
    assert.equal(
      checkReviewEligibility({ booking: eligibleBooking, studentId: 'stu-1', existingReviews: [baseReview] }).eligible,
      false
    );
  });

  it('computes rating summary strictly from published reviews and returns null when empty', () => {
    const empty = computePublishedRatingSummary([
      { ...baseReview, status: 'submitted', overallRating: 5 },
      { ...baseReview, id: 'r2', bookingId: 'b2', status: 'rejected', overallRating: 1 },
    ]);
    assert.equal(empty.count, 0);
    assert.equal(empty.averageOverall, null);

    const summary = computePublishedRatingSummary([
      baseReview,
      { ...baseReview, id: 'r2', bookingId: 'b2', overallRating: 5, status: 'published' },
      { ...baseReview, id: 'r3', bookingId: 'b3', overallRating: 1, status: 'hidden' },
    ]);
    assert.equal(summary.count, 2);
    assert.equal(summary.averageOverall, 4.5);
    assert.equal(canReviewBeModerated('submitted', 'published'), true);
    assert.equal(canReviewBeModerated('published', 'draft'), false);
  });
});

describe('V10 honest analytics helpers', () => {
  it('returns null and "Insufficient data" when denominator is 0', () => {
    assert.equal(computeRateOrNull(0, 0), null);
    assert.equal(formatMetricRate(0, 0), 'Insufficient data');
    assert.equal(formatMetricRate(1, 4), '25%');
  });

  it('filters records by date window and calculates unique funnel events', () => {
    const now = new Date();
    const recentIso = now.toISOString();
    const oldIso = new Date(now.getTime() - 120 * 86400_000).toISOString();
    const events: AnalyticsEventRecord[] = [
      { id: 'e1', dedupeKey: 'k1', eventName: 'property_viewed', actorPseudoId: 'p1', userRole: 'student', sessionId: 's1', timestamp: recentIso },
      { id: 'e2', dedupeKey: 'k2', eventName: 'property_viewed', actorPseudoId: 'p1', userRole: 'student', sessionId: 's1', timestamp: recentIso },
      { id: 'e3', dedupeKey: 'k3', eventName: 'booking_request_submitted', actorPseudoId: 'p1', userRole: 'student', sessionId: 's1', timestamp: oldIso },
    ];
    const recent = filterByDateRange(events, (e) => e.timestamp, 30);
    assert.equal(recent.length, 2);
    const funnel = computeFunnelMetrics(events);
    const viewed = funnel.find((f) => f.key === 'view');
    assert.equal(viewed?.count, 1); // deduplicated by actorPseudoId
  });

  it('computes avg enquiry response time only when valid replies exist', () => {
    assert.equal(computeAvgResponseHours([]), null);
    const enq: StudentEnquiry = {
      id: 'enq-1',
      studentId: 's1',
      studentName: 'Aarav',
      studentEmail: 'a@b.edu',
      studentPhone: '123456',
      propertyId: 'p1',
      propertyOwnerId: 'o1',
      propertyTitle: 'Test',
      propertyCity: 'London',
      roomLabel: 'Ensuite',
      intakeTerm: 'Sep 2026',
      budgetWeekly: 250,
      currency: 'GBP',
      university: 'UCL',
      visaStatus: 'applied',
      message: 'Hello',
      status: 'replied',
      statusHistory: [
        { status: 'submitted', timestamp: '2026-06-01T00:00:00.000Z', actorRole: 'student' },
        { status: 'replied', timestamp: '2026-06-01T04:00:00.000Z', actorRole: 'provider' },
      ],
      submittedDate: '2026-06-01T00:00:00.000Z',
      lastUpdatedDate: '2026-06-01T04:00:00.000Z',
    };
    assert.equal(computeAvgResponseHours([enq]), 4);
  });

  it('computes verification rate safely', () => {
    assert.equal(computeVerificationRate([]), 'Insufficient data');
  });
});

describe('Currency & V2 cost clarity helpers', () => {
  it('converts weekly rent to monthly and detects stale listings', () => {
    assert.equal(weeklyToMonthly(230), Math.round((230 * 52) / 12));
    const old = new Date(Date.now() - 45 * 86400_000).toISOString();
    assert.equal(isListingStale(old, 14), true);
    assert.equal(isListingStale(new Date().toISOString(), 14), false);
  });

  it('flags missing deposit/booking fee disclosures accurately', () => {
    const prop = {
      currency: 'GBP',
      weeklyRent: 200,
      contractWeeks: 40,
      depositDisclosed: false,
      depositWeeks: 0,
      bookingFeeDisclosed: false,
      bookingFee: 0,
      billsIncluded: false,
      estimatedMonthlyUtilities: 0,
      missingCosts: [],
    } as unknown as PropertyListing;
    const cost = computeCostBreakdown(prop);
    assert.equal(cost.hasMissingCosts, true);
    assert.equal(cost.depositDisclosed, false);
    assert.equal(cost.bookingFeeDisclosed, false);
  });
});
