import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  computeAvgResponseHours,
  computeFunnelMetrics,
  computeVerificationRate,
  filterByDateRange,
  formatMetricRate,
} from '../lib/domainRules';
import { isListingStale } from '../lib/currency';
import { EmptyState, KpiBlock } from './PortalLayout';
import type {
  AdminScreen,
  AnalyticsEventRecord,
  BookingRequest,
  PropertyListing,
  PropertyReview,
  StudentEnquiry,
  SupportTicket,
} from '../types/stayscope';

export function AdminAnalyticsView({
  events,
  studentCount,
  properties,
  enquiries,
  bookings,
  tickets,
  reviews,
  onNavigate,
}: {
  events: AnalyticsEventRecord[];
  studentCount: number | null;
  properties: PropertyListing[];
  enquiries: StudentEnquiry[];
  bookings: BookingRequest[];
  tickets: SupportTicket[];
  reviews: PropertyReview[];
  onNavigate: (s: AdminScreen) => void;
}) {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90 | 'all'>(30);
  const filteredEvents = useMemo(() => filterByDateRange(events, (e) => e.timestamp, rangeDays), [events, rangeDays]);
  const filteredEnquiries = useMemo(() => filterByDateRange(enquiries, (e) => e.submittedDate, rangeDays), [enquiries, rangeDays]);
  const filteredBookings = useMemo(() => filterByDateRange(bookings, (b) => b.submittedAt, rangeDays), [bookings, rangeDays]);

  const funnel = useMemo(() => computeFunnelMetrics(filteredEvents), [filteredEvents]);
  const confirmedBookings = filteredBookings.filter((b) => b.status === 'confirmed').length;
  const publishedReviews = reviews.filter((r) => r.status === 'published').length;
  const verifiedProps = properties.filter((p) => p.verificationStatus === 'verified').length;

  const activeStudents = useMemo(() => {
    const actors = new Set(filteredEvents.filter((e) => e.userRole === 'student').map((e) => e.actorPseudoId));
    return actors.size;
  }, [filteredEvents]);

  const ops = {
    pendingVerifications: properties.filter((p) => p.verificationStatus === 'under_review').length,
    staleListings: properties.filter((p) => isListingStale(p.lastConfirmedDate)).length,
    newEnquiries: enquiries.filter((e) => e.status === 'submitted').length,
    bookingsAwaiting: bookings.filter((b) => ['request_submitted', 'awaiting_student_decision'].includes(b.status)).length,
    openTickets: tickets.filter((t) => ['open', 'assigned', 'in_progress'].includes(t.status)).length,
    pendingReviews: reviews.filter((r) => ['submitted', 'under_review'].includes(r.status)).length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Product Analytics &amp; Operations</h1>
          <p className="text-sm text-[#64748B] mt-1">Computed from actual records and pseudonymous event tracking — no invented metrics.</p>
        </div>
        <select
          value={String(rangeDays)}
          onChange={(e) => setRangeDays(e.target.value === 'all' ? 'all' : (Number(e.target.value) as 7 | 30 | 90))}
          className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2"
        >
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="all">All time</option>
        </select>
      </div>

      {/* Product Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiBlock label="Student Accounts" value={studentCount ?? 'N/A'} hint="Firestore users (role: student)" />
        <KpiBlock label="Active Students" value={activeStudents} hint={`Unique actors in window`} />
        <KpiBlock label="Verified Properties" value={`${verifiedProps} / ${properties.length}`} hint={`Rate: ${computeVerificationRate(properties)}`} />
        <KpiBlock label="Published Reviews" value={publishedReviews} />
        <KpiBlock label="Enquiries Submitted" value={filteredEnquiries.length} />
        <KpiBlock label="Booking Requests" value={filteredBookings.length} />
        <KpiBlock label="Confirmed Bookings" value={confirmedBookings} />
        <KpiBlock label="Booking Conversion" value={formatMetricRate(confirmedBookings, filteredBookings.length)} hint="Confirmed / eligible requests" />
      </div>

      {/* Event-based Funnel Visualization */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#1E293B]">Event-based Student Funnel</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Tracks unique pseudonymous actor events in the selected window. Does not infer intent or prove why drop-offs occur.
          </p>
        </div>
        {filteredEvents.length === 0 ? (
          <EmptyState title="No events recorded in this date window" description="Perform searches, view listings, save, enquire, or submit bookings to populate real event data." />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnel} margin={{ top: 8, right: 12, left: -16, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} interval={0} angle={-12} textAnchor="end" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Operations Overview with direct deep links */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#1E293B]">Operations Overview</h2>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            { label: 'Pending property verification', count: ops.pendingVerifications, target: 'verifications' as AdminScreen },
            { label: 'Listings with outdated availability (>7d)', count: ops.staleListings, target: 'verifications' as AdminScreen },
            { label: 'New enquiries', count: ops.newEnquiries, target: 'enquiries' as AdminScreen },
            { label: 'Booking requests awaiting action', count: ops.bookingsAwaiting, target: 'bookings' as AdminScreen },
            { label: 'Open support tickets', count: ops.openTickets, target: 'support' as AdminScreen },
            { label: 'Reviews awaiting moderation', count: ops.pendingReviews, target: 'reviews' as AdminScreen },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.target)}
              className="text-left border border-slate-200 rounded-lg p-3.5 hover:border-[#2563EB] transition-colors"
            >
              <span className="text-[#64748B] block">{item.label}</span>
              <span className="font-mono text-xl font-bold text-[#1E293B] mt-1 block">{item.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Metric definitions */}
      <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 text-xs text-[#64748B] space-y-1.5">
        <p className="font-semibold text-[#1E293B]">Metric Definitions</p>
        <p><strong>Enquiry-to-Booking Conversion:</strong> {formatMetricRate(confirmedBookings, filteredEnquiries.length)} (Confirmed bookings ÷ submitted enquiries in selected window).</p>
        <p><strong>Booking Conversion:</strong> {formatMetricRate(confirmedBookings, filteredBookings.length)} (Confirmed bookings ÷ eligible booking requests).</p>
        <p><strong>Listing Verification Rate:</strong> {computeVerificationRate(properties)} (Verified active listings ÷ non-archived listings).</p>
      </div>
    </div>
  );
}

export function SupplyAnalyticsView({
  properties,
  events,
  enquiries,
  bookings,
}: {
  properties: PropertyListing[];
  events: AnalyticsEventRecord[];
  enquiries: StudentEnquiry[];
  bookings: BookingRequest[];
}) {
  const [propFilter, setPropFilter] = useState('all');

  const scopedProps = propFilter === 'all' ? properties : properties.filter((p) => p.id === propFilter);
  const propIds = new Set(scopedProps.map((p) => p.id));
  const scopedEvents = events.filter((e) => !e.propertyId || propIds.has(e.propertyId));
  const scopedEnq = enquiries.filter((e) => propIds.has(e.propertyId));
  const scopedBook = bookings.filter((b) => propIds.has(b.propertyId));
  const avgResp = computeAvgResponseHours(scopedEnq);
  const confirmed = scopedBook.filter((b) => b.status === 'confirmed').length;
  const offers = scopedBook.filter((b) => Boolean(b.offer)).length;
  const views = scopedEvents.filter((e) => e.eventName === 'property_viewed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Performance Overview</h1>
          <p className="text-sm text-[#64748B] mt-1">Analytics scoped strictly to your organisation's own properties.</p>
        </div>
        <select
          value={propFilter}
          onChange={(e) => setPropFilter(e.target.value)}
          className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2"
        >
          <option value="all">All my properties ({properties.length})</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiBlock label="My Listings" value={scopedProps.length} />
        <KpiBlock label="Verified Listings" value={scopedProps.filter((p) => p.verificationStatus === 'verified').length} />
        <KpiBlock label="Property Views" value={views} />
        <KpiBlock label="Enquiries Received" value={scopedEnq.length} />
        <KpiBlock label="Booking Requests" value={scopedBook.length} />
        <KpiBlock label="Offers Sent" value={offers} />
        <KpiBlock label="Confirmed Bookings" value={confirmed} />
        <KpiBlock label="Avg Enquiry Response" value={avgResp !== null ? `${avgResp} hrs` : 'Insufficient data'} />
      </div>

      <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 text-xs text-[#64748B]">
        Booking conversion: <strong className="text-[#1E293B]">{formatMetricRate(confirmed, scopedBook.length)}</strong> (confirmed bookings ÷ booking requests). Missing timestamps or zero denominators display &ldquo;Insufficient data&rdquo;.
      </div>
    </div>
  );
}
