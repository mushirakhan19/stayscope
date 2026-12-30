import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { HERO_IMAGE, INTAKE_TERMS } from '../data/catalog';
import {
  computeCostBreakdown,
  deriveAvailabilityStatus,
  deriveRoomStatus,
  formatDateShort,
  formatInr,
  formatInrCompact,
  formatLocal,
  formatRelativeConfirmed,
  getDaysSince,
  isListingStale,
} from '../lib/currency';
import { PropertyCard } from './PropertyCard';
import { PropertyImage } from './PropertyImage';
import { EnquiryHonestyNotice, EnquiryStatusBadge, EnquiryTimeline, formatDateTime } from './EnquiryTimeline';
import { EmptyState, KpiBlock, PortalLayout, SignInPromptCard, StatusText } from './PortalLayout';
import { PropertyGallerySection, VerificationHonestyNotice, VerificationStatusBadge } from './VerificationUI';
import { PropertyComparisonView, SavedPropertiesView } from './SavedAndCompareViews';
import { BookingDetailView, RequestBookingModal, StudentBookingsView } from './BookingsModule';
import { StudentSupportView } from './SupportModule';
import { PropertyReviewsSection, StudentReviewsView } from './ReviewsModule';
import { NotificationCentreView, type DemoNotificationScenario } from './NotificationsModule';
import {
  AVAILABILITY_LABELS,
  DEFAULT_FILTERS,
  MAX_COMPARE_PROPERTIES,
  ROOM_TYPE_LABELS,
  VERIFICATION_STATUS_DESCRIPTIONS,
  type AppNotification,
  type AvailabilityStatus,
  type BookingOffer,
  type BookingRequest,
  type BookingStatus,
  type NotificationPreferences,
  type PropertyListing,
  type PropertyReview,
  type RoomInventory,
  type SearchFilters,
  type StudentEnquiry,
  type StudentScreen,
  type SupportAttachmentMeta,
  type SupportCategory,
  type SupportTicket,
  type SupportTicketStatus,
  type UserProfile,
  type VisaStatus,
} from '../types/stayscope';

interface StudentPortalProps {
  screen: StudentScreen;
  onChangeScreen: (s: StudentScreen) => void;
  properties: PropertyListing[];
  selectedProperty: PropertyListing | null;
  selectedRooms: RoomInventory[];
  onSelectProperty: (p: PropertyListing) => void;
  filters: SearchFilters;
  onChangeFilters: (next: SearchFilters) => void;
  savedIds: string[];
  onToggleSave: (propertyId: string) => void;
  compareIds: string[];
  onToggleCompare: (propertyId: string) => void;
  onClearCompare: () => void;
  enquiries: StudentEnquiry[];
  onSubmitEnquiry: (payload: {
    property: PropertyListing;
    roomLabel: string;
    studentName: string;
    studentEmail: string;
    studentPhone: string;
    university: string;
    intakeTerm: string;
    visaStatus: VisaStatus;
    budgetWeekly: number;
    message: string;
  }) => Promise<void>;
  onUpdatePreferences: (prefs: { displayName: string; targetCity: string; intakeTerm: string }) => Promise<void>;
  user: { uid: string; displayName: string | null; email: string | null } | null;
  profile: UserProfile | null;
  signingIn: boolean;
  onSignIn: () => void;
  onOpenSupply: () => void;
  // V6–V10
  bookings: BookingRequest[];
  selectedBookingId: string | null;
  onSelectBooking: (id: string | null) => void;
  onSubmitBooking: (payload: {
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
  onTransitionBooking: (params: {
    booking: BookingRequest;
    nextStatus: BookingStatus;
    reason: string;
    offer?: BookingOffer;
    confirmationReference?: string;
    inventoryChecked?: boolean;
    stayCompleted?: boolean;
  }) => Promise<void>;
  tickets: SupportTicket[];
  supportBookingId: string | null;
  onOpenSupportForBooking: (bookingId: string | null) => void;
  onCreateTicket: (payload: {
    booking: BookingRequest;
    category: SupportCategory;
    title: string;
    description: string;
    preferredContact: 'in_app' | 'email_not_configured';
    attachment?: SupportAttachmentMeta;
  }) => Promise<SupportTicket>;
  onReplyTicket: (params: {
    ticket: SupportTicket;
    body: string;
    nextStatus?: SupportTicketStatus;
    assignedTo?: string;
    routedToProvider?: boolean;
    resolutionSummary?: string;
  }) => Promise<void>;
  publishedReviews: PropertyReview[];
  studentReviews: PropertyReview[];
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
  notifications: AppNotification[];
  notifPrefs: NotificationPreferences;
  onChangeNotifPrefs: (next: NotificationPreferences) => void;
  onMarkNotifRead: (id: string) => void;
  onMarkAllNotifRead: () => void;
  onOpenNotifRecord: (n: AppNotification) => void;
  onTriggerDemoNotif?: (scenario: DemoNotificationScenario) => void;
}

export function StudentPortal({
  screen,
  onChangeScreen,
  properties,
  selectedProperty,
  selectedRooms,
  onSelectProperty,
  filters,
  onChangeFilters,
  savedIds,
  onToggleSave,
  compareIds,
  onToggleCompare,
  onClearCompare,
  enquiries,
  onSubmitEnquiry,
  onUpdatePreferences,
  user,
  profile,
  signingIn,
  onSignIn,
  onOpenSupply,
  bookings,
  selectedBookingId,
  onSelectBooking,
  onSubmitBooking,
  onTransitionBooking,
  tickets,
  supportBookingId,
  onOpenSupportForBooking,
  onCreateTicket,
  onReplyTicket,
  publishedReviews,
  studentReviews,
  onSubmitReview,
  notifications,
  notifPrefs,
  onChangeNotifPrefs,
  onMarkNotifRead,
  onMarkAllNotifRead,
  onOpenNotifRecord,
  onTriggerDemoNotif,
}: StudentPortalProps) {
  const [billingCycle, setBillingCycle] = useState<'weekly' | 'monthly'>('weekly');
  const [chosenRoomLabel, setChosenRoomLabel] = useState('');
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [enqForm, setEnqForm] = useState({
    studentName: user?.displayName || '',
    studentEmail: user?.email || '',
    studentPhone: '+91 ',
    university: selectedProperty?.nearestUniversity || '',
    intakeTerm: selectedProperty?.intakeLabel || 'Sep 2026',
    visaStatus: 'applied' as VisaStatus,
    budgetWeekly: selectedProperty?.weeklyRent || 250,
    message: '',
  });
  const [enqSubmitting, setEnqSubmitting] = useState(false);
  const [enqError, setEnqError] = useState<string | null>(null);
  const [enqSuccess, setEnqSuccess] = useState(false);

  const [prefName, setPrefName] = useState(profile?.displayName || user?.displayName || '');
  const [prefCity, setPrefCity] = useState(profile?.targetCity || 'London');
  const [prefIntake, setPrefIntake] = useState(profile?.intakeTerm || 'Sep 2026');
  const [prefSaved, setPrefSaved] = useState(false);
  const [expandedEnquiryId, setExpandedEnquiryId] = useState<string | null>(null);

  const cities = useMemo(
    () => Array.from(new Set(properties.map((p) => p.city))).sort(),
    [properties]
  );
  const countries = useMemo(
    () => Array.from(new Set(properties.map((p) => p.country))).sort(),
    [properties]
  );

  const filteredProperties = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    const list = properties.filter((p) => {
      const cost = computeCostBreakdown(p);
      const avail = deriveAvailabilityStatus(p);
      if (q) {
        const hay = `${p.title} ${p.city} ${p.country} ${p.nearestUniversity} ${p.neighborhood} ${p.providerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.city !== 'all' && p.city !== filters.city) return false;
      if (filters.country !== 'all' && p.country !== filters.country) return false;
      if (filters.roomType !== 'all' && p.roomType !== filters.roomType) return false;
      if (filters.availabilityStatus !== 'all' && avail !== filters.availabilityStatus) return false;
      if (cost.effectiveWeeklyInr > filters.maxWeeklyInr) return false;
      if (filters.billsIncludedOnly && !p.billsIncluded) return false;
      if (filters.visaRefundOnly && !p.visaRefundPolicy) return false;
      if (filters.noGuarantorOnly && p.guarantorRequired) return false;
      if (filters.installmentsOnly && !p.installmentsAllowed) return false;
      if (filters.availableOnly && p.availableUnits <= 0) return false;
      if (filters.disclosedCostsOnly && cost.hasMissingCosts) return false;
      return true;
    });

    return list.sort((a, b) => {
      const costA = computeCostBreakdown(a).effectiveWeeklyInr;
      const costB = computeCostBreakdown(b).effectiveWeeklyInr;
      if (filters.sortBy === 'rent_asc') return costA - costB;
      if (filters.sortBy === 'rent_desc') return costB - costA;
      if (filters.sortBy === 'walk_asc') return a.walkMinutes - b.walkMinutes;
      return (getDaysSince(a.lastConfirmedDate) ?? 999) - (getDaysSince(b.lastConfirmedDate) ?? 999);
    });
  }, [properties, filters]);

  const uniqueSavedIds = useMemo(() => Array.from(new Set(savedIds)), [savedIds]);
  const uniqueCompareIds = useMemo(
    () => Array.from(new Set(compareIds)).slice(0, MAX_COMPARE_PROPERTIES),
    [compareIds]
  );

  const savedProperties = useMemo(() => {
    const byId = new Map(properties.map((p) => [p.id, p]));
    return uniqueSavedIds.map((id) => byId.get(id)).filter((p): p is PropertyListing => Boolean(p));
  }, [properties, uniqueSavedIds]);

  const comparedProperties = useMemo(() => {
    const byId = new Map(properties.map((p) => [p.id, p]));
    return uniqueCompareIds.map((id) => byId.get(id)).filter((p): p is PropertyListing => Boolean(p));
  }, [properties, uniqueCompareIds]);

  const compareLimitReached = uniqueCompareIds.length >= MAX_COMPARE_PROPERTIES;

  const activeFilterCount = [
    filters.city !== 'all',
    filters.country !== 'all',
    filters.roomType !== 'all',
    filters.availabilityStatus !== 'all',
    filters.maxWeeklyInr < 60000,
    filters.billsIncludedOnly,
    filters.visaRefundOnly,
    filters.noGuarantorOnly,
    filters.installmentsOnly,
    filters.availableOnly,
    filters.disclosedCostsOnly,
  ].filter(Boolean).length;

  const openEnquiry = (property: PropertyListing, roomLabel?: string) => {
    setChosenRoomLabel(roomLabel || ROOM_TYPE_LABELS[property.roomType]);
    setEnqForm({
      studentName: profile?.displayName || user?.displayName || '',
      studentEmail: user?.email || '',
      studentPhone: '+91 ',
      university: property.nearestUniversity,
      intakeTerm: property.intakeLabel,
      visaStatus: 'applied',
      budgetWeekly: property.weeklyRent,
      message: '',
    });
    setEnqSuccess(false);
    setEnqError(null);
    onSelectProperty(property);
    onChangeScreen('enquiry');
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProperty) return;
    if (!user) {
      setEnqError('Please sign in with Google to submit your accommodation enquiry.');
      return;
    }
    if (enqForm.studentName.trim().length < 2) {
      setEnqError('Please enter your full name.');
      return;
    }
    if (!enqForm.studentEmail.includes('@')) {
      setEnqError('Please enter a valid email address.');
      return;
    }
    if (enqForm.studentPhone.trim().length < 6) {
      setEnqError('Please enter a reachable phone number.');
      return;
    }
    setEnqSubmitting(true);
    setEnqError(null);
    try {
      await onSubmitEnquiry({
        property: selectedProperty,
        roomLabel: chosenRoomLabel || ROOM_TYPE_LABELS[selectedProperty.roomType],
        ...enqForm,
      });
      setEnqSuccess(true);
    } catch (err) {
      setEnqError(err instanceof Error ? err.message : 'Failed to submit enquiry.');
    } finally {
      setEnqSubmitting(false);
    }
  };

  // SCREEN 1: LANDING
  if (screen === 'landing') {
    const fullyDisclosedCount = properties.filter((p) => !computeCostBreakdown(p).hasMissingCosts).length;
    const freshlyConfirmedCount = properties.filter((p) => !isListingStale(p.lastConfirmedDate)).length;
    const staleCount = properties.length - freshlyConfirmedCount;

    return (
      <div className="bg-[#F8FAFC]">
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 lg:pt-12 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold text-[#2563EB] tracking-wide mb-3">
                StayScope · Cost, availability &amp; enquiry clarity
              </p>
              <h1
                className="font-display text-4xl sm:text-5xl font-bold text-slate-900 tracking-tight leading-[1.08] max-w-2xl"
                style={{ textWrap: 'balance' }}
              >
                Accommodation discovery with clarity and transparency.
              </h1>
              <p className="text-base text-slate-600 mt-5 leading-relaxed max-w-xl">
                Compare student residences with full weekly and monthly cost breakdowns, missing fees clearly flagged, and live availability confirmation dates updated directly by supply partners.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onChangeScreen('search');
                }}
                className="mt-8 bg-white border border-slate-200 rounded-xl p-2 flex flex-col sm:flex-row gap-2 max-w-xl"
              >
                <div className="flex-1 flex items-center gap-2.5 px-3 py-2">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={filters.query}
                    onChange={(e) => onChangeFilters({ ...filters, query: e.target.value })}
                    placeholder="City, university, or residence name"
                    className="w-full text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
                  />
                </div>
                <select
                  value={filters.city}
                  onChange={(e) => onChangeFilters({ ...filters, city: e.target.value })}
                  aria-label="Select destination city"
                  className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 focus:outline-none"
                >
                  <option value="all">All cities</option>
                  {cities.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Stays
                </button>
              </form>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                <button
                  onClick={() => onChangeScreen('filters')}
                  className="underline decoration-slate-300 underline-offset-4 hover:text-[#2563EB] transition-colors whitespace-nowrap"
                >
                  Filter by disclosed costs &amp; status
                </button>
                <span aria-hidden="true">·</span>
                <button
                  onClick={onOpenSupply}
                  className="underline decoration-slate-300 underline-offset-4 hover:text-[#2563EB] transition-colors whitespace-nowrap"
                >
                  Supply Partner Quick Inventory
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 min-h-[320px] lg:min-h-[460px]">
              <div className="h-full w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <PropertyImage
                  src={HERO_IMAGE}
                  alt="Modern international student accommodation courtyard"
                  cityLabel="Verified student residences"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8 lg:mt-10">
            <KpiBlock
              label="Residences Tracked"
              value={properties.length}
              hint={`Across ${cities.length} study cities`}
            />
            <KpiBlock
              label="Fully Disclosed Costs"
              value={`${fullyDisclosedCount} / ${properties.length}`}
              hint="Missing fees explicitly flagged"
            />
            <KpiBlock
              label="Freshly Confirmed (≤7d)"
              value={`${freshlyConfirmedCount} / ${properties.length}`}
              hint="Recent provider verification"
            />
            <KpiBlock
              label="Needs Provider Refresh"
              value={staleCount}
              hint="Flagged in Supply Inventory"
            />
          </div>
        </section>

        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
                Compare cost &amp; availability clarity
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Listings show weekly and monthly rates, bills status, missing-cost flags, and last availability confirmation date.
              </p>
            </div>
            <button
              onClick={() => onChangeScreen('search')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap"
            >
              <span>View all listings</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {properties.slice(0, 6).map((property) => (
              <PropertyCard
                key={property.id}
                property={property}
                saved={uniqueSavedIds.includes(property.id)}
                compared={uniqueCompareIds.includes(property.id)}
                compareLimitReached={compareLimitReached}
                onViewDetails={(p) => {
                  onSelectProperty(p);
                  onChangeScreen('details');
                }}
                onToggleSave={onToggleSave}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </section>

        {/* Focused Supply Partner Callout */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-200">
          <div className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#2563EB]">For accommodation providers</p>
              <h3 className="font-display text-2xl font-semibold text-slate-900 mt-1">
                Quick multi-room inventory updates without recreating listings
              </h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Update room quantities, weekly rents, and availability statuses across multiple room types in one place. Stale listings older than 7 days are automatically flagged so students always see current data.
              </p>
            </div>
            <button
              onClick={onOpenSupply}
              className="px-5 py-2.5 text-sm font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
            >
              Open Supply Inventory
            </button>
          </div>
        </section>

        <footer className="border-t border-slate-200 bg-white">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
            <div>
              <span className="font-display font-semibold text-slate-900">StayScope</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Accommodation discovery with clarity and transparency. INR figures use indicative FX rates.</span>
            </div>
            <div className="flex items-center gap-5">
              <button onClick={() => onChangeScreen('search')} className="hover:text-slate-900 whitespace-nowrap">Search</button>
              <button onClick={() => onChangeScreen('filters')} className="hover:text-slate-900 whitespace-nowrap">Filters</button>
              <button onClick={() => onChangeScreen('dashboard')} className="hover:text-slate-900 whitespace-nowrap">Student</button>
              <button onClick={onOpenSupply} className="hover:text-slate-900 whitespace-nowrap">Supply</button>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  const compareStrip = uniqueCompareIds.length > 0 && (
    <div
      className={`mb-6 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
        compareLimitReached
          ? 'bg-[#2563EB]/8 border-[#2563EB]/30'
          : 'bg-[#2563EB]/5 border-[#2563EB]/20'
      }`}
    >
      <div className="text-sm text-[#1E293B]">
        <span className="font-semibold font-mono tabular-nums">
          {uniqueCompareIds.length}/{MAX_COMPARE_PROPERTIES}
        </span>{' '}
        propert{uniqueCompareIds.length === 1 ? 'y' : 'ies'} selected for comparison.
        {compareLimitReached && (
          <span className="block sm:inline sm:ml-2 text-xs text-[#2563EB] font-medium">
            Maximum reached — remove one to compare another listing.
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onClearCompare}
          className="text-xs font-medium text-[#64748B] hover:text-[#DC2626] whitespace-nowrap"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => onChangeScreen('compare')}
          className="px-4 py-1.5 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
        >
          Compare Selected ({uniqueCompareIds.length})
        </button>
      </div>
    </div>
  );

  // SCREEN 2: SEARCH
  if (screen === 'search') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
              Search student accommodation
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Showing <span className="font-mono font-medium tabular-nums">{filteredProperties.length}</span> of{' '}
              <span className="font-mono font-medium tabular-nums">{properties.length}</span> listings
              {activeFilterCount > 0 ? ` · ${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onChangeScreen('filters')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>
            <button
              onClick={() => onChangeScreen('saved')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border border-slate-200 bg-white text-[#1E293B] rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Bookmark className="w-4 h-4 text-[#2563EB]" />
              <span>Saved ({savedProperties.length})</span>
            </button>
            <button
              onClick={() => onChangeScreen('compare')}
              className={`px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap border ${
                uniqueCompareIds.length > 0
                  ? 'border-[#2563EB] bg-[#2563EB]/8 text-[#2563EB]'
                  : 'border-slate-200 bg-white text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              Compare ({uniqueCompareIds.length}/{MAX_COMPARE_PROPERTIES})
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-3 mb-6">
          <div className="flex-1 flex items-center gap-2.5 bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => onChangeFilters({ ...filters, query: e.target.value })}
              placeholder="Search by city, university, neighborhood, or provider"
              className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {filters.query && (
              <button
                onClick={() => onChangeFilters({ ...filters, query: '' })}
                aria-label="Clear search"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(['all', 'available', 'limited', 'unconfirmed'] as const).map((st) => (
              <button
                key={st}
                onClick={() => onChangeFilters({ ...filters, availabilityStatus: st })}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filters.availabilityStatus === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'All statuses' : AVAILABILITY_LABELS[st]}
              </button>
            ))}
          </div>

          <select
            value={filters.sortBy}
            onChange={(e) => onChangeFilters({ ...filters, sortBy: e.target.value as SearchFilters['sortBy'] })}
            aria-label="Sort results"
            className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm text-slate-700 focus:outline-none"
          >
            <option value="rent_asc">Lowest all-in cost</option>
            <option value="rent_desc">Highest cost</option>
            <option value="walk_asc">Shortest walk to campus</option>
            <option value="freshness">Most recently confirmed</option>
          </select>
        </div>

        {compareStrip}

        {filteredProperties.length === 0 ? (
          <EmptyState
            title="No residences match these criteria"
            description="Adjust your city, availability status, or budget filter to view more student accommodations."
            actionLabel="Reset filters"
            onAction={() => onChangeFilters(DEFAULT_FILTERS)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProperties.map((property) => (
              <PropertyCard
                key={property.id}
                property={property}
                saved={uniqueSavedIds.includes(property.id)}
                compared={uniqueCompareIds.includes(property.id)}
                compareLimitReached={compareLimitReached}
                onViewDetails={(p) => {
                  onSelectProperty(p);
                  onChangeScreen('details');
                }}
                onToggleSave={onToggleSave}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // SCREEN 3: FILTERS
  if (screen === 'filters') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
          <div>
            <button
              onClick={() => onChangeScreen('search')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Search</span>
            </button>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
              Cost &amp; availability filters
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => onChangeFilters(DEFAULT_FILTERS)}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
            >
              Reset all
            </button>
            <button
              onClick={() => onChangeScreen('search')}
              className="px-4 py-2 text-sm font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              Show {filteredProperties.length} matches
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">Availability status</label>
              <div className="grid grid-cols-2 gap-2">
                {(['all', 'available', 'limited', 'unconfirmed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, availabilityStatus: st })}
                    className={`px-3 py-2 text-xs font-medium border rounded-lg transition-colors text-left whitespace-nowrap ${
                      filters.availabilityStatus === st
                        ? 'border-[#2563EB] bg-[#2563EB]/8 text-[#2563EB]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {st === 'all' ? 'All statuses' : AVAILABILITY_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">Country</label>
              <select
                value={filters.country}
                onChange={(e) => onChangeFilters({ ...filters, country: e.target.value, city: 'all' })}
                className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 focus:outline-none focus:border-[#2563EB]"
              >
                <option value="all">All countries</option>
                {countries.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">City</label>
              <select
                value={filters.city}
                onChange={(e) => onChangeFilters({ ...filters, city: e.target.value })}
                className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 focus:outline-none focus:border-[#2563EB]"
              >
                <option value="all">All cities</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">Room category</label>
              <div className="grid grid-cols-2 gap-2">
                {(['all', 'studio', 'ensuite', 'shared', 'apartment'] as const).map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => onChangeFilters({ ...filters, roomType: rt })}
                    className={`px-3 py-2 text-xs font-medium border rounded-lg transition-colors text-left whitespace-nowrap ${
                      filters.roomType === rt
                        ? 'border-[#2563EB] bg-[#2563EB]/8 text-[#2563EB]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {rt === 'all' ? 'All types' : ROOM_TYPE_LABELS[rt]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-slate-700">Max weekly all-in (INR)</label>
                <span className="font-mono text-xs font-semibold text-[#2563EB] tabular-nums">
                  {formatInr(filters.maxWeeklyInr)}/wk
                </span>
              </div>
              <input
                type="range"
                min={15000}
                max={60000}
                step={2500}
                value={filters.maxWeeklyInr}
                onChange={(e) => onChangeFilters({ ...filters, maxWeeklyInr: Number(e.target.value) })}
                className="w-full accent-[#2563EB]"
              />
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <p className="text-xs font-semibold text-slate-700">Clarity &amp; policy filters</p>
              {[
                { key: 'disclosedCostsOnly' as const, label: 'Hide listings with missing costs' },
                { key: 'billsIncludedOnly' as const, label: 'All utility bills included' },
                { key: 'visaRefundOnly' as const, label: 'No-visa, no-pay refund clause' },
                { key: 'noGuarantorOnly' as const, label: 'No local guarantor required' },
                { key: 'installmentsOnly' as const, label: 'Installment payments allowed' },
                { key: 'availableOnly' as const, label: 'Only rooms with units left' },
              ].map((opt) => (
                <label key={opt.key} className="flex items-center gap-3 cursor-pointer text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={filters[opt.key]}
                    onChange={(e) => onChangeFilters({ ...filters, [opt.key]: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 accent-[#2563EB]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8">
            {compareStrip}
            {filteredProperties.length === 0 ? (
              <EmptyState
                title="No matching properties"
                description="Relax one or more policy checkboxes or raise the weekly INR ceiling."
                actionLabel="Reset filters"
                onAction={() => onChangeFilters(DEFAULT_FILTERS)}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredProperties.map((property) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    saved={uniqueSavedIds.includes(property.id)}
                    compared={uniqueCompareIds.includes(property.id)}
                    compareLimitReached={compareLimitReached}
                    onViewDetails={(p) => {
                      onSelectProperty(p);
                      onChangeScreen('details');
                    }}
                    onToggleSave={onToggleSave}
                    onToggleCompare={onToggleCompare}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // SCREEN 4: DETAILS — FEATURE 01: STUDENT COST & AVAILABILITY CLARITY
  if (screen === 'details') {
    const property = selectedProperty || properties[0];
    if (!property) {
      return (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <EmptyState
            title="Select a residence to inspect"
            description="Browse StayScope search to view full cost breakdowns and availability status."
            actionLabel="Browse listings"
            onAction={() => onChangeScreen('search')}
          />
        </div>
      );
    }

    const rooms: RoomInventory[] =
      selectedRooms.length > 0
        ? selectedRooms
        : property.rooms && property.rooms.length > 0
          ? property.rooms
          : [
              {
                id: `${property.id}-default`,
                propertyId: property.id,
                ownerId: property.ownerId,
                label: ROOM_TYPE_LABELS[property.roomType],
                roomType: property.roomType,
                sizeSqm: property.roomType === 'studio' ? 21 : property.roomType === 'apartment' ? 36 : 15,
                weeklyRent: property.weeklyRent,
                availableUnits: property.availableUnits,
                totalUnits: property.totalUnits,
                contractWeeks: property.contractWeeks,
                floorBand: 'Standard floors',
                intakeLabel: property.intakeLabel,
                roomStatus: property.availableUnits > 5 ? 'available' : property.availableUnits > 0 ? 'limited' : 'sold_out',
                lastUpdatedDate: property.lastConfirmedDate,
              },
            ];

    const activeRoom = rooms.find((r) => r.label === chosenRoomLabel) || rooms[0];
    const cost = computeCostBreakdown(property, activeRoom.weeklyRent, activeRoom.contractWeeks);
    const availStatus: AvailabilityStatus = deriveAvailabilityStatus(property);
    const stale = isListingStale(property.lastConfirmedDate);

    const displayBaseRent = billingCycle === 'weekly' ? cost.weeklyBase : cost.monthlyBase;
    const displayEffectiveLocal = billingCycle === 'weekly' ? cost.effectiveWeeklyLocal : cost.effectiveMonthlyLocal;
    const displayEffectiveInr = billingCycle === 'weekly' ? cost.effectiveWeeklyInr : cost.effectiveMonthlyInr;
    const displayUtilities = billingCycle === 'weekly' ? cost.weeklyUtilities : cost.monthlyUtilities;
    const unitSuffix = billingCycle === 'weekly' ? '/ wk' : '/ mo';

    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <button
            onClick={() => onChangeScreen('search')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to results</span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {uniqueCompareIds.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeScreen('compare')}
                className="px-3.5 py-2 text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
              >
                View Comparison ({uniqueCompareIds.length}/{MAX_COMPARE_PROPERTIES})
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleCompare(property.id)}
              aria-pressed={uniqueCompareIds.includes(property.id)}
              className={`px-3.5 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap ${
                uniqueCompareIds.includes(property.id)
                  ? 'border-[#2563EB] bg-[#2563EB]/8 text-[#2563EB]'
                  : compareLimitReached
                    ? 'border-slate-200 bg-white text-slate-400 hover:border-slate-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {uniqueCompareIds.includes(property.id)
                ? 'Added to Compare'
                : compareLimitReached
                  ? `Compare limit (${MAX_COMPARE_PROPERTIES}/${MAX_COMPARE_PROPERTIES})`
                  : 'Compare'}
            </button>
            <button
              type="button"
              onClick={() => onToggleSave(property.id)}
              aria-pressed={uniqueSavedIds.includes(property.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap ${
                uniqueSavedIds.includes(property.id)
                  ? 'border-[#2563EB] bg-[#2563EB]/8 text-[#2563EB]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" fill={uniqueSavedIds.includes(property.id) ? 'currentColor' : 'none'} />
              <span>{uniqueSavedIds.includes(property.id) ? 'Saved' : 'Save Property'}</span>
            </button>
          </div>
        </div>

        {/* Availability Confirmation Banner */}
        <div
          className={`mb-6 rounded-xl border px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            stale || availStatus === 'unconfirmed'
              ? 'bg-amber-50 border-amber-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <Clock className={`w-4 h-4 mt-0.5 shrink-0 ${stale || availStatus === 'unconfirmed' ? 'text-amber-700' : 'text-[#2563EB]'}`} />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-slate-900">Availability status:</span>
                <StatusText status={availStatus} />
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-mono text-xs text-slate-700 tabular-nums">
                  {property.availableUnits} of {property.totalUnits} units open
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Last availability confirmation:{' '}
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatDateShort(property.lastConfirmedDate)}
                </span>{' '}
                ({formatRelativeConfirmed(property.lastConfirmedDate)})
                {stale && ' — Older than 7 days. Confirm live room availability before paying a deposit.'}
              </p>
            </div>
          </div>
          <button
            onClick={onOpenSupply}
            className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
          >
            Provider? Update availability
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column */}
          <div className="lg:col-span-8 space-y-8">
            {/* V4 Property Verification Status Header */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[#64748B]">
                    {property.providerName}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {property.neighborhood}, {property.city}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {property.country}
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E293B] mt-1 tracking-tight">
                    {property.title}
                  </h1>
                </div>
                <div className="flex flex-col items-start sm:items-end gap-1">
                  <VerificationStatusBadge status={property.verificationStatus || 'not_submitted'} />
                  <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                    Info updated: {property.lastInfoUpdatedDate ? formatDateShort(property.lastInfoUpdatedDate) : 'Not provided'}
                  </span>
                </div>
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">
                {VERIFICATION_STATUS_DESCRIPTIONS[property.verificationStatus || 'not_submitted']}
              </p>
              <VerificationHonestyNotice mode="student" />
            </div>

            {/* V4 Categorized Property Gallery */}
            <PropertyGallerySection property={property} />

            {/* V4 Property Information & Transparency Details */}
            <div className="border-t border-slate-200 pt-6 space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#1E293B]">
                  Property information &amp; facilities
                </h2>
                <p className="text-sm text-[#1E293B] mt-2 leading-relaxed max-w-3xl">
                  {property.summary || 'Not provided'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
                  <p className="text-xs font-semibold text-[#1E293B]">Location &amp; distance to university</p>
                  <p className="text-[#1E293B]">
                    {property.walkMinutes} min walk to {property.nearestUniversity}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Distance source:{' '}
                    <span className={property.distanceSource ? 'text-[#1E293B] font-medium' : 'text-[#B45309] font-medium'}>
                      {property.distanceSource || 'Not provided'}
                    </span>
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
                  <p className="text-xs font-semibold text-[#1E293B]">Contract duration &amp; room type</p>
                  <p className="text-[#1E293B]">
                    {ROOM_TYPE_LABELS[property.roomType]} · {activeRoom.contractWeeks} weeks · Intake {property.intakeLabel}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Key conditions:{' '}
                    <span className={property.contractConditions ? 'text-[#1E293B]' : 'text-[#B45309] font-medium'}>
                      {property.contractConditions || 'Not provided'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-medium text-[#64748B]">Internet / Wi-Fi</p>
                  <p className={`mt-1.5 text-sm leading-relaxed ${property.internetInfo ? 'text-[#1E293B]' : 'text-[#B45309] font-medium'}`}>
                    {property.internetInfo || 'Not provided'}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-medium text-[#64748B]">Laundry</p>
                  <p className={`mt-1.5 text-sm leading-relaxed ${property.laundryInfo ? 'text-[#1E293B]' : 'text-[#B45309] font-medium'}`}>
                    {property.laundryInfo || 'Not provided'}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-medium text-[#64748B]">Kitchen</p>
                  <p className={`mt-1.5 text-sm leading-relaxed ${property.kitchenInfo ? 'text-[#1E293B]' : 'text-[#B45309] font-medium'}`}>
                    {property.kitchenInfo || 'Not provided'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-semibold text-[#1E293B] mb-2">Room facilities</p>
                  {property.roomFacilities && property.roomFacilities.length > 0 ? (
                    <ul className="list-disc pl-5 space-y-1 text-xs text-[#1E293B]">
                      {property.roomFacilities.map((f) => <li key={f}>{f}</li>)}
                    </ul>
                  ) : (
                    <p className="text-xs font-medium text-[#B45309]">Not provided</p>
                  )}
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-semibold text-[#1E293B] mb-2">Building facilities &amp; amenities</p>
                  {(property.buildingFacilities && property.buildingFacilities.length > 0) || (property.amenities && property.amenities.length > 0) ? (
                    <ul className="list-disc pl-5 space-y-1 text-xs text-[#1E293B]">
                      {(property.buildingFacilities && property.buildingFacilities.length > 0
                        ? property.buildingFacilities
                        : property.amenities
                      ).map((f) => <li key={f}>{f}</li>)}
                    </ul>
                  ) : (
                    <p className="text-xs font-medium text-[#B45309]">Not provided</p>
                  )}
                </div>
              </div>
            </div>

            {/* Feature 01: Missing or Unconfirmed Costs Section */}
            <div className="border-t border-slate-200 pt-6">
              <h2 className="font-display text-lg font-semibold text-slate-900 mb-3">
                Cost disclosure checklist
              </h2>
              {cost.hasMissingCosts ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold text-amber-900">
                        {cost.missingCosts.length} missing or unconfirmed cost{cost.missingCosts.length === 1 ? '' : 's'} flagged
                      </h3>
                      <p className="text-xs text-amber-800 mt-1">
                        The provider has not confirmed exact amounts for the items below. Do not assume these are free:
                      </p>
                      <ul className="mt-3 space-y-1.5 text-sm text-amber-950 list-disc pl-5">
                        {cost.missingCosts.map((item) => (
                          <li key={item}>
                            {item} <span className="text-xs font-medium text-amber-800">(Not disclosed)</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex items-center gap-2.5 text-sm text-emerald-900">
                  <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>All core rent, deposit, utility, and booking fee costs are disclosed by {property.providerName}.</span>
                </div>
              )}

              {property.additionalFeesNote && (
                <div className="mt-4 bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs font-semibold text-slate-700">Additional fees &amp; notes</p>
                  <p className="text-sm text-slate-700 mt-1 leading-relaxed">{property.additionalFeesNote}</p>
                </div>
              )}
            </div>

            {/* Room Inventory Table with Status & Last Updated */}
            <div className="border-t border-slate-200 pt-6">
              <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">
                Room types &amp; confirmed stock
              </h2>
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="text-left font-medium px-4 py-3">Room option</th>
                      <th className="text-right font-medium px-4 py-3">Weekly / Monthly</th>
                      <th className="text-right font-medium px-4 py-3">Qty left</th>
                      <th className="text-left font-medium px-4 py-3">Status</th>
                      <th className="text-left font-medium px-4 py-3">Last updated</th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rooms.map((room) => {
                      const isSelected = activeRoom.id === room.id;
                      const rStatus = deriveRoomStatus(room.availableUnits, room.roomStatus);
                      return (
                        <tr
                          key={room.id}
                          onClick={() => setChosenRoomLabel(room.label)}
                          className={`border-b last:border-b-0 border-slate-100 cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#2563EB]/5' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="px-4 py-3.5 font-medium text-slate-900">
                            {room.label}
                            <span className="block text-xs font-normal text-slate-500">
                              {room.floorBand} · {room.sizeSqm} sqm · {room.contractWeeks} wks
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {formatLocal(room.weeklyRent, property.currency)}
                            <span className="block text-xs text-slate-500">
                              {formatLocal(Math.round((room.weeklyRent * 52) / 12), property.currency)}/mo
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {room.availableUnits} / {room.totalUnits}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusText status={rStatus} />
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {formatDateShort(room.lastUpdatedDate || property.lastConfirmedDate)}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <span className={`text-xs font-semibold ${isSelected ? 'text-[#2563EB]' : 'text-slate-400'}`}>
                              {isSelected ? 'Selected' : 'Select'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Policy Clauses */}
            <div className="border-t border-slate-200 pt-6">
              <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">
                Provider policies
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs font-medium text-slate-500">Cancellation &amp; Cooling-off</p>
                  <p className={`text-sm mt-1.5 leading-relaxed ${property.cancellationPolicy ? 'text-slate-800' : 'text-[#B45309] font-medium'}`}>
                    {property.cancellationPolicy || 'Not provided'}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-sm">
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-600">No-visa, no-pay refund</span>
                    <span className={`font-semibold ${property.visaRefundPolicy ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {property.visaRefundPolicy ? 'Included' : 'Not offered'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-600">Local guarantor required</span>
                    <span className="font-semibold text-slate-900">{property.guarantorRequired ? 'Yes' : 'Not required'}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-600">Installment schedule</span>
                    <span className="font-semibold text-slate-900">{property.installmentsAllowed ? 'Available' : 'Full upfront'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* V8 Verified Stay Reviews (published only — zero fabricated ratings) */}
            <PropertyReviewsSection
              reviews={publishedReviews.filter((r) => r.propertyId === property.id)}
            />
          </div>

          {/* Right Sticky Cost Breakdown Card with Weekly / Monthly Toggle */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-slate-500">Cost clarity breakdown</p>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                {(['weekly', 'monthly'] as const).map((cycle) => (
                  <button
                    key={cycle}
                    type="button"
                    onClick={() => setBillingCycle(cycle)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                      billingCycle === cycle
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cycle}
                  </button>
                ))}
              </div>
            </div>

            <h3 className="font-display text-lg font-semibold text-slate-900 mt-2">
              {activeRoom.label}
            </h3>

            <div className="mt-4 pb-4 border-b border-slate-100 flex items-baseline justify-between">
              <div>
                <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {formatLocal(displayEffectiveLocal, property.currency)}
                </span>
                <span className="text-xs text-slate-500 ml-1">{unitSuffix}</span>
              </div>
              <span className="font-mono text-sm font-medium text-[#2563EB] tabular-nums">
                ~{formatInr(displayEffectiveInr)}
              </span>
            </div>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600">Base rent ({billingCycle})</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {formatLocal(displayBaseRent, property.currency)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600">Utility bills</dt>
                <dd className="font-mono tabular-nums text-right">
                  {property.billsIncluded ? (
                    <span className="text-emerald-700 font-medium font-sans text-xs">Included in rent</span>
                  ) : property.estimatedMonthlyUtilities > 0 ? (
                    <span className="text-slate-900">+{formatLocal(displayUtilities, property.currency)} {unitSuffix}</span>
                  ) : (
                    <span className="text-amber-700 font-semibold font-sans text-xs">Excluded · Not disclosed</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600">Security deposit</dt>
                <dd className="font-mono tabular-nums text-right">
                  {!cost.depositDisclosed ? (
                    <span className="text-amber-700 font-semibold font-sans text-xs">Not disclosed</span>
                  ) : cost.depositLocal === 0 ? (
                    <span className="text-emerald-700 font-medium font-sans text-xs">Zero deposit</span>
                  ) : (
                    <span className="text-slate-900">{formatLocal(cost.depositLocal, property.currency)} ({property.depositWeeks} wks)</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600">Additional / booking fee</dt>
                <dd className="font-mono tabular-nums text-right">
                  {!cost.bookingFeeDisclosed ? (
                    <span className="text-amber-700 font-semibold font-sans text-xs">Not disclosed</span>
                  ) : cost.bookingFeeLocal === 0 ? (
                    <span className="text-slate-900">None</span>
                  ) : (
                    <span className="text-slate-900">{formatLocal(cost.bookingFeeLocal, property.currency)}</span>
                  )}
                </dd>
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-between gap-2 font-semibold">
                <dt className="text-slate-900">Est. full contract ({activeRoom.contractWeeks} wks)</dt>
                <dd className="text-right font-mono tabular-nums text-slate-900">
                  <div>{formatLocal(cost.allInContractLocal, property.currency)}</div>
                  <div className="text-xs font-medium text-[#2563EB]">~{formatInrCompact(cost.allInContractInr)} INR</div>
                </dd>
              </div>
            </dl>

            {cost.hasMissingCosts && (
              <p className="mt-4 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
                Total excludes {cost.missingCosts.length} undisclosed cost item{cost.missingCosts.length === 1 ? '' : 's'} flagged on this page.
              </p>
            )}

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowBookingModal(true)}
                className="w-full px-5 py-3 text-sm font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
              >
                Request Booking
              </button>
              <button
                type="button"
                onClick={() => openEnquiry(property, activeRoom.label)}
                className="w-full px-5 py-2.5 text-sm font-medium border border-slate-200 bg-white text-[#2563EB] rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Enquire &amp; confirm exact cost
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-3 text-center leading-relaxed">
              Availability {formatRelativeConfirmed(property.lastConfirmedDate).toLowerCase()} · {formatDateShort(property.lastConfirmedDate)}
            </p>
          </aside>
        </div>

        {showBookingModal && (
          <RequestBookingModal
            property={property}
            room={activeRoom}
            user={user}
            signingIn={signingIn}
            onSignIn={onSignIn}
            onClose={() => setShowBookingModal(false)}
            onSubmit={onSubmitBooking}
            onOpenBooking={(b) => {
              setShowBookingModal(false);
              onSelectBooking(b.id);
              onChangeScreen('booking_detail');
            }}
          />
        )}
      </div>
    );
  }

  // SCREEN 5: ENQUIRY
  if (screen === 'enquiry') {
    const property = selectedProperty || properties[0];
    if (!property) {
      return (
        <div className="max-w-2xl mx-auto px-4 py-12">
          <EmptyState
            title="Choose a residence first"
            description="Open any property from Search to start an enquiry."
            actionLabel="Browse residences"
            onAction={() => onChangeScreen('search')}
          />
        </div>
      );
    }

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <button
          onClick={() => onChangeScreen('details')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to {property.title}</span>
        </button>

        {enqSuccess ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8">
            <h1 className="font-display text-2xl font-semibold text-slate-900">Enquiry submitted</h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Your enquiry for <span className="font-medium text-slate-900">{property.title}</span> ({chosenRoomLabel || ROOM_TYPE_LABELS[property.roomType]}) has been recorded. Track replies in your Student Dashboard.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <button
                onClick={() => {
                  setEnqSuccess(false);
                  onChangeScreen('dashboard');
                }}
                className="px-5 py-2.5 text-sm font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                Open Student Dashboard
              </button>
              <button
                onClick={() => {
                  setEnqSuccess(false);
                  onChangeScreen('search');
                }}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
              >
                Browse more stays
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="pb-5 mb-6 border-b border-slate-100">
              <p className="text-xs text-slate-500">
                {property.city}, {property.country}
                <span className="mx-1.5" aria-hidden="true">·</span>
                {chosenRoomLabel || ROOM_TYPE_LABELS[property.roomType]}
                <span className="mx-1.5" aria-hidden="true">·</span>
                {formatLocal(property.weeklyRent, property.currency)}/wk
              </p>
              <h1 className="font-display text-2xl font-semibold text-slate-900 mt-1">
                Enquire for {property.title}
              </h1>
            </div>

            {!user && (
              <div className="mb-6 bg-[#2563EB]/8 border border-[#2563EB]/20 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm text-slate-800">
                  Sign in with Google to submit and track your enquiry.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
                >
                  {signingIn ? 'Signing in...' : 'Sign in'}
                </button>
              </div>
            )}

            <form onSubmit={handleEnquirySubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Full name</label>
                  <input required type="text" value={enqForm.studentName} onChange={(e) => setEnqForm({ ...enqForm, studentName: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#2563EB]" placeholder="e.g. Aarav Kulkarni" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Email address</label>
                  <input required type="email" value={enqForm.studentEmail} onChange={(e) => setEnqForm({ ...enqForm, studentEmail: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#2563EB]" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">WhatsApp / Phone</label>
                  <input required type="tel" value={enqForm.studentPhone} onChange={(e) => setEnqForm({ ...enqForm, studentPhone: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#2563EB]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">University</label>
                  <input required type="text" value={enqForm.university} onChange={(e) => setEnqForm({ ...enqForm, university: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#2563EB]" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Intake term</label>
                  <select value={enqForm.intakeTerm} onChange={(e) => setEnqForm({ ...enqForm, intakeTerm: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 bg-white focus:outline-none focus:border-[#2563EB]">
                    {INTAKE_TERMS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Visa status</label>
                  <select value={enqForm.visaStatus} onChange={(e) => setEnqForm({ ...enqForm, visaStatus: e.target.value as VisaStatus })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 bg-white focus:outline-none focus:border-[#2563EB]">
                    <option value="planning">Planning / offer received</option>
                    <option value="applied">Visa applied</option>
                    <option value="approved">Visa approved</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Weekly budget ({property.currency})</label>
                  <input required type="number" min={50} max={3000} value={enqForm.budgetWeekly} onChange={(e) => setEnqForm({ ...enqForm, budgetWeekly: Number(e.target.value) })} className="w-full text-sm font-mono tabular-nums border border-slate-200 rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#2563EB]" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Questions about undisclosed fees or live room availability</label>
                <textarea rows={4} maxLength={1000} value={enqForm.message} onChange={(e) => setEnqForm({ ...enqForm, message: e.target.value })} placeholder="Ask the provider to confirm any missing deposit/utility costs or current room count." className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#2563EB]" />
              </div>

              {enqError && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                  {enqError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => onChangeScreen('details')} className="px-4 py-2.5 text-sm font-medium text-slate-600">Cancel</button>
                <button type="submit" disabled={enqSubmitting || !user} className="px-6 py-2.5 text-sm font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap">
                  {enqSubmitting ? 'Submitting...' : 'Send Enquiry'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const studentSidebarItems = [
    { id: 'dashboard' as StudentScreen, label: 'Dashboard', count: enquiries.length },
    { id: 'bookings' as StudentScreen, label: 'My Bookings', count: bookings.length },
    { id: 'saved' as StudentScreen, label: 'Saved Properties', count: savedProperties.length },
    { id: 'compare' as StudentScreen, label: 'Compare', count: comparedProperties.length },
    { id: 'support' as StudentScreen, label: 'Help & Support', count: tickets.length },
    { id: 'reviews' as StudentScreen, label: 'My Reviews', count: studentReviews.length },
    { id: 'notifications' as StudentScreen, label: 'Notifications', count: unreadNotifCount || undefined },
    { id: 'details' as StudentScreen, label: 'Details' },
    { id: 'enquiry' as StudentScreen, label: 'Enquiry' },
  ];

  // SCREEN 6A: SAVED PROPERTIES (V5)
  if (screen === 'saved') {
    return (
      <PortalLayout
        portalTitle="Student Workspace"
        portalSubtitle="Saved stays, comparison & enquiries"
        items={studentSidebarItems}
        activeId="saved"
        onSelect={onChangeScreen}
        breadcrumbCurrent="Saved Properties"
        headerAction={
          <button
            onClick={() => onChangeScreen('search')}
            className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            Find Accommodation
          </button>
        }
      >
        <SavedPropertiesView
          properties={savedProperties}
          compareIds={uniqueCompareIds}
          compareLimitReached={compareLimitReached}
          isAuthenticated={Boolean(user && profile)}
          onOpenListing={(p) => {
            onSelectProperty(p);
            onChangeScreen('details');
          }}
          onRemoveSaved={onToggleSave}
          onToggleCompare={onToggleCompare}
          onOpenCompare={() => onChangeScreen('compare')}
          onBrowse={() => onChangeScreen('search')}
        />
      </PortalLayout>
    );
  }

  // SCREEN 6B: PROPERTY COMPARISON (V5 — max 3, neutral, 14 fields, mobile cards)
  if (screen === 'compare') {
    return (
      <PortalLayout
        portalTitle="Student Workspace"
        portalSubtitle="Saved stays, comparison & enquiries"
        items={studentSidebarItems}
        activeId="compare"
        onSelect={onChangeScreen}
        breadcrumbCurrent="Property Comparison"
        headerAction={
          <button
            onClick={() => onChangeScreen('saved')}
            className="px-4 py-2 text-xs font-semibold border border-slate-200 bg-white text-[#2563EB] rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Saved ({savedProperties.length})
          </button>
        }
      >
        <PropertyComparisonView
          properties={comparedProperties}
          savedIds={uniqueSavedIds}
          onRemoveCompare={onToggleCompare}
          onClearCompare={onClearCompare}
          onToggleSave={onToggleSave}
          onOpenListing={(p) => {
            onSelectProperty(p);
            onChangeScreen('details');
          }}
          onBrowse={() => onChangeScreen('search')}
        />
      </PortalLayout>
    );
  }

  // SCREEN 6C: MY BOOKINGS (V6)
  if (screen === 'bookings') {
    return (
      <PortalLayout
        portalTitle="Student Workspace"
        portalSubtitle="Saved stays, comparison, bookings & support"
        items={studentSidebarItems}
        activeId="bookings"
        onSelect={onChangeScreen}
        breadcrumbCurrent="My Bookings"
      >
        <StudentBookingsView
          bookings={bookings}
          user={user}
          signingIn={signingIn}
          onSignIn={onSignIn}
          onOpenBooking={(b) => {
            onSelectBooking(b.id);
            onChangeScreen('booking_detail');
          }}
          onBrowse={() => onChangeScreen('search')}
        />
      </PortalLayout>
    );
  }

  // SCREEN 6D: BOOKING DETAIL (V6)
  if (screen === 'booking_detail') {
    const activeBooking = bookings.find((b) => b.id === selectedBookingId) || bookings[0] || null;
    return (
      <PortalLayout
        portalTitle="Student Workspace"
        portalSubtitle="Saved stays, comparison, bookings & support"
        items={studentSidebarItems}
        activeId="bookings"
        onSelect={onChangeScreen}
        breadcrumbCurrent={activeBooking ? activeBooking.referenceId : 'Booking Detail'}
      >
        {activeBooking ? (
          <BookingDetailView
            booking={activeBooking}
            role="student"
            property={properties.find((p) => p.id === activeBooking.propertyId)}
            onBack={() => onChangeScreen('bookings')}
            onTransition={onTransitionBooking}
            onOpenSupport={(b) => {
              onOpenSupportForBooking(b.id);
              onChangeScreen('support');
            }}
            onOpenReview={() => onChangeScreen('reviews')}
          />
        ) : (
          <EmptyState
            title="No booking selected"
            description="Choose a booking request from My Bookings to inspect its status history and offer terms."
            actionLabel="Open My Bookings"
            onAction={() => onChangeScreen('bookings')}
          />
        )}
      </PortalLayout>
    );
  }

  // SCREEN 6E: HELP & SUPPORT (V7)
  if (screen === 'support') {
    return (
      <PortalLayout
        portalTitle="Student Workspace"
        portalSubtitle="Saved stays, comparison, bookings & support"
        items={studentSidebarItems}
        activeId="support"
        onSelect={onChangeScreen}
        breadcrumbCurrent="Help & Support"
      >
        <StudentSupportView
          bookings={bookings}
          tickets={tickets}
          preselectedBookingId={supportBookingId}
          user={user}
          signingIn={signingIn}
          onSignIn={onSignIn}
          onCreateTicket={onCreateTicket}
          onReplyTicket={onReplyTicket}
        />
      </PortalLayout>
    );
  }

  // SCREEN 6F: MY REVIEWS (V8)
  if (screen === 'reviews') {
    return (
      <PortalLayout
        portalTitle="Student Workspace"
        portalSubtitle="Saved stays, comparison, bookings & support"
        items={studentSidebarItems}
        activeId="reviews"
        onSelect={onChangeScreen}
        breadcrumbCurrent="My Reviews"
      >
        <StudentReviewsView
          bookings={bookings}
          reviews={studentReviews}
          user={user}
          signingIn={signingIn}
          onSignIn={onSignIn}
          onSubmitReview={onSubmitReview}
        />
      </PortalLayout>
    );
  }

  // SCREEN 6G: NOTIFICATIONS (V9)
  if (screen === 'notifications') {
    return (
      <PortalLayout
        portalTitle="Student Workspace"
        portalSubtitle="Saved stays, comparison, bookings & support"
        items={studentSidebarItems}
        activeId="notifications"
        onSelect={onChangeScreen}
        breadcrumbCurrent="Notifications"
      >
        <NotificationCentreView
          notifications={notifications}
          preferences={notifPrefs}
          onChangePreferences={onChangeNotifPrefs}
          onMarkRead={onMarkNotifRead}
          onMarkAllRead={onMarkAllNotifRead}
          onOpenRecord={onOpenNotifRecord}
          onTriggerDemo={onTriggerDemoNotif}
        />
      </PortalLayout>
    );
  }

  // SCREEN 6: STUDENT DASHBOARD
  return (
    <PortalLayout
      portalTitle="Student Workspace"
      portalSubtitle="Saved stays, comparison & enquiries"
      items={studentSidebarItems}
      activeId="dashboard"
      onSelect={onChangeScreen}
      breadcrumbCurrent="Dashboard"
      headerAction={
        <button
          onClick={() => onChangeScreen('search')}
          className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
        >
          Find Accommodation
        </button>
      }
    >
      <div className="space-y-8">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onChangeScreen('saved')}
            className="text-left focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-xl"
          >
            <KpiBlock
              label="Saved Properties"
              value={savedProperties.length}
              hint={user && profile ? 'Synced to account' : 'Saved locally (browser)'}
            />
          </button>
          <button
            type="button"
            onClick={() => onChangeScreen('compare')}
            className="text-left focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-xl"
          >
            <KpiBlock
              label="In Comparison"
              value={`${comparedProperties.length} / ${MAX_COMPARE_PROPERTIES}`}
              hint="Click to open comparison"
            />
          </button>
          <KpiBlock label="Submitted Enquiries" value={enquiries.length} />
        </div>

        {/* V5 Quick Access Cards for Saved Properties & Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1E293B]">Saved Properties</h2>
              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                {savedProperties.length === 0
                  ? 'No properties saved yet. Bookmark listings from Search or Details to track availability.'
                  : `${savedProperties.length} saved listing${savedProperties.length === 1 ? '' : 's'} ready to review or send to comparison.`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onChangeScreen('saved')}
                className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                Open Saved Properties
              </button>
              <button
                type="button"
                onClick={() => onChangeScreen('search')}
                className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
              >
                Browse listings
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1E293B]">Property Comparison</h2>
              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                {comparedProperties.length === 0
                  ? `Select up to ${MAX_COMPARE_PROPERTIES} properties to compare rent, deposits, bills, policies, and verification side by side.`
                  : `${comparedProperties.length} of ${MAX_COMPARE_PROPERTIES} properties selected. Differences are highlighted without automatic ranking.`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onChangeScreen('compare')}
                className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                Open Comparison ({comparedProperties.length}/{MAX_COMPARE_PROPERTIES})
              </button>
              {comparedProperties.length > 0 && (
                <button
                  type="button"
                  onClick={onClearCompare}
                  className="text-xs font-medium text-[#64748B] hover:text-[#DC2626] whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {/* V3: My Enquiries with Progress Timeline & Status History */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#1E293B]">My Enquiries</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Track each enquiry from submission through provider review and response.
              </p>
            </div>
          </div>

          <EnquiryHonestyNotice mode="student" />

          {!user ? (
            <SignInPromptCard
              title="Sign in to track your enquiries"
              description="View your submitted accommodation enquiries, status timelines, and recorded provider notes once signed in with Google."
              onSignIn={onSignIn}
              signingIn={signingIn}
            />
          ) : enquiries.length === 0 ? (
            <EmptyState
              title="No enquiries submitted yet"
              description="Open any residence details page to submit an enquiry about costs or room availability."
              actionLabel="Search listings"
              onAction={() => onChangeScreen('search')}
            />
          ) : (
            <div className="space-y-4">
              {[...enquiries]
                .sort((a, b) => (b.lastUpdatedDate || b.submittedDate).localeCompare(a.lastUpdatedDate || a.submittedDate))
                .map((enq) => {
                  const isExpanded = expandedEnquiryId === enq.id;
                  return (
                    <article
                      key={enq.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-semibold text-[#1E293B]">
                              {enq.propertyTitle}
                            </h3>
                            <EnquiryStatusBadge status={enq.status} />
                          </div>
                          <p className="text-xs text-[#64748B] mt-1">
                            {enq.propertyCity}
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            {enq.roomLabel || 'Room not specified'}
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            Intake {enq.intakeTerm}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setExpandedEnquiryId(isExpanded ? null : enq.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 text-[#2563EB] bg-white rounded-lg hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
                        >
                          <span>{isExpanded ? 'Hide Details' : 'View Details'}</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100 text-xs">
                        <div>
                          <p className="text-[#64748B]">Submitted</p>
                          <p className="font-mono font-medium text-[#1E293B] tabular-nums mt-0.5">
                            {formatDateTime(enq.submittedDate)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Latest update</p>
                          <p className="font-mono font-medium text-[#1E293B] tabular-nums mt-0.5">
                            {formatDateTime(enq.lastUpdatedDate)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Your budget</p>
                          <p className="font-mono font-medium text-[#1E293B] tabular-nums mt-0.5">
                            {formatLocal(enq.budgetWeekly, enq.currency)}/wk
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Provider viewed</p>
                          <p className="font-mono font-medium text-[#1E293B] tabular-nums mt-0.5">
                            {enq.viewedAt ? formatDateTime(enq.viewedAt) : 'Not yet opened'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4">
                        <EnquiryTimeline status={enq.status} statusHistory={enq.statusHistory} compact={!isExpanded} />
                      </div>

                      {isExpanded && (
                        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5">
                            <p className="text-[11px] font-semibold text-[#64748B] mb-1">Your submitted requirements</p>
                            <p className="text-xs text-[#1E293B]">
                              University: <span className="font-medium">{enq.university || 'Not provided'}</span>
                            </p>
                            <p className="text-xs text-[#1E293B] mt-1 capitalize">
                              Visa status: <span className="font-medium">{enq.visaStatus}</span>
                            </p>
                            {enq.message && (
                              <p className="text-xs text-[#1E293B] mt-2 leading-relaxed">{enq.message}</p>
                            )}
                          </div>
                          <div className={`border rounded-lg p-3.5 ${enq.providerNote ? 'bg-[#10B981]/5 border-[#10B981]/20' : 'bg-[#F8FAFC] border-slate-200'}`}>
                            <p className={`text-[11px] font-semibold mb-1 ${enq.providerNote ? 'text-[#047857]' : 'text-[#64748B]'}`}>
                              Provider response note
                            </p>
                            <p className="text-xs text-[#1E293B] leading-relaxed">
                              {enq.providerNote
                                ? enq.providerNote
                                : 'No provider response has been recorded yet.'}
                            </p>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
            </div>
          )}
        </div>

        {user && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl">
            <h2 className="font-display text-base font-semibold text-slate-900">Study relocation preferences</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Display name</label>
                <input type="text" value={prefName} onChange={(e) => setPrefName(e.target.value)} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Target city</label>
                <select value={prefCity} onChange={(e) => setPrefCity(e.target.value)} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:border-[#2563EB]">
                  {cities.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Intake</label>
                <select value={prefIntake} onChange={(e) => setPrefIntake(e.target.value)} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:border-[#2563EB]">
                  {INTAKE_TERMS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <button
                onClick={async () => {
                  await onUpdatePreferences({ displayName: prefName, targetCity: prefCity, intakeTerm: prefIntake });
                  setPrefSaved(true);
                  setTimeout(() => setPrefSaved(false), 2500);
                }}
                className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                Save Preferences
              </button>
              {prefSaved && <span className="text-xs font-medium text-emerald-700">Saved</span>}
            </div>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
