import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  X,
} from 'lucide-react';
import { computeCostBreakdown, formatDateShort, formatLocal, weeklyToMonthly } from '../lib/currency';
import { canTransitionBooking } from '../lib/domainRules';
import { EmptyState, KpiBlock, SignInPromptCard } from './PortalLayout';
import { formatDateTime } from './EnquiryTimeline';
import {
  BOOKING_STATUS_LABELS,
  ROOM_TYPE_LABELS,
  type BookingOffer,
  type BookingRequest,
  type BookingStatus,
  type PropertyListing,
  type RoomInventory,
} from '../types/stayscope';

const STATUS_STYLE: Record<BookingStatus, string> = {
  request_submitted: 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/25',
  under_review: 'bg-amber-50 text-[#B45309] border-amber-200',
  more_info_required: 'bg-amber-50 text-[#B45309] border-amber-200',
  offer_sent: 'bg-[#10B981]/12 text-[#047857] border-[#10B981]/30',
  awaiting_student_decision: 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/20',
  confirmed: 'bg-emerald-50 text-[#10B981] border-emerald-200',
  rejected: 'bg-red-50 text-[#DC2626] border-red-200',
  cancelled: 'bg-slate-100 text-[#64748B] border-slate-200',
  expired: 'bg-slate-100 text-[#64748B] border-slate-200',
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${STATUS_STYLE[status]}`}
    >
      {BOOKING_STATUS_LABELS[status]}
    </span>
  );
}

export function PaymentBoundaryNotice() {
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
      <Info className="w-4 h-4 text-[#B45309] mt-0.5 shrink-0" />
      <span>
        <strong>No online payment gateway configured:</strong> StayScope records booking requests, offers, and manual confirmation references only. No money is charged or received inside this app, and submitting a request never automatically confirms a reservation.
      </span>
    </div>
  );
}

// ============================================================
// Student Request Booking Modal / Sheet
// ============================================================
interface RequestBookingModalProps {
  property: PropertyListing;
  room: RoomInventory;
  user: { uid: string; displayName: string | null; email: string | null } | null;
  signingIn: boolean;
  onSignIn: () => void;
  onClose: () => void;
  onSubmit: (payload: {
    property: PropertyListing;
    room: RoomInventory;
    moveInDate: string;
    moveOutDate: string;
    occupants: number;
    studentName: string;
    studentEmail: string;
    studentPhone: string;
    requirements: string;
  }) => Promise<BookingRequest>;
  onOpenBooking: (b: BookingRequest) => void;
}

export function RequestBookingModal({
  property,
  room,
  user,
  signingIn,
  onSignIn,
  onClose,
  onSubmit,
  onOpenBooking,
}: RequestBookingModalProps) {
  const cost = computeCostBreakdown(property, room.weeklyRent, room.contractWeeks);
  const [step, setStep] = useState<'form' | 'review' | 'done'>('form');
  const [created, setCreated] = useState<BookingRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    moveInDate: '2026-09-14',
    moveOutDate: '',
    occupants: 1,
    studentName: user?.displayName || '',
    studentEmail: user?.email || '',
    studentPhone: '+91 ',
    requirements: '',
  });

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.moveInDate) return setError('Select an intended move-in date.');
    if (form.moveOutDate && form.moveOutDate <= form.moveInDate) {
      return setError('Move-out date must be after move-in date.');
    }
    if (form.studentName.trim().length < 2) return setError('Enter your full name.');
    if (!form.studentEmail.includes('@')) return setError('Enter a valid email address.');
    if (form.studentPhone.trim().length < 6) return setError('Enter a reachable phone number.');
    setStep('review');
  };

  const handleConfirmSubmit = async () => {
    if (!user) return;
    setSubmitting(true);
    setError(null);
    try {
      const booking = await onSubmit({
        property,
        room,
        ...form,
      });
      setCreated(booking);
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit booking request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Request accommodation booking"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1E293B]">
              {step === 'done' ? 'Booking Request Submitted' : 'Request Accommodation Booking'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {property.title} · {room.label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking request dialog"
            className="p-1.5 text-[#64748B] hover:text-[#1E293B] rounded-lg hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {!user ? (
            <SignInPromptCard
              title="Sign in to request accommodation"
              description="Sign in with Google so your booking request is linked to your account and trackable under My Bookings."
              onSignIn={onSignIn}
              signingIn={signingIn}
            />
          ) : step === 'done' && created ? (
            <div className="space-y-4">
              <div className="bg-[#2563EB]/6 border border-[#2563EB]/25 rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-2 text-[#2563EB]">
                  <CheckCircle2 className="w-5 h-5 text-[#2563EB]" />
                  <h3 className="font-display text-base font-semibold">Request submitted — not yet confirmed</h3>
                </div>
                <p className="text-xs text-[#1E293B] leading-relaxed">
                  Reference ID:{' '}
                  <span className="font-mono font-bold text-[#2563EB]">{created.referenceId}</span>
                </p>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Your booking request has been recorded with status <strong>Request Submitted</strong>. The provider must check room inventory and send an explicit offer/confirmation before your reservation is confirmed.
                </p>
                {created.isPreviewOnly && (
                  <p className="text-[11px] text-[#B45309] font-medium">
                    Preview mode: starter catalog listing request is stored in this browser.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-[#64748B] hover:text-[#1E293B]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenBooking(created);
                    onClose();
                  }}
                  className="px-5 py-2.5 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8]"
                >
                  View Booking Request
                </button>
              </div>
            </div>
          ) : step === 'review' ? (
            <div className="space-y-4">
              <PaymentBoundaryNotice />

              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                <p className="font-semibold text-[#1E293B]">Review booking details</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div><span className="text-[#64748B]">Property:</span> <span className="font-medium text-[#1E293B]">{property.title}</span></div>
                  <div><span className="text-[#64748B]">Room:</span> <span className="font-medium text-[#1E293B]">{room.label}</span></div>
                  <div><span className="text-[#64748B]">Move-in:</span> <span className="font-mono font-medium text-[#1E293B]">{form.moveInDate}</span></div>
                  <div><span className="text-[#64748B]">Move-out:</span> <span className="font-mono font-medium text-[#1E293B]">{form.moveOutDate || 'Not specified'}</span></div>
                  <div><span className="text-[#64748B]">Occupants:</span> <span className="font-medium text-[#1E293B]">{form.occupants}</span></div>
                  <div><span className="text-[#64748B]">Contact:</span> <span className="font-medium text-[#1E293B]">{form.studentEmail}</span></div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                <p className="font-semibold text-[#1E293B]">Available cost &amp; policy disclosures</p>
                <div className="flex justify-between gap-3">
                  <span className="text-[#64748B]">Base rent</span>
                  <span className="font-mono text-[#1E293B]">
                    {room.weeklyRent > 0
                      ? `${formatLocal(room.weeklyRent, property.currency)}/wk (${formatLocal(cost.monthlyBase, property.currency)}/mo)`
                      : 'Not provided'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#64748B]">Deposit</span>
                  <span className={cost.depositDisclosed ? 'font-mono text-[#1E293B]' : 'text-[#B45309] font-medium'}>
                    {cost.depositDisclosed
                      ? cost.depositLocal === 0
                        ? 'Zero deposit'
                        : `${formatLocal(cost.depositLocal, property.currency)} (${property.depositWeeks} wks)`
                      : 'Not provided'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#64748B]">Additional / booking fee</span>
                  <span className={cost.bookingFeeDisclosed ? 'font-mono text-[#1E293B]' : 'text-[#B45309] font-medium'}>
                    {cost.bookingFeeDisclosed
                      ? cost.bookingFeeLocal === 0
                        ? 'None disclosed'
                        : formatLocal(cost.bookingFeeLocal, property.currency)
                      : 'Not provided'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#64748B]">Bills</span>
                  <span className="text-[#1E293B]">{property.billsIncluded ? 'Included' : 'Excluded'}</span>
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[#64748B] block mb-0.5">Cancellation &amp; refund policy</span>
                  <span className="text-[#1E293B] leading-relaxed">{property.cancellationPolicy || 'Not provided'}</span>
                </div>
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 text-xs text-[#DC2626] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setStep('form')}
                  className="px-4 py-2 text-xs font-medium text-[#64748B] hover:text-[#1E293B]"
                >
                  Back &amp; edit
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmSubmit}
                  className="px-5 py-2.5 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {submitting ? 'Submitting request...' : 'Submit Booking Request'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleReview} className="space-y-4">
              <PaymentBoundaryNotice />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">Move-in date *</label>
                  <input
                    required
                    type="date"
                    value={form.moveInDate}
                    onChange={(e) => setForm({ ...form, moveInDate: e.target.value })}
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">Move-out date (optional)</label>
                  <input
                    type="date"
                    value={form.moveOutDate}
                    onChange={(e) => setForm({ ...form, moveOutDate: e.target.value })}
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">Occupants</label>
                  <select
                    value={form.occupants}
                    onChange={(e) => setForm({ ...form, occupants: Number(e.target.value) })}
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value={1}>1 occupant</option>
                    <option value={2}>2 occupants</option>
                    <option value={3}>3 occupants</option>
                    <option value={4}>4 occupants</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">Full name *</label>
                  <input
                    required
                    type="text"
                    value={form.studentName}
                    onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">Email *</label>
                  <input
                    required
                    type="email"
                    value={form.studentEmail}
                    onChange={(e) => setForm({ ...form, studentEmail: e.target.value })}
                    className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Phone / WhatsApp *</label>
                <input
                  required
                  type="tel"
                  value={form.studentPhone}
                  onChange={(e) => setForm({ ...form, studentPhone: e.target.value })}
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Additional requirements (optional)</label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={form.requirements}
                  onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                  placeholder="Floor preference, accessibility needs, arrival time, or questions about undisclosed costs."
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {error && (
                <p className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-lg px-3.5 py-2">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-[#64748B]">
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8]"
                >
                  Review Details &amp; Costs
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Shared Booking Detail View (Role-scoped actions)
// ============================================================
interface BookingDetailViewProps {
  booking: BookingRequest;
  role: 'student' | 'provider' | 'admin';
  property?: PropertyListing;
  onBack: () => void;
  onTransition: (params: {
    booking: BookingRequest;
    nextStatus: BookingStatus;
    reason: string;
    offer?: BookingOffer;
    confirmationReference?: string;
    inventoryChecked?: boolean;
    stayCompleted?: boolean;
  }) => Promise<void>;
  onOpenSupport?: (booking: BookingRequest) => void;
  onOpenReview?: (booking: BookingRequest) => void;
}

export function BookingDetailView({
  booking,
  role,
  property,
  onBack,
  onTransition,
  onOpenSupport,
  onOpenReview,
}: BookingDetailViewProps) {
  const [reason, setReason] = useState('');
  const [confRef, setConfRef] = useState(booking.confirmationReference || '');
  const [inventoryChecked, setInventoryChecked] = useState(Boolean(booking.inventoryCheckedAt));
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [offerDraft, setOfferDraft] = useState({
    weeklyRent: booking.offer?.weeklyRent || booking.quotedWeeklyRent || 250,
    depositAmount: booking.offer?.depositAmount ?? booking.quotedDepositLocal ?? 0,
    additionalFeesAmount: booking.offer?.additionalFeesAmount ?? booking.quotedBookingFeeLocal ?? 0,
    billsIncluded: booking.offer?.billsIncluded ?? booking.billsIncluded,
    termsSummary: booking.offer?.termsSummary || '',
    validUntil: booking.offer?.validUntil || '2026-09-01',
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const runAction = async (
    nextStatus: BookingStatus,
    extra?: {
      reason?: string;
      offer?: BookingOffer;
      confirmationReference?: string;
      inventoryChecked?: boolean;
      stayCompleted?: boolean;
    }
  ) => {
    setErr(null);
    const check = canTransitionBooking(booking.status, nextStatus, role, {
      inventoryChecked: extra?.inventoryChecked ?? inventoryChecked,
    });
    if (!check.allowed) {
      setErr(check.reason || 'Transition not permitted.');
      return;
    }
    setBusy(true);
    try {
      await onTransition({
        booking,
        nextStatus,
        reason: extra?.reason ?? reason.trim(),
        ...extra,
      });
      setReason('');
      setShowOfferForm(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to update booking.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#1E293B]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Bookings</span>
        </button>
        <div className="flex items-center gap-2">
          <BookingStatusBadge status={booking.status} />
          {booking.isPreviewOnly && (
            <span className="text-[11px] font-medium text-[#B45309] bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
              Preview only
            </span>
          )}
        </div>
      </div>

      <PaymentBoundaryNotice />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-[#64748B]">{booking.referenceId}</p>
                <h2 className="font-display text-2xl font-bold text-[#1E293B] mt-0.5">
                  {booking.propertyTitle}
                </h2>
                <p className="text-sm text-[#64748B]">
                  {booking.propertyCity}, {booking.propertyCountry} · {booking.roomLabel} ({ROOM_TYPE_LABELS[booking.roomType]})
                </p>
              </div>
              {booking.confirmationReference && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2 text-right">
                  <p className="text-[11px] text-[#10B981] font-medium">Confirmation Ref</p>
                  <p className="font-mono text-sm font-bold text-[#10B981]">{booking.confirmationReference}</p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
              <div>
                <p className="text-[#64748B]">Move-in date</p>
                <p className="font-mono font-semibold text-[#1E293B] mt-0.5">{booking.moveInDate}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Move-out date</p>
                <p className="font-mono font-semibold text-[#1E293B] mt-0.5">{booking.moveOutDate || 'Not provided'}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Occupants</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">{booking.occupants}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Submitted</p>
                <p className="font-mono text-[#1E293B] mt-0.5">{formatDateShort(booking.submittedAt)}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-xs">
              <div className="bg-[#F8FAFC] rounded-lg p-3.5">
                <p className="font-semibold text-[#1E293B] mb-1">Student Requirements</p>
                <p className="text-[#1E293B]">{booking.studentName}</p>
                <p className="text-[#64748B]">{booking.studentEmail} · {booking.studentPhone}</p>
                <p className="text-[#1E293B] mt-2 leading-relaxed">
                  {booking.requirements || 'No additional requirements noted.'}
                </p>
              </div>
              <div className="bg-[#F8FAFC] rounded-lg p-3.5 space-y-1">
                <p className="font-semibold text-[#1E293B] mb-1">Disclosed Listing Costs</p>
                <p>Weekly rent: <span className="font-mono">{booking.quotedWeeklyRent ? formatLocal(booking.quotedWeeklyRent, booking.currency) : 'Not provided'}</span></p>
                <p>Deposit: <span className="font-mono">{booking.quotedDepositLocal !== null ? formatLocal(booking.quotedDepositLocal, booking.currency) : 'Not provided'}</span></p>
                <p>Booking fee: <span className="font-mono">{booking.quotedBookingFeeLocal !== null ? formatLocal(booking.quotedBookingFeeLocal, booking.currency) : 'Not provided'}</span></p>
                <p>Bills: {booking.billsIncluded ? 'Included' : 'Excluded'}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 text-xs">
              <p className="font-semibold text-[#1E293B]">Cancellation &amp; Refund Terms</p>
              <p className="text-[#64748B] mt-1 leading-relaxed">{booking.cancellationPolicy || 'Not provided'}</p>
            </div>
          </div>

          {booking.offer && (
            <div className="bg-[#10B981]/8 border border-[#10B981]/35 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#2563EB]">Provider Booking Offer</h3>
                <span className="text-xs font-mono text-[#047857]">Valid until {booking.offer.validUntil}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[#64748B] block">Weekly Rent</span>
                  <span className="font-mono font-semibold text-[#1E293B]">{formatLocal(booking.offer.weeklyRent, booking.offer.currency)}</span>
                </div>
                <div>
                  <span className="text-[#64748B] block">Monthly Rent</span>
                  <span className="font-mono font-semibold text-[#1E293B]">{formatLocal(booking.offer.monthlyRent, booking.offer.currency)}</span>
                </div>
                <div>
                  <span className="text-[#64748B] block">Deposit</span>
                  <span className="font-mono font-semibold text-[#1E293B]">
                    {booking.offer.depositAmount !== null ? formatLocal(booking.offer.depositAmount, booking.offer.currency) : 'Not provided'}
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block">Additional Fees</span>
                  <span className="font-mono font-semibold text-[#1E293B]">
                    {booking.offer.additionalFeesAmount !== null ? formatLocal(booking.offer.additionalFeesAmount, booking.offer.currency) : 'Not provided'}
                  </span>
                </div>
              </div>
              <p className="text-xs text-[#1E293B] leading-relaxed">{booking.offer.termsSummary}</p>
            </div>
          )}

          {/* Status History Timeline */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#1E293B]">Booking Status History</h3>
            <ol className="space-y-3">
              {[...booking.statusHistory].reverse().map((entry, idx) => (
                <li key={`${entry.timestamp}-${idx}`} className="flex items-start gap-3 text-xs border-l-2 border-slate-200 pl-3.5 py-0.5">
                  <Clock className="w-3.5 h-3.5 text-[#64748B] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <BookingStatusBadge status={entry.status} />
                      <span className="text-[#64748B] capitalize">{entry.actorRole}</span>
                      <span className="font-mono text-[#64748B]">{formatDateTime(entry.timestamp)}</span>
                    </div>
                    {entry.reason && <p className="text-[#1E293B] mt-1 leading-relaxed">{entry.reason}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Role-scoped Actions Panel */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 lg:sticky lg:top-20">
          <h3 className="font-display text-sm font-semibold text-[#1E293B]">Available Actions</h3>

          {err && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-[#DC2626]">{err}</div>
          )}

          {role === 'student' && (
            <div className="space-y-3">
              {booking.status === 'offer_sent' && (
                <>
                  <p className="text-xs text-[#64748B]">
                    Review the provider offer carefully. Accepting signals your intent so the provider can explicitly confirm the reservation.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction('awaiting_student_decision', { reason: 'Student accepted offer terms and requested confirmation.' })}
                    className="w-full px-4 py-2.5 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8]"
                  >
                    Accept Offer (Request Confirmation)
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction('rejected', { reason: reason.trim() || 'Student declined the offer.' })}
                    className="w-full px-4 py-2 text-xs font-medium border border-red-200 text-[#DC2626] rounded-lg hover:bg-red-50"
                  >
                    Decline Offer
                  </button>
                </>
              )}
              {['request_submitted', 'under_review', 'more_info_required', 'offer_sent', 'awaiting_student_decision'].includes(booking.status) && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Optional note or cancellation reason..."
                    className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction('cancelled', { reason: reason.trim() || 'Cancelled by student.' })}
                    className="w-full px-4 py-2 text-xs font-medium border border-slate-200 text-[#64748B] hover:text-[#DC2626] rounded-lg"
                  >
                    Cancel Request
                  </button>
                </div>
              )}
              {booking.status === 'confirmed' && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={() => onOpenSupport(booking)}
                      className="w-full px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8]"
                    >
                      Raise Support Ticket
                    </button>
                  )}
                  {onOpenReview && booking.stayCompleted && (
                    <button
                      type="button"
                      onClick={() => onOpenReview(booking)}
                      className="w-full px-4 py-2 text-xs font-semibold border border-[#2563EB] text-[#2563EB] rounded-lg hover:bg-[#F8FAFC]"
                    >
                      Write Verified Stay Review
                    </button>
                  )}
                  {!booking.stayCompleted && (
                    <p className="text-[11px] text-[#64748B]">
                      Reviews unlock once the provider or admin marks this stay as completed.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {(role === 'provider' || role === 'admin') && (
            <div className="space-y-3">
              {property && (
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3 text-xs">
                  <p className="font-semibold text-[#1E293B]">Current Room Inventory Check</p>
                  <p className="text-[#64748B] mt-0.5">
                    {property.availableUnits} / {property.totalUnits} units listed open
                  </p>
                  <label className="mt-2 flex items-center gap-2 cursor-pointer text-[#1E293B]">
                    <input
                      type="checkbox"
                      checked={inventoryChecked}
                      onChange={(e) => setInventoryChecked(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    <span>I verified live availability for these dates</span>
                  </label>
                </div>
              )}

              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason / note recorded in status history..."
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
              />

              {booking.status === 'request_submitted' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction('under_review', { reason: reason.trim() || 'Provider started reviewing request.' })}
                  className="w-full px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8]"
                >
                  Mark Under Review
                </button>
              )}

              {['request_submitted', 'under_review', 'more_info_required'].includes(booking.status) && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction('more_info_required', { reason: reason.trim() || 'Additional student information requested.' })}
                    className="w-full px-4 py-2 text-xs font-medium border border-amber-300 bg-amber-50 text-[#B45309] rounded-lg"
                  >
                    Request More Info
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOfferForm((v) => !v)}
                    className="w-full px-4 py-2.5 text-xs font-semibold bg-[#10B981] text-white rounded-lg hover:bg-[#0D9488]"
                  >
                    {showOfferForm ? 'Hide Offer Form' : 'Send Booking Offer'}
                  </button>
                </>
              )}

              {showOfferForm && (
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3 space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <label>
                      <span className="text-[#64748B] block mb-0.5">Weekly ({booking.currency})</span>
                      <input
                        type="number"
                        min={50}
                        value={offerDraft.weeklyRent}
                        onChange={(e) => setOfferDraft({ ...offerDraft, weeklyRent: Number(e.target.value) })}
                        className="w-full border border-slate-200 rounded px-2 py-1.5 bg-white font-mono"
                      />
                    </label>
                    <label>
                      <span className="text-[#64748B] block mb-0.5">Deposit ({booking.currency})</span>
                      <input
                        type="number"
                        min={0}
                        value={offerDraft.depositAmount}
                        onChange={(e) => setOfferDraft({ ...offerDraft, depositAmount: Number(e.target.value) })}
                        className="w-full border border-slate-200 rounded px-2 py-1.5 bg-white font-mono"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label>
                      <span className="text-[#64748B] block mb-0.5">Fees ({booking.currency})</span>
                      <input
                        type="number"
                        min={0}
                        value={offerDraft.additionalFeesAmount}
                        onChange={(e) => setOfferDraft({ ...offerDraft, additionalFeesAmount: Number(e.target.value) })}
                        className="w-full border border-slate-200 rounded px-2 py-1.5 bg-white font-mono"
                      />
                    </label>
                    <label>
                      <span className="text-[#64748B] block mb-0.5">Valid until</span>
                      <input
                        type="date"
                        value={offerDraft.validUntil}
                        onChange={(e) => setOfferDraft({ ...offerDraft, validUntil: e.target.value })}
                        className="w-full border border-slate-200 rounded px-2 py-1.5 bg-white"
                      />
                    </label>
                  </div>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={offerDraft.billsIncluded}
                      onChange={(e) => setOfferDraft({ ...offerDraft, billsIncluded: e.target.checked })}
                    />
                    <span>Bills included</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Confirmed pricing terms & conditions..."
                    value={offerDraft.termsSummary}
                    onChange={(e) => setOfferDraft({ ...offerDraft, termsSummary: e.target.value })}
                    className="w-full border border-slate-200 rounded px-2 py-1.5 bg-white"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction('offer_sent', {
                        reason: reason.trim() || 'Booking offer sent with confirmed pricing terms.',
                        inventoryChecked,
                        offer: {
                          weeklyRent: offerDraft.weeklyRent,
                          monthlyRent: weeklyToMonthly(offerDraft.weeklyRent),
                          currency: booking.currency,
                          depositAmount: offerDraft.depositAmount,
                          additionalFeesAmount: offerDraft.additionalFeesAmount,
                          billsIncluded: offerDraft.billsIncluded,
                          termsSummary: offerDraft.termsSummary.trim() || 'Standard tenancy terms apply.',
                          validUntil: offerDraft.validUntil,
                          sentAt: new Date().toISOString(),
                        },
                      })
                    }
                    className="w-full px-3 py-2 font-semibold bg-[#2563EB] text-white rounded-lg"
                  >
                    Record &amp; Send Offer
                  </button>
                </div>
              )}

              {['offer_sent', 'awaiting_student_decision'].includes(booking.status) && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <input
                    type="text"
                    value={confRef}
                    onChange={(e) => setConfRef(e.target.value)}
                    placeholder="Confirmation reference (e.g. PROV-9021)"
                    className="w-full text-xs font-mono border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (property && property.availableUnits <= 0) {
                        setErr('Cannot confirm: listed room inventory shows 0 available units.');
                        return;
                      }
                      if (!inventoryChecked) {
                        setErr('Tick the room inventory availability verification checkbox before confirming.');
                        return;
                      }
                      void runAction('confirmed', {
                        reason: reason.trim() || 'Reservation explicitly confirmed after inventory check.',
                        confirmationReference: confRef.trim() || `CONF-${booking.referenceId.slice(-5)}`,
                        inventoryChecked: true,
                      });
                    }}
                    className="w-full px-4 py-2.5 text-xs font-semibold bg-[#10B981] text-white rounded-lg hover:bg-emerald-700"
                  >
                    Confirm Reservation
                  </button>
                </div>
              )}

              {booking.status === 'confirmed' && !booking.stayCompleted && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onTransition({
                        booking,
                        nextStatus: 'confirmed',
                        reason: 'Stay marked completed — student is now eligible to submit a Verified Stay review.',
                        stayCompleted: true,
                      });
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="w-full px-4 py-2 text-xs font-semibold border border-[#2563EB] text-[#2563EB] rounded-lg hover:bg-[#F8FAFC]"
                >
                  Mark Stay Completed (Unlock Review)
                </button>
              )}

              {!['confirmed', 'rejected', 'cancelled', 'expired'].includes(booking.status) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (reason.trim().length < 5) {
                      setErr('Enter a brief reason (at least 5 characters) before rejecting.');
                      return;
                    }
                    void runAction('rejected', { reason: reason.trim() });
                  }}
                  className="w-full px-4 py-2 text-xs font-medium border border-red-200 text-[#DC2626] rounded-lg hover:bg-red-50"
                >
                  Reject Request
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

// ============================================================
// Student, Supply & Admin Bookings List Views
// ============================================================
export function StudentBookingsView({
  bookings,
  user,
  signingIn,
  onSignIn,
  onOpenBooking,
  onBrowse,
}: {
  bookings: BookingRequest[];
  user: { uid: string } | null;
  signingIn: boolean;
  onSignIn: () => void;
  onOpenBooking: (b: BookingRequest) => void;
  onBrowse: () => void;
}) {
  if (!user) {
    return (
      <SignInPromptCard
        title="Sign in to view My Bookings"
        description="Track booking requests, offers, status timelines, and confirmation references linked to your account."
        onSignIn={onSignIn}
        signingIn={signingIn}
      />
    );
  }
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1E293B]">My Bookings</h1>
        <p className="text-sm text-[#64748B] mt-1">Track submitted requests, review offers, and monitor confirmation progress.</p>
      </div>
      <PaymentBoundaryNotice />
      {bookings.length === 0 ? (
        <EmptyState
          title="No booking requests yet"
          description="Open any property details page and select Request Booking to begin a structured booking request."
          actionLabel="Browse properties"
          onAction={onBrowse}
        />
      ) : (
        <div className="space-y-3">
          {[...bookings]
            .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt))
            .map((b) => (
              <article key={b.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-[#64748B]">{b.referenceId}</span>
                    <BookingStatusBadge status={b.status} />
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#1E293B] mt-1">{b.propertyTitle}</h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {b.propertyCity} · {b.roomLabel} · <Calendar className="w-3 h-3 inline mr-0.5" />
                    {b.moveInDate}{b.moveOutDate ? ` → ${b.moveOutDate}` : ''}
                  </p>
                  <p className="text-[11px] font-mono text-[#64748B] mt-1.5">
                    Submitted {formatDateShort(b.submittedAt)} · Updated {formatDateTime(b.lastUpdatedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenBooking(b)}
                  className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
                >
                  View Details
                </button>
              </article>
            ))}
        </div>
      )}
    </div>
  );
}

const SUPPLY_TABS = [
  { id: 'all', label: 'All Requests' },
  { id: 'request_submitted', label: 'New Requests' },
  { id: 'under_review', label: 'Under Review' },
  { id: 'offer_sent', label: 'Offers Sent' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;

export function SupplyBookingsView({
  bookings,
  onOpenBooking,
}: {
  bookings: BookingRequest[];
  onOpenBooking: (b: BookingRequest) => void;
}) {
  const [tab, setTab] = useState<(typeof SUPPLY_TABS)[number]['id']>('all');
  const filtered = useMemo(
    () =>
      bookings
        .filter((b) => {
          if (tab === 'all') return true;
          if (tab === 'offer_sent') return b.status === 'offer_sent' || b.status === 'awaiting_student_decision';
          if (tab === 'under_review') return b.status === 'under_review' || b.status === 'more_info_required';
          return b.status === tab;
        })
        .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt)),
    [bookings, tab]
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Booking Requests</h1>
        <p className="text-sm text-[#64748B] mt-1">Manage booking requests strictly for properties owned by your organisation.</p>
      </div>
      <div className="flex gap-1 overflow-x-auto bg-slate-100 p-1 rounded-lg">
        {SUPPLY_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              tab === t.id ? 'bg-white text-[#1E293B] shadow-xs' : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          title="No booking requests in this tab"
          description="Requests submitted for your organisation's properties will appear here."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-[#64748B] bg-[#F8FAFC]">
                <th className="text-left font-medium px-4 py-3">Ref</th>
                <th className="text-left font-medium px-4 py-3">Student</th>
                <th className="text-left font-medium px-4 py-3">Property / Room</th>
                <th className="text-left font-medium px-4 py-3">Move-in</th>
                <th className="text-left font-medium px-4 py-3">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-mono text-xs text-[#1E293B] whitespace-nowrap">{b.referenceId}</td>
                  <td className="px-4 py-3 text-xs text-[#1E293B]">{b.studentName}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="font-medium text-[#1E293B]">{b.propertyTitle}</span>
                    <span className="block text-[#64748B]">{b.roomLabel}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#64748B] whitespace-nowrap">{b.moveInDate}</td>
                  <td className="px-4 py-3"><BookingStatusBadge status={b.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenBooking(b)}
                      className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminBookingsView({
  bookings,
  onOpenBooking,
}: {
  bookings: BookingRequest[];
  onOpenBooking: (b: BookingRequest) => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookings
      .filter((b) => {
        if (statusFilter !== 'all' && b.status !== statusFilter) return false;
        if (q && !`${b.referenceId} ${b.propertyTitle} ${b.studentName}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt));
  }, [bookings, query, statusFilter]);

  const counts = {
    total: bookings.length,
    attention: bookings.filter((b) => ['request_submitted', 'more_info_required', 'awaiting_student_decision'].includes(b.status)).length,
    confirmed: bookings.filter((b) => b.status === 'confirmed').length,
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Booking Management</h1>
        <p className="text-sm text-[#64748B] mt-1">Monitor all requests, audit history, and handle escalations.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiBlock label="Total Requests" value={counts.total} />
        <KpiBlock label="Needs Attention" value={counts.attention} />
        <KpiBlock label="Confirmed Reservations" value={counts.confirmed} />
      </div>
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search booking reference or property..."
          className="flex-1 text-sm bg-white border border-slate-200 rounded-lg px-3.5 py-2"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | BookingStatus)}
          className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2"
        >
          <option value="all">All statuses</option>
          {(Object.keys(BOOKING_STATUS_LABELS) as BookingStatus[]).map((s) => (
            <option key={s} value={s}>{BOOKING_STATUS_LABELS[s]}</option>
          ))}
        </select>
      </div>
      {filtered.length === 0 ? (
        <EmptyState title="No matching booking requests" description="Adjust search or status filters to inspect bookings." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-[#64748B] bg-[#F8FAFC]">
                <th className="text-left font-medium px-4 py-3">Ref</th>
                <th className="text-left font-medium px-4 py-3">Property</th>
                <th className="text-left font-medium px-4 py-3">Provider</th>
                <th className="text-left font-medium px-4 py-3">Status</th>
                <th className="text-left font-medium px-4 py-3">Updated</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-mono text-xs text-[#1E293B]">{b.referenceId}</td>
                  <td className="px-4 py-3 text-xs font-medium text-[#1E293B]">{b.propertyTitle}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{b.providerName}</td>
                  <td className="px-4 py-3"><BookingStatusBadge status={b.status} /></td>
                  <td className="px-4 py-3 font-mono text-xs text-[#64748B]">{formatDateShort(b.lastUpdatedAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenBooking(b)}
                      className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
