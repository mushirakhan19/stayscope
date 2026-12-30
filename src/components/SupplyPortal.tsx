import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, Clock, Minus, Plus, X } from 'lucide-react';
import { INTAKE_TERMS } from '../data/catalog';
import {
  deriveAvailabilityStatus,
  deriveRoomStatus,
  formatDateShort,
  formatLocal,
  formatRelativeConfirmed,
  isListingStale,
  weeklyToMonthly,
} from '../lib/currency';
import {
  EnquiryHonestyNotice,
  EnquiryStatusBadge,
  EnquiryTimeline,
  formatDateTime,
} from './EnquiryTimeline';
import { EmptyState, KpiBlock, PortalLayout, SignInPromptCard, StatusText, WhyRedPopover } from './PortalLayout';
import {
  SupplyVerificationSection,
  type VerificationSubmitPayload,
} from './SupplyVerificationSection';
import { BookingDetailView, SupplyBookingsView } from './BookingsModule';
import { SupplySupportView } from './SupportModule';
import { SupplyReviewsView } from './ReviewsModule';
import { SupplyAnalyticsView } from './AnalyticsModule';
import { NotificationCentreView, type DemoNotificationScenario } from './NotificationsModule';
import { AvailabilityCalendarView } from './AvailabilityCalendar';
import {
  AVAILABILITY_LABELS,
  ENQUIRY_STATUS_LABELS,
  ROOM_AVAILABILITY_LABELS,
  ROOM_TYPE_LABELS,
  type AnalyticsEventRecord,
  type AppNotification,
  type AvailabilityHistoryEntry,
  type AvailabilityStatus,
  type BookingOffer,
  type BookingRequest,
  type BookingStatus,
  type CurrencyCode,
  type EnquiryStatus,
  type MaintenanceBlock,
  type NotificationPreferences,
  type PartnerApplication,
  type PropertyListing,
  type PropertyReview,
  type PropertyVerification,
  type RoomAvailabilityStatus,
  type RoomCategory,
  type RoomInventory,
  type StudentEnquiry,
  type SupplyScreen,
  type SupportTicket,
  type SupportTicketStatus,
} from '../types/stayscope';

interface QuickRoomDraft {
  id: string;
  label: string;
  availableUnits: number;
  totalUnits: number;
  weeklyRent: number;
  roomStatus: RoomAvailabilityStatus;
}

interface QuickPropDraft {
  intakeLabel: string;
  availabilityStatus: AvailabilityStatus;
  rooms: Record<string, QuickRoomDraft>;
  singleUnits: number;
  singleRent: number;
}

export interface QuickInventorySavePayload {
  propertyId: string;
  isDemoSeed: boolean;
  availableUnits: number;
  totalUnits: number;
  weeklyRent: number;
  intakeLabel: string;
  availabilityStatus: AvailabilityStatus;
  lastConfirmedDate: string;
  rooms: {
    id: string;
    availableUnits: number;
    weeklyRent: number;
    roomStatus: RoomAvailabilityStatus;
  }[];
}

export interface AddRoomPayload {
  property: PropertyListing;
  label: string;
  roomType: RoomCategory;
  sizeSqm: number;
  weeklyRent: number;
  availableUnits: number;
  totalUnits: number;
  contractWeeks: number;
  floorBand: string;
  intakeLabel: string;
  roomStatus: RoomAvailabilityStatus;
}

export interface CostClaritySavePayload {
  property: PropertyListing;
  depositDisclosed: boolean;
  depositWeeks: number;
  bookingFeeDisclosed: boolean;
  bookingFee: number;
  additionalFeesNote: string;
  missingCosts: string[];
}

interface SupplyPortalProps {
  screen: SupplyScreen;
  onChangeScreen: (s: SupplyScreen) => void;
  user: { uid: string; displayName: string | null; email: string | null } | null;
  isAdmin: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  myPartner: PartnerApplication | null;
  inventoryProperties: PropertyListing[];
  verifiableProperties: PropertyListing[];
  verifications: PropertyVerification[];
  supplyEnquiries: StudentEnquiry[];
  onRegisterPartner: (payload: {
    partnerType: 'supply';
    organizationName: string;
    contactName: string;
    contactEmail: string;
    phone: string;
    city: string;
    country: string;
    website: string;
    portfolioSize: string;
  }) => Promise<void>;
  onCreateProperty: (
    payload: Omit<PropertyListing, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt' | 'isDemoSeed' | 'rooms'>
  ) => Promise<void>;
  onQuickSaveInventory: (payload: QuickInventorySavePayload) => Promise<void>;
  onAddRoom: (payload: AddRoomPayload) => Promise<void>;
  onUpdateCostClarity: (payload: CostClaritySavePayload) => Promise<void>;
  onSubmitVerification: (payload: VerificationSubmitPayload) => Promise<void>;
  onOpenEnquiry: (enquiry: StudentEnquiry) => Promise<void>;
  onUpdateEnquiry: (enquiry: StudentEnquiry, status: EnquiryStatus, note: string) => Promise<void>;
  onInspectAsStudent: (property: PropertyListing) => void;
  // V6–V10
  ownerBookings: BookingRequest[];
  onTransitionBooking: (params: {
    booking: BookingRequest;
    nextStatus: BookingStatus;
    reason: string;
    offer?: BookingOffer;
    confirmationReference?: string;
    inventoryChecked?: boolean;
    stayCompleted?: boolean;
  }) => Promise<void>;
  ownerTickets: SupportTicket[];
  onReplyTicket: (params: {
    ticket: SupportTicket;
    body: string;
    nextStatus?: SupportTicketStatus;
    assignedTo?: string;
    routedToProvider?: boolean;
    resolutionSummary?: string;
  }) => Promise<void>;
  ownerReviews: PropertyReview[];
  onRespondReview: (review: PropertyReview, response: string) => Promise<void>;
  onReportReview: (review: PropertyReview, reason: string) => Promise<void>;
  ownerEvents: AnalyticsEventRecord[];
  notifications: AppNotification[];
  notifPrefs: NotificationPreferences;
  onChangeNotifPrefs: (next: NotificationPreferences) => void;
  onMarkNotifRead: (id: string) => void;
  onMarkAllNotifRead: () => void;
  onOpenNotifRecord: (n: AppNotification) => void;
  onTriggerDemoNotif?: (scenario: DemoNotificationScenario) => void;
  // V11 Availability Calendar
  maintenanceBlocks: MaintenanceBlock[];
  availabilityHistory: AvailabilityHistoryEntry[];
  onSaveRoomAvailability: (payload: {
    property: PropertyListing;
    roomLabel: string;
    roomId?: string;
    dateRangeLabel: string;
    previousAvailable: number;
    newAvailable: number;
    totalInventory: number;
    reason: string;
    changeType: 'manual_update' | 'bulk_update';
  }) => Promise<void>;
  onSaveMaintenanceBlock: (payload: {
    existingId?: string;
    property: PropertyListing;
    roomLabel: string;
    roomId?: string;
    unitsBlocked: number;
    startDate: string;
    endDate: string;
    reason: string;
    internalNotes?: string;
  }) => Promise<void>;
  onDeleteMaintenanceBlock: (block: MaintenanceBlock) => Promise<void>;
}

export function SupplyPortal({
  screen,
  onChangeScreen,
  user,
  isAdmin,
  signingIn,
  onSignIn,
  myPartner,
  inventoryProperties,
  verifiableProperties,
  verifications,
  supplyEnquiries,
  onRegisterPartner,
  onCreateProperty,
  onQuickSaveInventory,
  onAddRoom,
  onUpdateCostClarity,
  onSubmitVerification,
  onOpenEnquiry,
  onUpdateEnquiry,
  onInspectAsStudent,
  ownerBookings,
  onTransitionBooking,
  ownerTickets,
  onReplyTicket,
  ownerReviews,
  onRespondReview,
  onReportReview,
  ownerEvents,
  notifications,
  notifPrefs,
  onChangeNotifPrefs,
  onMarkNotifRead,
  onMarkAllNotifRead,
  onOpenNotifRecord,
  onTriggerDemoNotif,
  maintenanceBlocks,
  availabilityHistory,
  onSaveRoomAvailability,
  onSaveMaintenanceBlock,
  onDeleteMaintenanceBlock,
}: SupplyPortalProps) {
  const [staleOnly, setStaleOnly] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, QuickPropDraft>>({});
  const [savingPropId, setSavingPropId] = useState<string | null>(null);
  const [justSavedId, setJustSavedId] = useState<string | null>(null);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);

  const [regForm, setRegForm] = useState({
    organizationName: '',
    contactName: user?.displayName || '',
    contactEmail: user?.email || '',
    phone: '',
    city: 'London',
    country: 'United Kingdom',
    website: '',
    portfolioSize: '50–200 beds',
  });
  const [regBusy, setRegBusy] = useState(false);
  const [regMessage, setRegMessage] = useState<string | null>(null);

  const [showAddProp, setShowAddProp] = useState(false);
  const [propForm, setPropForm] = useState({
    providerName: myPartner?.organizationName || '',
    title: '',
    city: 'London',
    country: 'United Kingdom',
    neighborhood: '',
    nearestUniversity: '',
    walkMinutes: 10,
    roomType: 'ensuite' as PropertyListing['roomType'],
    currency: 'GBP' as CurrencyCode,
    weeklyRent: 240,
    depositWeeks: 2,
    depositDisclosed: true,
    bookingFee: 0,
    bookingFeeDisclosed: true,
    additionalFeesNote: 'Zero booking fee.',
    missingCostsText: '',
    billsIncluded: true,
    estimatedMonthlyUtilities: 0,
    cancellationPolicy: 'Free cancellation within 14 days of booking and full refund upon official visa refusal.',
    visaRefundPolicy: true,
    guarantorRequired: false,
    installmentsAllowed: true,
    availableUnits: 8,
    totalUnits: 40,
    availabilityStatus: 'available' as AvailabilityStatus,
    intakeLabel: 'Sep 2026',
    contractWeeks: 44,
    commissionPct: 4,
    imageUrl: '/src/assets/images/prop_manchester_ensuite_1798626210883.jpg',
    summary: '',
    amenitiesText: 'All bills included, Study lounge, High-speed Wi-Fi, Bike storage',
  });
  const [propBusy, setPropBusy] = useState(false);
  const [propNotice, setPropNotice] = useState<string | null>(null);

  type EnquiryTab = 'all' | 'new' | 'in_progress' | 'replied' | 'closed';
  const [enquiryTab, setEnquiryTab] = useState<EnquiryTab>('all');
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<string | null>(null);
  const [statusDraft, setStatusDraft] = useState<EnquiryStatus>('viewed');
  const [noteDraft, setNoteDraft] = useState('');
  const [enqSaving, setEnqSaving] = useState(false);
  const [enqNotice, setEnqNotice] = useState<string | null>(null);

  // Supply Partner bonus tools: inline Add Room Type & Edit Cost Disclosures
  const [addRoomPropId, setAddRoomPropId] = useState<string | null>(null);
  const [newRoomForm, setNewRoomForm] = useState({
    label: '',
    roomType: 'ensuite' as RoomCategory,
    sizeSqm: 16,
    weeklyRent: 240,
    availableUnits: 4,
    totalUnits: 10,
    contractWeeks: 44,
    floorBand: 'Floors 2–5',
    intakeLabel: 'Sep 2026',
    roomStatus: 'available' as RoomAvailabilityStatus,
  });
  const [addingRoom, setAddingRoom] = useState(false);

  const [costEditPropId, setCostEditPropId] = useState<string | null>(null);
  const [costForm, setCostForm] = useState({
    depositDisclosed: true,
    depositWeeks: 2,
    bookingFeeDisclosed: true,
    bookingFee: 0,
    additionalFeesNote: '',
    missingCostsText: '',
  });
  const [savingCost, setSavingCost] = useState(false);

  const staleProperties = useMemo(
    () => inventoryProperties.filter((p) => isListingStale(p.lastConfirmedDate)),
    [inventoryProperties]
  );

  const visibleInventory = useMemo(
    () => (staleOnly ? staleProperties : inventoryProperties),
    [staleOnly, staleProperties, inventoryProperties]
  );

  const getDraft = (p: PropertyListing): QuickPropDraft => {
    if (drafts[p.id]) return drafts[p.id];
    const roomMap: Record<string, QuickRoomDraft> = {};
    const rooms: RoomInventory[] = p.rooms || [];
    for (const r of rooms) {
      roomMap[r.id] = {
        id: r.id,
        label: r.label,
        availableUnits: r.availableUnits,
        totalUnits: r.totalUnits,
        weeklyRent: r.weeklyRent,
        roomStatus: deriveRoomStatus(r.availableUnits, r.roomStatus),
      };
    }
    return {
      intakeLabel: p.intakeLabel,
      availabilityStatus: deriveAvailabilityStatus(p),
      rooms: roomMap,
      singleUnits: p.availableUnits,
      singleRent: p.weeklyRent,
    };
  };

  const updateDraft = (p: PropertyListing, updater: (prev: QuickPropDraft) => QuickPropDraft) => {
    setDrafts((curr) => ({ ...curr, [p.id]: updater(getDraft(p)) }));
  };

  const clearDraft = (propertyId: string) => {
    setDrafts((curr) => {
      const next = { ...curr };
      delete next[propertyId];
      return next;
    });
  };

  const handleSavePropertyInventory = async (p: PropertyListing, markAvailableNow?: boolean) => {
    const draft = getDraft(p);
    const roomEntries = Object.values(draft.rooms);
    const nowIso = new Date().toISOString();

    const nextAvailable =
      roomEntries.length > 0
        ? roomEntries.reduce((sum, r) => sum + Math.max(0, r.availableUnits), 0)
        : Math.max(0, draft.singleUnits);
    const nextTotal =
      roomEntries.length > 0
        ? Math.max(p.totalUnits, roomEntries.reduce((sum, r) => sum + r.totalUnits, 0), nextAvailable)
        : Math.max(p.totalUnits, nextAvailable);
    const nextMinRent =
      roomEntries.length > 0
        ? Math.min(...roomEntries.map((r) => Math.max(50, r.weeklyRent)))
        : Math.max(50, draft.singleRent);

    const nextStatus: AvailabilityStatus = markAvailableNow
      ? nextAvailable <= 0
        ? 'unconfirmed'
        : nextAvailable <= 5
          ? 'limited'
          : 'available'
      : draft.availabilityStatus;

    setSavingPropId(p.id);
    try {
      await onQuickSaveInventory({
        propertyId: p.id,
        isDemoSeed: Boolean(p.isDemoSeed),
        availableUnits: nextAvailable,
        totalUnits: nextTotal,
        weeklyRent: nextMinRent,
        intakeLabel: draft.intakeLabel,
        availabilityStatus: nextStatus,
        lastConfirmedDate: nowIso,
        rooms: roomEntries.map((r) => ({
          id: r.id,
          availableUnits: Math.max(0, r.availableUnits),
          weeklyRent: Math.max(50, r.weeklyRent),
          roomStatus: r.availableUnits <= 0 ? 'sold_out' : r.roomStatus,
        })),
      });
      clearDraft(p.id);
      setJustSavedId(p.id);
      setTimeout(() => setJustSavedId((curr) => (curr === p.id ? null : curr)), 2500);
    } finally {
      setSavingPropId(null);
    }
  };

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const navItems: { id: SupplyScreen; label: string; count?: number }[] = [
    { id: 'inventory', label: 'Quick Inventory', count: staleProperties.length > 0 ? staleProperties.length : undefined },
    { id: 'calendar', label: 'Availability Calendar', count: maintenanceBlocks.length > 0 ? maintenanceBlocks.length : undefined },
    { id: 'verification', label: 'Property Verification', count: verifications.length > 0 ? verifications.length : undefined },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'properties', label: 'Properties', count: inventoryProperties.length },
    { id: 'enquiries', label: 'Enquiries', count: supplyEnquiries.length },
    { id: 'bookings', label: 'Booking Requests', count: ownerBookings.length },
    { id: 'support', label: 'Support Requests', count: ownerTickets.length },
    { id: 'reviews', label: 'Reviews & Feedback', count: ownerReviews.filter((r) => r.status === 'published').length || undefined },
    { id: 'analytics', label: 'Analytics' },
    { id: 'notifications', label: 'Notifications', count: unreadNotifCount || undefined },
    { id: 'registration', label: 'Registration' },
  ];

  const totalBeds = inventoryProperties.reduce((a, p) => a + p.totalUnits, 0);
  const availableBeds = inventoryProperties.reduce((a, p) => a + p.availableUnits, 0);
  const occupancyPct = totalBeds > 0 ? Math.round(((totalBeds - availableBeds) / totalBeds) * 100) : 0;
  const openEnquiries = supplyEnquiries.filter(
    (e) => e.status === 'submitted' || e.status === 'viewed' || e.status === 'follow_up_needed'
  ).length;

  const filteredSupplyEnquiries = useMemo(() => {
    return supplyEnquiries
      .filter((e) => {
        if (enquiryTab === 'new') return e.status === 'submitted';
        if (enquiryTab === 'in_progress') return e.status === 'viewed' || e.status === 'follow_up_needed';
        if (enquiryTab === 'replied') return e.status === 'replied';
        if (enquiryTab === 'closed') return e.status === 'closed';
        return true;
      })
      .sort((a, b) => (b.lastUpdatedDate || b.submittedDate).localeCompare(a.lastUpdatedDate || a.submittedDate));
  }, [supplyEnquiries, enquiryTab]);

  const activeEnquiry = useMemo(
    () => supplyEnquiries.find((e) => e.id === selectedEnquiryId) || null,
    [supplyEnquiries, selectedEnquiryId]
  );

  const handleOpenEnquiry = async (enq: StudentEnquiry) => {
    setSelectedEnquiryId(enq.id);
    setNoteDraft(enq.providerNote || '');
    setStatusDraft(enq.status === 'submitted' ? 'viewed' : enq.status);
    setEnqNotice(null);
    if (enq.status === 'submitted') {
      try {
        await onOpenEnquiry(enq);
      } catch {
        // Error surfaced by parent toast
      }
    }
  };

  const openCostEditor = (p: PropertyListing) => {
    if (costEditPropId === p.id) {
      setCostEditPropId(null);
      return;
    }
    setAddRoomPropId(null);
    setCostEditPropId(p.id);
    setCostForm({
      depositDisclosed: p.depositDisclosed !== false,
      depositWeeks: p.depositWeeks,
      bookingFeeDisclosed: p.bookingFeeDisclosed !== false,
      bookingFee: p.bookingFee,
      additionalFeesNote: p.additionalFeesNote || '',
      missingCostsText: (p.missingCosts || []).join(', '),
    });
  };

  const openAddRoomForm = (p: PropertyListing) => {
    if (addRoomPropId === p.id) {
      setAddRoomPropId(null);
      return;
    }
    setCostEditPropId(null);
    setAddRoomPropId(p.id);
    setNewRoomForm({
      label: '',
      roomType: p.roomType,
      sizeSqm: p.roomType === 'studio' ? 21 : 15,
      weeklyRent: p.weeklyRent,
      availableUnits: 4,
      totalUnits: 12,
      contractWeeks: p.contractWeeks,
      floorBand: 'Floors 2–5',
      intakeLabel: p.intakeLabel,
      roomStatus: 'available',
    });
  };

  const currentLabel = navItems.find((i) => i.id === screen)?.label || 'Quick Inventory';

  return (
    <PortalLayout
      portalTitle="Supply Partner"
      portalSubtitle="Quick inventory & listings"
      items={navItems}
      activeId={screen}
      onSelect={onChangeScreen}
      breadcrumbCurrent={currentLabel}
      headerAction={
        screen !== 'properties' ? (
          <button
            onClick={() => {
              onChangeScreen('properties');
              setShowAddProp(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Property</span>
          </button>
        ) : undefined
      }
    >
      {/* FEATURE 02: QUICK INVENTORY UPDATE (accessible directly to preview & update!) */}
      {screen === 'inventory' ? (
        <div className="space-y-6">
          {/* Stale Listings Alert Bar */}
          {staleProperties.length > 0 ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-amber-950">
                    {staleProperties.length} stale listing{staleProperties.length === 1 ? '' : 's'} need availability confirmation
                  </h3>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Listings not updated in 7+ days show a warning on student cards. Update quantities, rent, and status below without recreating the listing.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setStaleOnly((v) => !v)}
                className={`px-4 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
                  staleOnly
                    ? 'bg-amber-700 text-white border-amber-700'
                    : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                }`}
              >
                {staleOnly ? 'Showing stale only' : `Filter stale (${staleProperties.length})`}
              </button>
            </div>
          ) : (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex items-center gap-2.5 text-sm text-emerald-900">
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>All {inventoryProperties.length} properties have been confirmed within the last 7 days.</span>
            </div>
          )}

          {/* Filter toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                onClick={() => setStaleOnly(false)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  !staleOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All listings ({inventoryProperties.length})
              </button>
              <button
                onClick={() => setStaleOnly(true)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  staleOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Stale 7+ days ({staleProperties.length})
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Changes save directly to existing listings and immediately update student views.
            </p>
          </div>

          {visibleInventory.length === 0 ? (
            <EmptyState
              title="No stale listings left"
              description="Every listing in this view has been confirmed recently."
              actionLabel="Show all listings"
              onAction={() => setStaleOnly(false)}
            />
          ) : (
            <div className="space-y-6">
              {visibleInventory.map((p) => {
                const draft = getDraft(p);
                const isDirty = Boolean(drafts[p.id]);
                const stale = isListingStale(p.lastConfirmedDate);
                const roomList = Object.values(draft.rooms);
                const isSaving = savingPropId === p.id;
                const isJustSaved = justSavedId === p.id;

                return (
                  <div
                    key={p.id}
                    className={`bg-white border rounded-xl overflow-hidden ${
                      stale ? 'border-amber-300' : 'border-slate-200'
                    }`}
                  >
                    {/* Property Header Row */}
                    <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                            {p.title}
                          </h3>
                          <StatusText status={deriveAvailabilityStatus(p)} />
                          {stale && (
                            <WhyRedPopover
                              title="Why is this listing marked Stale?"
                              reason="Availability has not been confirmed in over 7 days, so students see an outdated warning on this listing card."
                              action="Click 'Confirm Today' or save any inventory update to refresh the timestamp."
                            >
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline">
                                · Stale
                                <AlertCircle className="w-3 h-3" />
                              </span>
                            </WhyRedPopover>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                          <span>{p.city}, {p.country}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`inline-flex items-center gap-1 font-mono tabular-nums ${stale ? 'text-amber-700 font-medium' : 'text-slate-600'}`}>
                            <Clock className="w-3 h-3" />
                            Updated {formatDateShort(p.lastConfirmedDate)} ({formatRelativeConfirmed(p.lastConfirmedDate)})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Listing availability status for ${p.title}`}
                          value={draft.availabilityStatus}
                          onChange={(e) =>
                            updateDraft(p, (prev) => ({
                              ...prev,
                              availabilityStatus: e.target.value as AvailabilityStatus,
                            }))
                          }
                          className="text-xs font-medium border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#2563EB]"
                        >
                          {(Object.keys(AVAILABILITY_LABELS) as AvailabilityStatus[]).map((st) => (
                            <option key={st} value={st}>{AVAILABILITY_LABELS[st]}</option>
                          ))}
                        </select>
                        <select
                          aria-label={`Intake term for ${p.title}`}
                          value={draft.intakeLabel}
                          onChange={(e) =>
                            updateDraft(p, (prev) => ({ ...prev, intakeLabel: e.target.value }))
                          }
                          className="text-xs border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#2563EB]"
                        >
                          {INTAKE_TERMS.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => onInspectAsStudent(p)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white rounded-lg hover:bg-slate-50 whitespace-nowrap"
                        >
                          Preview student view
                        </button>
                      </div>
                    </div>

                    {/* Multi-room Inline Table */}
                    {roomList.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 text-xs text-slate-500">
                              <th className="text-left font-medium px-5 py-2.5">Room type</th>
                              <th className="text-center font-medium px-4 py-2.5">Available qty</th>
                              <th className="text-right font-medium px-4 py-2.5">Weekly rent ({p.currency})</th>
                              <th className="text-left font-medium px-4 py-2.5">Room status</th>
                              <th className="text-left font-medium px-5 py-2.5">Last updated</th>
                            </tr>
                          </thead>
                          <tbody>
                            {roomList.map((room) => {
                              const orig = p.rooms?.find((r) => r.id === room.id);
                              return (
                                <tr key={room.id} className="border-b last:border-b-0 border-slate-100">
                                  <td className="px-5 py-3 font-medium text-slate-900">
                                    {room.label}
                                    <span className="block text-xs font-normal text-slate-500">
                                      Total {room.totalUnits} units
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <div className="flex items-center justify-center gap-1.5">
                                      <button
                                        type="button"
                                        aria-label={`Decrease quantity for ${room.label}`}
                                        onClick={() =>
                                          updateDraft(p, (prev) => {
                                            const nextUnits = Math.max(0, room.availableUnits - 1);
                                            return {
                                              ...prev,
                                              rooms: {
                                                ...prev.rooms,
                                                [room.id]: {
                                                  ...room,
                                                  availableUnits: nextUnits,
                                                  roomStatus: nextUnits === 0 ? 'sold_out' : nextUnits <= 3 ? 'limited' : room.roomStatus === 'sold_out' ? 'available' : room.roomStatus,
                                                },
                                              },
                                            };
                                          })
                                        }
                                        className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <input
                                        type="number"
                                        min={0}
                                        max={200}
                                        value={room.availableUnits}
                                        onChange={(e) => {
                                          const val = Math.max(0, Math.min(200, Number(e.target.value) || 0));
                                          updateDraft(p, (prev) => ({
                                            ...prev,
                                            rooms: {
                                              ...prev.rooms,
                                              [room.id]: {
                                                ...room,
                                                availableUnits: val,
                                                roomStatus: val === 0 ? 'sold_out' : room.roomStatus === 'sold_out' ? 'available' : room.roomStatus,
                                              },
                                            },
                                          }));
                                        }}
                                        className="w-16 text-center text-xs font-mono font-semibold tabular-nums border border-slate-200 rounded-md py-1.5 focus:outline-none focus:border-[#2563EB]"
                                      />
                                      <button
                                        type="button"
                                        aria-label={`Increase quantity for ${room.label}`}
                                        onClick={() =>
                                          updateDraft(p, (prev) => {
                                            const nextUnits = Math.min(200, room.availableUnits + 1);
                                            return {
                                              ...prev,
                                              rooms: {
                                                ...prev.rooms,
                                                [room.id]: {
                                                  ...room,
                                                  availableUnits: nextUnits,
                                                  roomStatus: room.roomStatus === 'sold_out' ? 'available' : room.roomStatus,
                                                },
                                              },
                                            };
                                          })
                                        }
                                        className="w-7 h-7 flex items-center justify-center border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <input
                                      type="number"
                                      min={50}
                                      max={2500}
                                      value={room.weeklyRent}
                                      onChange={(e) => {
                                        const val = Math.max(50, Math.min(2500, Number(e.target.value) || 50));
                                        updateDraft(p, (prev) => ({
                                          ...prev,
                                          rooms: {
                                            ...prev.rooms,
                                            [room.id]: { ...room, weeklyRent: val },
                                          },
                                        }));
                                      }}
                                      className="w-24 text-right text-xs font-mono font-semibold tabular-nums border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:border-[#2563EB]"
                                    />
                                    <span className="block text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                                      {formatLocal(weeklyToMonthly(room.weeklyRent), p.currency)}/mo
                                    </span>
                                  </td>
                                  <td className="px-4 py-3">
                                    <select
                                      value={room.roomStatus}
                                      onChange={(e) =>
                                        updateDraft(p, (prev) => ({
                                          ...prev,
                                          rooms: {
                                            ...prev.rooms,
                                            [room.id]: {
                                              ...room,
                                              roomStatus: e.target.value as RoomAvailabilityStatus,
                                            },
                                          },
                                        }))
                                      }
                                      className="text-xs font-medium border border-slate-200 bg-white rounded-md px-2.5 py-1.5 focus:outline-none focus:border-[#2563EB]"
                                    >
                                      {(Object.keys(ROOM_AVAILABILITY_LABELS) as RoomAvailabilityStatus[]).map((rs) => (
                                        <option key={rs} value={rs}>{ROOM_AVAILABILITY_LABELS[rs]}</option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="px-5 py-3 text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                                    {formatDateShort(orig?.lastUpdatedDate || p.lastConfirmedDate)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="px-5 py-4 flex flex-wrap items-center gap-6 text-sm">
                        <div className="flex items-center gap-2">
                          <label className="text-xs text-slate-600">Available units</label>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            value={draft.singleUnits}
                            onChange={(e) =>
                              updateDraft(p, (prev) => ({ ...prev, singleUnits: Math.max(0, Number(e.target.value) || 0) }))
                            }
                            className="w-20 text-center text-xs font-mono tabular-nums border border-slate-200 rounded-md px-2 py-1.5"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="text-xs text-slate-600">Weekly rent ({p.currency})</label>
                          <input
                            type="number"
                            min={50}
                            max={2500}
                            value={draft.singleRent}
                            onChange={(e) =>
                              updateDraft(p, (prev) => ({ ...prev, singleRent: Math.max(50, Number(e.target.value) || 50) }))
                            }
                            className="w-24 text-right text-xs font-mono tabular-nums border border-slate-200 rounded-md px-2 py-1.5"
                          />
                        </div>
                      </div>
                    )}

                    {/* Supply Partner Bonus Tools: Add Room Type & Edit Cost Disclosures */}
                    {addRoomPropId === p.id && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!newRoomForm.label.trim()) return;
                          setAddingRoom(true);
                          try {
                            await onAddRoom({
                              property: p,
                              label: newRoomForm.label.trim(),
                              roomType: newRoomForm.roomType,
                              sizeSqm: Number(newRoomForm.sizeSqm),
                              weeklyRent: Number(newRoomForm.weeklyRent),
                              availableUnits: Number(newRoomForm.availableUnits),
                              totalUnits: Math.max(Number(newRoomForm.totalUnits), Number(newRoomForm.availableUnits), 1),
                              contractWeeks: Number(newRoomForm.contractWeeks),
                              floorBand: newRoomForm.floorBand.trim() || 'Standard floors',
                              intakeLabel: newRoomForm.intakeLabel,
                              roomStatus: Number(newRoomForm.availableUnits) <= 0 ? 'sold_out' : newRoomForm.roomStatus,
                            });
                            setAddRoomPropId(null);
                          } finally {
                            setAddingRoom(false);
                          }
                        }}
                        className="px-5 py-4 bg-[#F8FAFC] border-t border-slate-200 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-semibold text-[#1E293B]">Add new room type to {p.title}</h4>
                          <button type="button" onClick={() => setAddRoomPropId(null)} className="text-[#64748B] hover:text-[#1E293B]">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-[#64748B] mb-1">Room label</label>
                            <input required type="text" value={newRoomForm.label} onChange={(e) => setNewRoomForm({ ...newRoomForm, label: e.target.value })} placeholder="e.g. Classic Plus En-suite" className="w-full text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5" />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">Category</label>
                            <select value={newRoomForm.roomType} onChange={(e) => setNewRoomForm({ ...newRoomForm, roomType: e.target.value as RoomCategory })} className="w-full text-xs bg-white border border-slate-200 rounded-md px-2 py-1.5">
                              {(Object.keys(ROOM_TYPE_LABELS) as RoomCategory[]).map((rt) => (
                                <option key={rt} value={rt}>{ROOM_TYPE_LABELS[rt]}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">Weekly rent ({p.currency})</label>
                            <input required type="number" min={50} max={2500} value={newRoomForm.weeklyRent} onChange={(e) => setNewRoomForm({ ...newRoomForm, weeklyRent: Number(e.target.value) })} className="w-full text-xs font-mono bg-white border border-slate-200 rounded-md px-2.5 py-1.5" />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">Available / Total</label>
                            <div className="flex gap-1.5">
                              <input required type="number" min={0} max={200} value={newRoomForm.availableUnits} onChange={(e) => setNewRoomForm({ ...newRoomForm, availableUnits: Number(e.target.value) })} className="w-full text-xs font-mono bg-white border border-slate-200 rounded-md px-2 py-1.5" aria-label="Available units" />
                              <input required type="number" min={1} max={200} value={newRoomForm.totalUnits} onChange={(e) => setNewRoomForm({ ...newRoomForm, totalUnits: Number(e.target.value) })} className="w-full text-xs font-mono bg-white border border-slate-200 rounded-md px-2 py-1.5" aria-label="Total units" />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">Size (sqm)</label>
                            <input required type="number" min={8} max={200} value={newRoomForm.sizeSqm} onChange={(e) => setNewRoomForm({ ...newRoomForm, sizeSqm: Number(e.target.value) })} className="w-full text-xs font-mono bg-white border border-slate-200 rounded-md px-2.5 py-1.5" />
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button type="button" onClick={() => setAddRoomPropId(null)} className="px-3 py-1.5 text-xs text-[#64748B]">Cancel</button>
                          <button type="submit" disabled={addingRoom} className="px-3.5 py-1.5 text-xs font-semibold bg-[#2563EB] text-white rounded-md hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap">
                            {addingRoom ? 'Adding...' : 'Save Room Type'}
                          </button>
                        </div>
                      </form>
                    )}

                    {costEditPropId === p.id && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setSavingCost(true);
                          try {
                            await onUpdateCostClarity({
                              property: p,
                              depositDisclosed: costForm.depositDisclosed,
                              depositWeeks: Number(costForm.depositWeeks),
                              bookingFeeDisclosed: costForm.bookingFeeDisclosed,
                              bookingFee: Number(costForm.bookingFee),
                              additionalFeesNote: costForm.additionalFeesNote.trim(),
                              missingCosts: costForm.missingCostsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6),
                            });
                            setCostEditPropId(null);
                          } finally {
                            setSavingCost(false);
                          }
                        }}
                        className="px-5 py-4 bg-[#F8FAFC] border-t border-slate-200 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-semibold text-[#1E293B]">Edit cost disclosures &amp; missing costs for {p.title}</h4>
                          <button type="button" onClick={() => setCostEditPropId(null)} className="text-[#64748B] hover:text-[#1E293B]">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                          <label className="flex items-center gap-2 text-[#1E293B]">
                            <input type="checkbox" checked={costForm.depositDisclosed} onChange={(e) => setCostForm({ ...costForm, depositDisclosed: e.target.checked })} className="accent-[#2563EB]" />
                            Deposit disclosed
                          </label>
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">Deposit weeks</label>
                            <input type="number" min={0} max={16} value={costForm.depositWeeks} onChange={(e) => setCostForm({ ...costForm, depositWeeks: Number(e.target.value) })} className="w-full text-xs font-mono bg-white border border-slate-200 rounded-md px-2.5 py-1.5" />
                          </div>
                          <label className="flex items-center gap-2 text-[#1E293B]">
                            <input type="checkbox" checked={costForm.bookingFeeDisclosed} onChange={(e) => setCostForm({ ...costForm, bookingFeeDisclosed: e.target.checked })} className="accent-[#2563EB]" />
                            Booking fee disclosed
                          </label>
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">Booking fee ({p.currency})</label>
                            <input type="number" min={0} max={2000} value={costForm.bookingFee} onChange={(e) => setCostForm({ ...costForm, bookingFee: Number(e.target.value) })} className="w-full text-xs font-mono bg-white border border-slate-200 rounded-md px-2.5 py-1.5" />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">Additional fees note</label>
                            <input type="text" value={costForm.additionalFeesNote} onChange={(e) => setCostForm({ ...costForm, additionalFeesNote: e.target.value })} placeholder="e.g. Zero booking fee. Laundry app pay-per-use." className="w-full text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5" />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">Still unconfirmed / missing costs (comma-separated)</label>
                            <input type="text" value={costForm.missingCostsText} onChange={(e) => setCostForm({ ...costForm, missingCostsText: e.target.value })} placeholder="Leave blank if all costs are confirmed" className="w-full text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5" />
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button type="button" onClick={() => setCostEditPropId(null)} className="px-3 py-1.5 text-xs text-[#64748B]">Cancel</button>
                          <button type="submit" disabled={savingCost} className="px-3.5 py-1.5 text-xs font-semibold bg-[#2563EB] text-white rounded-md hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap">
                            {savingCost ? 'Saving...' : 'Save Disclosures'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Action Bar */}
                    <div className="px-5 py-3 bg-slate-50/50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
                        {isJustSaved ? (
                          <span className="font-semibold text-[#10B981]">Saved &amp; confirmed just now</span>
                        ) : isDirty ? (
                          <span className="font-medium text-[#2563EB]">Unsaved changes ready</span>
                        ) : stale ? (
                          <span className="text-[#B45309]">Last confirmed over 7 days ago</span>
                        ) : (
                          <span>Up to date</span>
                        )}
                        <span className="text-slate-300" aria-hidden="true">|</span>
                        <button
                          type="button"
                          onClick={() => openAddRoomForm(p)}
                          className="font-semibold text-[#2563EB] hover:text-[#2563EB] whitespace-nowrap"
                        >
                          + Add Room Type
                        </button>
                        <button
                          type="button"
                          onClick={() => openCostEditor(p)}
                          className="font-semibold text-[#2563EB] hover:text-[#2563EB] whitespace-nowrap"
                        >
                          Edit Cost Disclosures
                        </button>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isDirty && (
                          <button
                            type="button"
                            onClick={() => clearDraft(p.id)}
                            className="px-3 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#1E293B] whitespace-nowrap"
                          >
                            Discard
                          </button>
                        )}
                        {stale && !isDirty && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleSavePropertyInventory(p, true)}
                            className="px-3.5 py-1.5 text-xs font-semibold border border-amber-300 bg-white text-amber-900 rounded-lg hover:bg-amber-50 disabled:opacity-50 whitespace-nowrap"
                          >
                            Confirm Today
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSavePropertyInventory(p)}
                          className="px-4 py-1.5 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap"
                        >
                          {isSaving ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : screen === 'dashboard' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiBlock label="Active Properties" value={inventoryProperties.length} />
            <KpiBlock label="Available Beds" value={`${availableBeds} / ${totalBeds}`} />
            <KpiBlock label="Occupancy Rate" value={`${occupancyPct}%`} />
            <KpiBlock label="Stale Listings (7+d)" value={staleProperties.length} hint={staleProperties.length > 0 ? 'Needs refresh' : 'All fresh'} />
          </div>

          {staleProperties.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-sm text-amber-950">
                <span className="font-semibold">{staleProperties.length} listing{staleProperties.length === 1 ? '' : 's'}</span> haven&apos;t been confirmed in 7+ days.
              </p>
              <button
                onClick={() => {
                  setStaleOnly(true);
                  onChangeScreen('inventory');
                }}
                className="px-4 py-2 text-xs font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 whitespace-nowrap"
              >
                Update Stale Listings
              </button>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm text-slate-600">
              Open enquiries: <span className="font-mono font-semibold text-slate-900 tabular-nums">{openEnquiries}</span>
              <span className="mx-2 text-slate-300">·</span>
              Onboarding:{' '}
              {myPartner ? <StatusText status={myPartner.status} /> : <span className="font-medium text-slate-900">Ready for demo updates</span>}
            </div>
            <button
              onClick={() => onChangeScreen('inventory')}
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Open Quick Inventory
            </button>
          </div>
        </div>
      ) : screen === 'properties' ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-slate-600">
              {inventoryProperties.length} listing{inventoryProperties.length === 1 ? '' : 's'} in Supply inventory.
            </p>
            <button
              onClick={() => setShowAddProp((v) => !v)}
              className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              {showAddProp ? 'Close Form' : 'New Property Listing'}
            </button>
          </div>

          {propNotice && (
            <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
              {propNotice}
            </p>
          )}

          {showAddProp && (
            !user ? (
              <SignInPromptCard
                title="Sign in to create a new listing"
                description="Sign in with Google to save new properties directly to Firestore. You can still update existing room inventory in Quick Inventory without recreating listings."
                onSignIn={onSignIn}
                signingIn={signingIn}
              />
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setPropBusy(true);
                  setPropNotice(null);
                  try {
                    await onCreateProperty({
                      providerName: propForm.providerName || user.displayName || 'StayScope Provider',
                      title: propForm.title,
                      city: propForm.city,
                      country: propForm.country,
                      neighborhood: propForm.neighborhood,
                      nearestUniversity: propForm.nearestUniversity,
                      walkMinutes: Number(propForm.walkMinutes),
                      roomType: propForm.roomType,
                      currency: propForm.currency,
                      weeklyRent: Number(propForm.weeklyRent),
                      depositWeeks: Number(propForm.depositWeeks),
                      depositDisclosed: propForm.depositDisclosed,
                      bookingFee: Number(propForm.bookingFee),
                      bookingFeeDisclosed: propForm.bookingFeeDisclosed,
                      additionalFeesNote: propForm.additionalFeesNote,
                      missingCosts: propForm.missingCostsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6),
                      billsIncluded: propForm.billsIncluded,
                      estimatedMonthlyUtilities: propForm.billsIncluded ? 0 : Number(propForm.estimatedMonthlyUtilities),
                      cancellationPolicy: propForm.cancellationPolicy,
                      visaRefundPolicy: propForm.visaRefundPolicy,
                      guarantorRequired: propForm.guarantorRequired,
                      installmentsAllowed: propForm.installmentsAllowed,
                      availableUnits: Number(propForm.availableUnits),
                      totalUnits: Number(propForm.totalUnits),
                      availabilityStatus: propForm.availabilityStatus,
                      lastConfirmedDate: new Date().toISOString(),
                      intakeLabel: propForm.intakeLabel,
                      contractWeeks: Number(propForm.contractWeeks),
                      commissionPct: Number(propForm.commissionPct),
                      imageUrl: propForm.imageUrl,
                      summary: propForm.summary,
                      amenities: propForm.amenitiesText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12),
                    });
                    setShowAddProp(false);
                    setPropNotice('Property saved to Firestore with today’s availability confirmation.');
                    setPropForm({ ...propForm, title: '', neighborhood: '', nearestUniversity: '', summary: '', missingCostsText: '' });
                  } finally {
                    setPropBusy(false);
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
              >
                <h3 className="font-display text-lg font-semibold text-slate-900">Create new property listing</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Property title</label>
                    <input required type="text" value={propForm.title} onChange={(e) => setPropForm({ ...propForm, title: e.target.value })} placeholder="e.g. Victoria Park Lofts" className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Provider name</label>
                    <input required type="text" value={propForm.providerName} onChange={(e) => setPropForm({ ...propForm, providerName: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Room category</label>
                    <select value={propForm.roomType} onChange={(e) => setPropForm({ ...propForm, roomType: e.target.value as PropertyListing['roomType'] })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white">
                      {(Object.keys(ROOM_TYPE_LABELS) as PropertyListing['roomType'][]).map((rt) => (
                        <option key={rt} value={rt}>{ROOM_TYPE_LABELS[rt]}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">City</label><input required type="text" value={propForm.city} onChange={(e) => setPropForm({ ...propForm, city: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" /></div>
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">Country</label><input required type="text" value={propForm.country} onChange={(e) => setPropForm({ ...propForm, country: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" /></div>
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">Neighborhood</label><input required type="text" value={propForm.neighborhood} onChange={(e) => setPropForm({ ...propForm, neighborhood: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" /></div>
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">Walk (mins)</label><input required type="number" min={1} max={120} value={propForm.walkMinutes} onChange={(e) => setPropForm({ ...propForm, walkMinutes: Number(e.target.value) })} className="w-full text-sm font-mono tabular-nums border border-slate-200 rounded-lg px-3 py-2" /></div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="col-span-2"><label className="block text-xs font-medium text-slate-700 mb-1">Nearest university</label><input required type="text" value={propForm.nearestUniversity} onChange={(e) => setPropForm({ ...propForm, nearestUniversity: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" /></div>
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">Currency</label><select value={propForm.currency} onChange={(e) => setPropForm({ ...propForm, currency: e.target.value as CurrencyCode })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"><option value="GBP">GBP (£)</option><option value="EUR">EUR (€)</option><option value="CAD">CAD (CA$)</option><option value="AUD">AUD (A$)</option></select></div>
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">Weekly rent</label><input required type="number" min={50} max={2500} value={propForm.weeklyRent} onChange={(e) => setPropForm({ ...propForm, weeklyRent: Number(e.target.value) })} className="w-full text-sm font-mono tabular-nums border border-slate-200 rounded-lg px-3 py-2" /></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Additional fees note</label>
                    <input type="text" value={propForm.additionalFeesNote} onChange={(e) => setPropForm({ ...propForm, additionalFeesNote: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Missing / unconfirmed costs (comma-separated)</label>
                    <input type="text" value={propForm.missingCostsText} onChange={(e) => setPropForm({ ...propForm, missingCostsText: e.target.value })} placeholder="e.g. Winter heating cap, Key fob fee" className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-5 text-xs text-slate-700">
                  <label className="flex items-center gap-2"><input type="checkbox" checked={propForm.billsIncluded} onChange={(e) => setPropForm({ ...propForm, billsIncluded: e.target.checked })} className="accent-[#2563EB]" /> Bills included</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={propForm.depositDisclosed} onChange={(e) => setPropForm({ ...propForm, depositDisclosed: e.target.checked })} className="accent-[#2563EB]" /> Deposit confirmed</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={propForm.bookingFeeDisclosed} onChange={(e) => setPropForm({ ...propForm, bookingFeeDisclosed: e.target.checked })} className="accent-[#2563EB]" /> Booking fee confirmed</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={propForm.visaRefundPolicy} onChange={(e) => setPropForm({ ...propForm, visaRefundPolicy: e.target.checked })} className="accent-[#2563EB]" /> Visa refund</label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Summary</label>
                  <textarea required rows={3} minLength={10} maxLength={600} value={propForm.summary} onChange={(e) => setPropForm({ ...propForm, summary: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" />
                </div>
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={() => setShowAddProp(false)} className="px-4 py-2 text-sm text-slate-600">Cancel</button>
                  <button type="submit" disabled={propBusy} className="px-5 py-2 text-sm font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50">{propBusy ? 'Saving...' : 'Submit Listing'}</button>
                </div>
              </form>
            )
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="text-left font-medium px-4 py-3">Property</th>
                  <th className="text-left font-medium px-4 py-3">Availability</th>
                  <th className="text-right font-medium px-4 py-3">Weekly rent</th>
                  <th className="text-right font-medium px-4 py-3">Units</th>
                  <th className="text-left font-medium px-4 py-3">Last confirmed</th>
                </tr>
              </thead>
              <tbody>
                {inventoryProperties.map((p) => (
                  <tr key={p.id} className="border-b last:border-b-0 border-slate-100">
                    <td className="px-4 py-3.5 font-medium text-slate-900">
                      {p.title}
                      <span className="block text-xs font-normal text-slate-500">{p.city} · {ROOM_TYPE_LABELS[p.roomType]}</span>
                    </td>
                    <td className="px-4 py-3.5"><StatusText status={deriveAvailabilityStatus(p)} /></td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900">{formatLocal(p.weeklyRent, p.currency)}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">{p.availableUnits} / {p.totalUnits}</td>
                    <td className={`px-4 py-3.5 font-mono text-xs tabular-nums ${isListingStale(p.lastConfirmedDate) ? 'text-amber-700 font-medium' : 'text-slate-600'}`}>
                      {formatDateShort(p.lastConfirmedDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : screen === 'verification' ? (
        <SupplyVerificationSection
          user={user}
          isAdmin={isAdmin}
          signingIn={signingIn}
          onSignIn={onSignIn}
          ownedProperties={verifiableProperties}
          verifications={verifications}
          onSubmitVerification={onSubmitVerification}
        />
      ) : screen === 'enquiries' ? (
        !user ? (
          <SignInPromptCard
            title="Sign in to manage incoming enquiries"
            description="Only enquiries assigned to properties owned by your organisation are shown here. Sign in with Google to open enquiries, update status, and record response notes."
            onSignIn={onSignIn}
            signingIn={signingIn}
          />
        ) : (
          <div className="space-y-5">
            <EnquiryHonestyNotice mode="provider" />

            {activeEnquiry ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedEnquiryId(null)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline mb-2"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Enquiry Inbox</span>
                    </button>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-display text-xl font-semibold text-[#1E293B]">
                        {activeEnquiry.propertyTitle}
                      </h3>
                      <EnquiryStatusBadge status={activeEnquiry.status} />
                    </div>
                    <p className="text-xs text-[#64748B] mt-1">
                      {activeEnquiry.propertyCity} · {activeEnquiry.roomLabel || 'Room not specified'} · Intake {activeEnquiry.intakeTerm}
                    </p>
                  </div>
                  <div className="text-xs text-[#64748B] text-right font-mono tabular-nums">
                    <div>Submitted: {formatDateTime(activeEnquiry.submittedDate)}</div>
                    <div className="mt-0.5">Updated: {formatDateTime(activeEnquiry.lastUpdatedDate)}</div>
                  </div>
                </div>

                {/* Student Submitted Requirements */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-6 space-y-4">
                    <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4">
                      <h4 className="text-xs font-semibold text-[#1E293B] mb-3">Student requirements</h4>
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                        <div>
                          <dt className="text-[#64748B]">Student name</dt>
                          <dd className="font-semibold text-[#1E293B] mt-0.5">{activeEnquiry.studentName || 'Not provided'}</dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Weekly budget</dt>
                          <dd className="font-mono font-semibold text-[#1E293B] tabular-nums mt-0.5">
                            {formatLocal(activeEnquiry.budgetWeekly, activeEnquiry.currency)}/wk
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Email</dt>
                          <dd className="font-medium text-[#1E293B] mt-0.5 break-all">{activeEnquiry.studentEmail || 'Not provided'}</dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Phone</dt>
                          <dd className="font-mono text-[#1E293B] mt-0.5">{activeEnquiry.studentPhone || 'Not provided'}</dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">University</dt>
                          <dd className="font-medium text-[#1E293B] mt-0.5">{activeEnquiry.university || 'Not provided'}</dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Visa status</dt>
                          <dd className="font-medium text-[#1E293B] capitalize mt-0.5">{activeEnquiry.visaStatus}</dd>
                        </div>
                      </dl>
                      {activeEnquiry.message && (
                        <div className="mt-3 pt-3 border-t border-slate-200">
                          <p className="text-[11px] font-semibold text-[#64748B] mb-1">Student message</p>
                          <p className="text-xs text-[#1E293B] leading-relaxed">{activeEnquiry.message}</p>
                        </div>
                      )}
                    </div>

                    {activeEnquiry.status === 'closed' ? (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-[#64748B]">
                        This enquiry is <span className="font-semibold text-[#1E293B]">Closed</span> and no longer active.
                      </div>
                    ) : (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setEnqSaving(true);
                          setEnqNotice(null);
                          try {
                            await onUpdateEnquiry(activeEnquiry, statusDraft, noteDraft);
                            setEnqNotice(`Demo update saved: marked ${ENQUIRY_STATUS_LABELS[statusDraft]} inside StayScope (no external message sent).`);
                          } finally {
                            setEnqSaving(false);
                          }
                        }}
                        className="bg-white border border-slate-200 rounded-xl p-4 space-y-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-semibold text-[#1E293B]">Record response &amp; update status</h4>
                          <span className="text-[11px] font-medium text-[#B45309]">Demo interaction only</span>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#64748B] mb-1">Update status</label>
                          <select
                            value={statusDraft}
                            onChange={(e) => setStatusDraft(e.target.value as EnquiryStatus)}
                            className="w-full text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                          >
                            <option value="viewed">Viewed</option>
                            <option value="replied">Replied</option>
                            <option value="follow_up_needed">Follow-up Needed</option>
                            <option value="closed">Closed</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#64748B] mb-1">Response note (visible in StayScope only)</label>
                          <textarea
                            rows={3}
                            maxLength={500}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Record exact deposit, utility fee confirmation, or next steps for this student..."
                            className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>
                        {enqNotice && (
                          <p className="text-xs text-[#047857] bg-[#10B981]/8 border border-[#10B981]/20 rounded-lg px-3 py-2">
                            {enqNotice}
                          </p>
                        )}
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={enqSaving}
                            className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap"
                          >
                            {enqSaving ? 'Saving...' : 'Save Update (Demo)'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
                    <EnquiryTimeline status={activeEnquiry.status} statusHistory={activeEnquiry.statusHistory} />
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto w-fit max-w-full">
                  {(
                    [
                      { id: 'all', label: 'All Enquiries', count: supplyEnquiries.length },
                      { id: 'new', label: 'New', count: supplyEnquiries.filter((e) => e.status === 'submitted').length },
                      {
                        id: 'in_progress',
                        label: 'In Progress',
                        count: supplyEnquiries.filter((e) => e.status === 'viewed' || e.status === 'follow_up_needed').length,
                      },
                      { id: 'replied', label: 'Replied', count: supplyEnquiries.filter((e) => e.status === 'replied').length },
                      { id: 'closed', label: 'Closed', count: supplyEnquiries.filter((e) => e.status === 'closed').length },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setEnquiryTab(t.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                        enquiryTab === t.id
                          ? 'bg-white text-[#2563EB] shadow-xs'
                          : 'text-[#64748B] hover:text-[#1E293B]'
                      }`}
                    >
                      <span>{t.label}</span>
                      <span className="font-mono text-[11px] tabular-nums opacity-75">{t.count}</span>
                    </button>
                  ))}
                </div>

                {supplyEnquiries.length === 0 ? (
                  <EmptyState
                    title="No incoming enquiries"
                    description="Student enquiries tied to properties owned by your account will appear here. No fake enquiries are generated."
                  />
                ) : filteredSupplyEnquiries.length === 0 ? (
                  <EmptyState
                    title="No enquiries in this tab"
                    description="Switch to All Enquiries to view enquiries in other stages."
                    actionLabel="Show All Enquiries"
                    onAction={() => setEnquiryTab('all')}
                  />
                ) : (
                  <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs text-[#64748B]">
                          <th className="text-left font-medium px-4 py-3">Student</th>
                          <th className="text-left font-medium px-4 py-3">Property</th>
                          <th className="text-left font-medium px-4 py-3">Room type</th>
                          <th className="text-left font-medium px-4 py-3">Enquiry date</th>
                          <th className="text-left font-medium px-4 py-3">Status</th>
                          <th className="text-right font-medium px-4 py-3">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSupplyEnquiries.map((enq) => (
                          <tr key={enq.id} className="border-b last:border-b-0 border-slate-100 hover:bg-[#F8FAFC] transition-colors">
                            <td className="px-4 py-3.5 font-medium text-[#1E293B]">
                              {enq.studentName || 'Not provided'}
                              <span className="block text-xs font-normal text-[#64748B]">{enq.intakeTerm}</span>
                            </td>
                            <td className="px-4 py-3.5 text-[#1E293B]">
                              {enq.propertyTitle}
                              <span className="block text-xs text-[#64748B]">{enq.propertyCity}</span>
                            </td>
                            <td className="px-4 py-3.5 text-[#64748B]">{enq.roomLabel || 'Not specified'}</td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                              {formatDateTime(enq.submittedDate)}
                            </td>
                            <td className="px-4 py-3.5">
                              <EnquiryStatusBadge status={enq.status} />
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => void handleOpenEnquiry(enq)}
                                className="px-3.5 py-1.5 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                              >
                                View Enquiry
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        )
      ) : screen === 'calendar' ? (
        <AvailabilityCalendarView
          user={user}
          signingIn={signingIn}
          onSignIn={onSignIn}
          properties={verifiableProperties}
          bookings={ownerBookings}
          maintenanceBlocks={maintenanceBlocks}
          availabilityHistory={availabilityHistory}
          onSaveRoomAvailability={onSaveRoomAvailability}
          onSaveMaintenanceBlock={onSaveMaintenanceBlock}
          onDeleteMaintenanceBlock={onDeleteMaintenanceBlock}
          onOpenBooking={(b) => {
            setSelectedBookingId(b.id);
            onChangeScreen('bookings');
          }}
        />
      ) : screen === 'bookings' ? (
        !user ? (
          <SignInPromptCard
            title="Sign in to manage booking requests"
            description="Booking requests for properties owned by your organisation appear here."
            onSignIn={onSignIn}
            signingIn={signingIn}
          />
        ) : (() => {
          const activeBooking = ownerBookings.find((b) => b.id === selectedBookingId) || null;
          return activeBooking ? (
            <BookingDetailView
              booking={activeBooking}
              role="provider"
              property={inventoryProperties.find((p) => p.id === activeBooking.propertyId)}
              onBack={() => setSelectedBookingId(null)}
              onTransition={onTransitionBooking}
            />
          ) : (
            <SupplyBookingsView
              bookings={ownerBookings}
              onOpenBooking={(b) => setSelectedBookingId(b.id)}
            />
          );
        })()
      ) : screen === 'support' ? (
        !user ? (
          <SignInPromptCard
            title="Sign in to view support requests"
            description="Support tickets linked to your organisation's properties appear here."
            onSignIn={onSignIn}
            signingIn={signingIn}
          />
        ) : (
          <SupplySupportView tickets={ownerTickets} onReplyTicket={onReplyTicket} />
        )
      ) : screen === 'reviews' ? (
        !user ? (
          <SignInPromptCard
            title="Sign in to view reviews"
            description="Respond publicly to published student reviews for your properties."
            onSignIn={onSignIn}
            signingIn={signingIn}
          />
        ) : (
          <SupplyReviewsView
            reviews={ownerReviews}
            onRespond={onRespondReview}
            onReport={onReportReview}
          />
        )
      ) : screen === 'analytics' ? (
        !user ? (
          <SignInPromptCard
            title="Sign in to view performance analytics"
            description="Analytics are scoped strictly to your organisation's own properties."
            onSignIn={onSignIn}
            signingIn={signingIn}
          />
        ) : (
          <SupplyAnalyticsView
            properties={verifiableProperties}
            events={ownerEvents}
            enquiries={supplyEnquiries}
            bookings={ownerBookings}
          />
        )
      ) : screen === 'notifications' ? (
        <NotificationCentreView
          notifications={notifications}
          preferences={notifPrefs}
          onChangePreferences={onChangeNotifPrefs}
          onMarkRead={onMarkNotifRead}
          onMarkAllRead={onMarkAllNotifRead}
          onOpenRecord={onOpenNotifRecord}
          onTriggerDemo={onTriggerDemoNotif}
        />
      ) : (
        <div className="max-w-2xl">
          {!user ? (
            <SignInPromptCard
              title="Sign in to register as a Supply Provider"
              description="Submit your accommodation provider profile to publish verified listings and manage live inventory."
              onSignIn={onSignIn}
              signingIn={signingIn}
            />
          ) : myPartner ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-lg font-semibold text-slate-900">{myPartner.organizationName}</h3>
                <StatusText status={myPartner.status} />
              </div>
              <p className="text-sm text-slate-600 mt-1">{myPartner.city}, {myPartner.country} · {myPartner.portfolioSize}</p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
              <h3 className="font-display text-xl font-semibold text-slate-900">Register as a Supply Provider</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setRegBusy(true);
                  setRegMessage(null);
                  try {
                    await onRegisterPartner({ partnerType: 'supply', ...regForm });
                    setRegMessage('Registration submitted.');
                  } catch (err) {
                    setRegMessage(err instanceof Error ? err.message : 'Unable to submit.');
                  } finally {
                    setRegBusy(false);
                  }
                }}
                className="space-y-4 mt-6"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">Provider name</label><input required type="text" value={regForm.organizationName} onChange={(e) => setRegForm({ ...regForm, organizationName: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5" /></div>
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">Contact person</label><input required type="text" value={regForm.contactName} onChange={(e) => setRegForm({ ...regForm, contactName: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5" /></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">Email</label><input required type="email" value={regForm.contactEmail} onChange={(e) => setRegForm({ ...regForm, contactEmail: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5" /></div>
                  <div><label className="block text-xs font-medium text-slate-700 mb-1">Phone</label><input required type="tel" value={regForm.phone} onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })} className="w-full text-sm border border-slate-200 rounded-lg px-3.5 py-2.5" /></div>
                </div>
                {regMessage && <p className="text-sm text-[#2563EB]">{regMessage}</p>}
                <button type="submit" disabled={regBusy} className="px-5 py-2.5 text-sm font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap">
                  {regBusy ? 'Submitting...' : 'Submit Registration'}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </PortalLayout>
  );
}
