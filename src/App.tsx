import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Search, SlidersHorizontal, X } from 'lucide-react';
import { AuthProvider, useAuth } from './components/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StudentPortal } from './components/StudentPortal';
import {
  SupplyPortal,
  type AddRoomPayload,
  type CostClaritySavePayload,
  type QuickInventorySavePayload,
} from './components/SupplyPortal';
import type { VerificationSubmitPayload } from './components/SupplyVerificationSection';
import { SEED_PROPERTIES } from './data/catalog';
import {
  addRoomToProperty,
  createEnquiry,
  createPropertyListing,
  fetchApprovedProperties,
  fetchMyPartners,
  fetchOwnerProperties,
  fetchOwnerVerifications,
  fetchPropertyRooms,
  fetchStudentEnquiries,
  fetchSupplyEnquiries,
  markEnquiryViewed,
  submitPartnerApplication,
  submitPropertyVerification,
  updateEnquiryWithHistory,
  updatePropertyCostClarity,
  updatePropertyQuickInventory,
  updateSavedProperties,
  updateUserPreferences,
} from './lib/firestoreService';
import { NotificationBell, type DemoNotificationScenario } from './components/NotificationsModule';
import {
  DEFAULT_FILTERS,
  DEFAULT_NOTIFICATION_PREFS,
  ENQUIRY_STATUS_LABELS,
  FIELD_LIMITS,
  MAX_COMPARE_PROPERTIES,
  type AnalyticsEventName,
  type AnalyticsEventRecord,
  type AppNotification,
  type AvailabilityHistoryEntry,
  type BookingOffer,
  type BookingRequest,
  type BookingStatus,
  type EnquiryStatus,
  type MaintenanceBlock,
  type NotificationCategory,
  type NotificationPreferences,
  type PartnerApplication,
  type PropertyListing,
  type PropertyPhotoItem,
  type PropertyReview,
  type PropertyVerification,
  type RoomInventory,
  type SearchFilters,
  type StudentEnquiry,
  type StudentScreen,
  type SupplyScreen,
  type SupportAttachmentMeta,
  type SupportCategory,
  type SupportTicket,
  type SupportTicketStatus,
  type VerificationHistoryItem,
  type VerificationStatus,
  type VisaStatus,
  type WorkspaceTab,
} from './types/stayscope';
import {
  canTransitionBooking,
  checkReviewEligibility,
  createPseudoId,
  generateReference,
  hasActiveDuplicateBooking,
} from './lib/domainRules';
import { checkBookingConfirmationCapacity } from './lib/calendarRules';
import {
  deleteMaintenanceBlockFirestore,
  fetchOwnerAvailabilityHistory,
  fetchOwnerMaintenanceBlocks,
  saveAvailabilityHistoryFirestore,
  saveMaintenanceBlockFirestore,
  transitionBookingWithInventoryTransaction,
  updateMaintenanceBlockFirestore,
} from './lib/calendarService';
import {
  fetchOwnerAnalytics,
  fetchOwnerBookings,
  fetchOwnerReviews,
  fetchOwnerTickets,
  fetchPublishedReviewsPublic,
  fetchStudentBookings,
  fetchStudentReviews,
  fetchStudentTickets,
  fetchUserNotifications,
  logAnalyticsEventFirestore,
  markNotificationReadFirestore,
  saveBookingFirestore,
  saveNotificationFirestore,
  saveReviewFirestore,
  saveSupportTicketFirestore,
  updateReviewFirestore,
  updateSupportTicketFirestore,
} from './lib/v6to10Service';

const LOCAL_SAVED_KEY = 'stayscope_saved_ids';
const LOCAL_COMPARE_KEY = 'stayscope_compare_ids';
const LOCAL_INV_OVERRIDES_KEY = 'stayscope_v2_inventory_overrides';
const LOCAL_V4_OVERRIDES_KEY = 'stayscope_v4_verif_overrides';
const LOCAL_V4_VERIFS_KEY = 'stayscope_v4_verif_records';
const LOCAL_V6_BOOKINGS_KEY = 'stayscope_v6_bookings';
const LOCAL_V7_TICKETS_KEY = 'stayscope_v7_tickets';
const LOCAL_V8_REVIEWS_KEY = 'stayscope_v8_reviews';
const LOCAL_V9_NOTIFS_KEY = 'stayscope_v9_notifs';
const LOCAL_V9_DEMO_SEEDED_KEY = 'stayscope_v9_demo_seeded_v2';
const LOCAL_V9_PREFS_KEY = 'stayscope_v9_prefs';
const LOCAL_V10_EVENTS_KEY = 'stayscope_v10_events';
const LOCAL_V11_BLOCKS_KEY = 'stayscope_v11_blocks';
const LOCAL_V11_HISTORY_KEY = 'stayscope_v11_history';

type InventoryOverrideEntry = {
  availableUnits?: number;
  totalUnits?: number;
  weeklyRent?: number;
  intakeLabel?: string;
  availabilityStatus?: QuickInventorySavePayload['availabilityStatus'];
  lastConfirmedDate?: string;
  rooms?: Record<string, { availableUnits: number; weeklyRent: number; roomStatus: QuickInventorySavePayload['rooms'][number]['roomStatus'] }>;
  addedRooms?: RoomInventory[];
  costClarity?: {
    depositDisclosed: boolean;
    depositWeeks: number;
    bookingFeeDisclosed: boolean;
    bookingFee: number;
    additionalFeesNote: string;
    missingCosts: string[];
  };
};

type InventoryOverrideMap = Record<string, InventoryOverrideEntry>;

type V4PropertyOverride = {
  summary?: string;
  distanceSource?: string;
  internetInfo?: string;
  laundryInfo?: string;
  kitchenInfo?: string;
  roomFacilities?: string[];
  buildingFacilities?: string[];
  contractConditions?: string;
  cancellationPolicy?: string;
  gallery?: PropertyPhotoItem[];
  localPreviewPhotos?: PropertyPhotoItem[];
  verificationStatus?: VerificationStatus;
  verifiedAt?: string;
  lastInfoUpdatedDate?: string;
};

type V4OverrideMap = Record<string, V4PropertyOverride>;

function applyOverrides(
  list: PropertyListing[],
  overrides: InventoryOverrideMap,
  v4Overrides: V4OverrideMap
): PropertyListing[] {
  return list.map((p) => {
    const ov = overrides[p.id];
    const v4 = v4Overrides[p.id];
    if (!ov && !v4) return p;

    let mergedRooms = p.rooms;
    if (ov) {
      const baseRooms = (p.rooms || []).map((r) => {
        const rov = ov.rooms?.[r.id];
        if (!rov) return r;
        return {
          ...r,
          availableUnits: rov.availableUnits,
          weeklyRent: rov.weeklyRent,
          roomStatus: rov.roomStatus,
          lastUpdatedDate: ov.lastConfirmedDate || r.lastUpdatedDate,
        };
      });
      const added = (ov.addedRooms || []).map((r) => {
        const rov = ov.rooms?.[r.id];
        if (!rov) return r;
        return {
          ...r,
          availableUnits: rov.availableUnits,
          weeklyRent: rov.weeklyRent,
          roomStatus: rov.roomStatus,
          lastUpdatedDate: ov.lastConfirmedDate || r.lastUpdatedDate,
        };
      });
      const combined = [...baseRooms, ...added];
      if (combined.length > 0) mergedRooms = combined;
    }

    // Merge remote gallery with browser-local preview photos without duplicates
    let nextGallery = p.gallery;
    if (v4?.gallery) {
      nextGallery = v4.gallery;
    } else if (v4?.localPreviewPhotos && v4.localPreviewPhotos.length > 0) {
      const existingIds = new Set((p.gallery || []).map((g) => g.id));
      nextGallery = [
        ...(p.gallery || []),
        ...v4.localPreviewPhotos.filter((lp) => !existingIds.has(lp.id)),
      ].slice(0, FIELD_LIMITS.galleryMax);
    }

    return {
      ...p,
      ...(ov
        ? {
            availableUnits: ov.availableUnits ?? p.availableUnits,
            totalUnits: ov.totalUnits ?? p.totalUnits,
            weeklyRent: ov.weeklyRent ?? p.weeklyRent,
            intakeLabel: ov.intakeLabel ?? p.intakeLabel,
            availabilityStatus: ov.availabilityStatus ?? p.availabilityStatus,
            lastConfirmedDate: ov.lastConfirmedDate ?? p.lastConfirmedDate,
            ...(ov.costClarity
              ? {
                  depositDisclosed: ov.costClarity.depositDisclosed,
                  depositWeeks: ov.costClarity.depositWeeks,
                  bookingFeeDisclosed: ov.costClarity.bookingFeeDisclosed,
                  bookingFee: ov.costClarity.bookingFee,
                  additionalFeesNote: ov.costClarity.additionalFeesNote,
                  missingCosts: ov.costClarity.missingCosts,
                }
              : {}),
          }
        : {}),
      ...(v4
        ? {
            summary: v4.summary ?? p.summary,
            distanceSource: v4.distanceSource ?? p.distanceSource,
            internetInfo: v4.internetInfo ?? p.internetInfo,
            laundryInfo: v4.laundryInfo ?? p.laundryInfo,
            kitchenInfo: v4.kitchenInfo ?? p.kitchenInfo,
            roomFacilities: v4.roomFacilities ?? p.roomFacilities,
            buildingFacilities: v4.buildingFacilities ?? p.buildingFacilities,
            contractConditions: v4.contractConditions ?? p.contractConditions,
            cancellationPolicy: v4.cancellationPolicy ?? p.cancellationPolicy,
            verificationStatus: v4.verificationStatus ?? p.verificationStatus,
            verifiedAt: v4.verifiedAt ?? p.verifiedAt,
            lastInfoUpdatedDate: v4.lastInfoUpdatedDate ?? p.lastInfoUpdatedDate,
          }
        : {}),
      ...(nextGallery ? { gallery: nextGallery } : {}),
      rooms: mergedRooms,
    };
  });
}

function StayScopeApp() {
  const { user, profile, authReady, isAdmin, authError, signingIn, signInWithGoogle, signOutUser, refreshProfile } = useAuth();

  const [workspace, setWorkspace] = useState<WorkspaceTab>('student');
  const [studentScreen, setStudentScreen] = useState<StudentScreen>('landing');
  const [supplyScreen, setSupplyScreen] = useState<SupplyScreen>('inventory');

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [dbProperties, setDbProperties] = useState<PropertyListing[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [selectedRooms, setSelectedRooms] = useState<RoomInventory[]>([]);
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);

  const [invOverrides, setInvOverrides] = useState<InventoryOverrideMap>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_INV_OVERRIDES_KEY);
      return raw ? (JSON.parse(raw) as InventoryOverrideMap) : {};
    } catch {
      return {};
    }
  });

  const [v4Overrides, setV4Overrides] = useState<V4OverrideMap>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_V4_OVERRIDES_KEY);
      return raw ? (JSON.parse(raw) as V4OverrideMap) : {};
    } catch {
      return {};
    }
  });

  const [previewVerifications, setPreviewVerifications] = useState<PropertyVerification[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_V4_VERIFS_KEY);
      return raw ? (JSON.parse(raw) as PropertyVerification[]) : [];
    } catch {
      return [];
    }
  });

  const [localSavedIds, setLocalSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_SAVED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string'))).slice(0, FIELD_LIMITS.savedPropertiesMax)
        : [];
    } catch {
      return [];
    }
  });

  const [compareIds, setCompareIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_COMPARE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string'))).slice(0, MAX_COMPARE_PROPERTIES)
        : [];
    } catch {
      return [];
    }
  });

  const [studentEnquiries, setStudentEnquiries] = useState<StudentEnquiry[]>([]);
  const [myPartners, setMyPartners] = useState<PartnerApplication[]>([]);
  const [myProperties, setMyProperties] = useState<PropertyListing[]>([]);
  const [supplyEnquiries, setSupplyEnquiries] = useState<StudentEnquiry[]>([]);
  const [ownerVerifications, setOwnerVerifications] = useState<PropertyVerification[]>([]);

  // V6–V10 live + preview state
  const [sessionId] = useState(() => `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [supportBookingId, setSupportBookingId] = useState<string | null>(null);

  const [dbStudentBookings, setDbStudentBookings] = useState<BookingRequest[]>([]);
  const [dbOwnerBookings, setDbOwnerBookings] = useState<BookingRequest[]>([]);
  const [previewBookings, setPreviewBookings] = useState<BookingRequest[]>(() => {
    try { return JSON.parse(localStorage.getItem(LOCAL_V6_BOOKINGS_KEY) || '[]'); } catch { return []; }
  });

  const [dbStudentTickets, setDbStudentTickets] = useState<SupportTicket[]>([]);
  const [dbOwnerTickets, setDbOwnerTickets] = useState<SupportTicket[]>([]);
  const [previewTickets, setPreviewTickets] = useState<SupportTicket[]>(() => {
    try { return JSON.parse(localStorage.getItem(LOCAL_V7_TICKETS_KEY) || '[]'); } catch { return []; }
  });

  const [dbPublishedReviews, setDbPublishedReviews] = useState<PropertyReview[]>([]);
  const [dbStudentReviews, setDbStudentReviews] = useState<PropertyReview[]>([]);
  const [dbOwnerReviews, setDbOwnerReviews] = useState<PropertyReview[]>([]);
  const [previewReviews, setPreviewReviews] = useState<PropertyReview[]>(() => {
    try { return JSON.parse(localStorage.getItem(LOCAL_V8_REVIEWS_KEY) || '[]'); } catch { return []; }
  });

  const [dbNotifications, setDbNotifications] = useState<AppNotification[]>([]);
  const [previewNotifications, setPreviewNotifications] = useState<AppNotification[]>(() => {
    try {
      const existing = JSON.parse(localStorage.getItem(LOCAL_V9_NOTIFS_KEY) || '[]') as AppNotification[];
      if (localStorage.getItem(LOCAL_V9_DEMO_SEEDED_KEY) === '1') {
        return existing;
      }
      const now = Date.now();
      const seededDefaults: AppNotification[] = [
        {
          id: 'nt-demo-nearby-offer',
          dedupeKey: 'demo:seed:nearby_offer',
          recipientId: 'preview-student',
          recipientRole: 'student',
          category: 'bookings',
          title: 'Nearby Offer: Save £35/wk with EARLYBIRD',
          message: 'Demo alert: Apply offer code EARLYBIRD on a nearby residence (10 min walk to campus) to lower your weekly rent from £275 to £240/wk.',
          targetScreen: 'search',
          read: false,
          createdAtIso: new Date(now - 2 * 60 * 1000).toISOString(),
          deliveryChannel: 'in_app',
          isPreviewOnly: true,
        },
        {
          id: 'nt-demo-rate-drop-2',
          dedupeKey: 'demo:seed:rate_drop_2',
          recipientId: 'preview-student',
          recipientRole: 'student',
          category: 'enquiries',
          title: 'Price dropped by £25/wk on Studio room',
          message: 'Demo alert: Weekly rent on a popular studio near campus just dropped from £310 to £285/wk (bills included). Compare before booking.',
          targetScreen: 'compare',
          read: false,
          createdAtIso: new Date(now - 5 * 60 * 1000).toISOString(),
          deliveryChannel: 'in_app',
          isPreviewOnly: true,
        },
        {
          id: 'nt-demo-rate-drop',
          dedupeKey: 'demo:seed:rate_drop',
          recipientId: 'preview-student',
          recipientRole: 'student',
          category: 'enquiries',
          title: 'Rate dropped on Aldgate House',
          message: 'Demo alert: Weekly rent dropped by £20/wk for the upcoming intake. Tap Open to inspect the updated cost breakdown.',
          targetScreen: 'search',
          read: false,
          createdAtIso: new Date(now - 10 * 60 * 1000).toISOString(),
          deliveryChannel: 'in_app',
          isPreviewOnly: true,
        },
        {
          id: 'nt-demo-low-rooms',
          dedupeKey: 'demo:seed:low_availability',
          recipientId: 'preview-student',
          recipientRole: 'student',
          category: 'bookings',
          title: 'Only 2 rooms left for Sep 2026',
          message: 'Demo alert: Two matching ensuite units remain unbooked at a popular residence. Check saved stays before requesting.',
          targetScreen: 'saved',
          read: false,
          createdAtIso: new Date(now - 45 * 60 * 1000).toISOString(),
          deliveryChannel: 'in_app',
          isPreviewOnly: true,
        },
        {
          id: 'nt-demo-policy',
          dedupeKey: 'demo:seed:cost_transparency',
          recipientId: 'preview-student',
          recipientRole: 'student',
          category: 'verification',
          title: 'Cost & cancellation policy updated',
          message: 'Demo alert: Utility caps and deposit refund terms were newly disclosed so you can compare options clearly.',
          targetScreen: 'compare',
          read: false,
          createdAtIso: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
          deliveryChannel: 'in_app',
          isPreviewOnly: true,
        },
      ];
      const existingKeys = new Set(existing.map((n) => n.dedupeKey));
      const toAdd = seededDefaults.filter((n) => !existingKeys.has(n.dedupeKey));
      const merged = [...toAdd, ...existing];
      localStorage.setItem(LOCAL_V9_NOTIFS_KEY, JSON.stringify(merged));
      localStorage.setItem(LOCAL_V9_DEMO_SEEDED_KEY, '1');
      return merged;
    } catch {
      return [];
    }
  });
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() => {
    try {
      return { ...DEFAULT_NOTIFICATION_PREFS, ...JSON.parse(localStorage.getItem(LOCAL_V9_PREFS_KEY) || '{}') };
    } catch { return DEFAULT_NOTIFICATION_PREFS; }
  });

  const [dbOwnerEvents, setDbOwnerEvents] = useState<AnalyticsEventRecord[]>([]);
  const [localEvents, setLocalEvents] = useState<AnalyticsEventRecord[]>(() => {
    try { return JSON.parse(localStorage.getItem(LOCAL_V10_EVENTS_KEY) || '[]'); } catch { return []; }
  });

  // V11 Availability & Occupancy Calendar state
  const [dbMaintBlocks, setDbMaintBlocks] = useState<MaintenanceBlock[]>([]);
  const [previewMaintBlocks, setPreviewMaintBlocks] = useState<MaintenanceBlock[]>(() => {
    try { return JSON.parse(localStorage.getItem(LOCAL_V11_BLOCKS_KEY) || '[]'); } catch { return []; }
  });
  const [dbAvailHistory, setDbAvailHistory] = useState<AvailabilityHistoryEntry[]>([]);
  const [previewAvailHistory, setPreviewAvailHistory] = useState<AvailabilityHistoryEntry[]>(() => {
    try { return JSON.parse(localStorage.getItem(LOCAL_V11_HISTORY_KEY) || '[]'); } catch { return []; }
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  const persistOverrides = useCallback((updater: (prev: InventoryOverrideMap) => InventoryOverrideMap) => {
    setInvOverrides((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(LOCAL_INV_OVERRIDES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues safely
      }
      return next;
    });
  }, []);

  const persistV4Overrides = useCallback((updater: (prev: V4OverrideMap) => V4OverrideMap) => {
    setV4Overrides((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(LOCAL_V4_OVERRIDES_KEY, JSON.stringify(next));
      } catch {
        showToast('Browser storage full — local preview images could not be saved.');
      }
      return next;
    });
  }, [showToast]);

  const persistPreviewVerifications = useCallback(
    (updater: (prev: PropertyVerification[]) => PropertyVerification[]) => {
      setPreviewVerifications((prev) => {
        const next = updater(prev);
        try {
          localStorage.setItem(LOCAL_V4_VERIFS_KEY, JSON.stringify(next));
        } catch {
          showToast('Browser storage full — preview verification record not persisted.');
        }
        return next;
      });
    },
    [showToast]
  );

  const loadPublicCatalog = useCallback(async () => {
    try {
      const [approved, pubReviews] = await Promise.all([
        fetchApprovedProperties(),
        fetchPublishedReviewsPublic().catch(() => [] as PropertyReview[]),
      ]);
      setDbProperties(approved);
      setDbPublishedReviews(pubReviews);
    } catch {
      setDbProperties([]);
    }
  }, []);

  useEffect(() => {
    void loadPublicCatalog();
  }, [loadPublicCatalog]);

  const catalogProperties = useMemo(() => {
    const base = dbProperties.length > 0 ? dbProperties : SEED_PROPERTIES;
    return applyOverrides(base, invOverrides, v4Overrides);
  }, [dbProperties, invOverrides, v4Overrides]);

  const supplyInventoryProperties = useMemo(() => {
    if (myProperties.length > 0) {
      const ownIds = new Set(myProperties.map((p) => p.id));
      const extras = catalogProperties.filter((p) => !ownIds.has(p.id));
      return applyOverrides([...myProperties, ...extras], invOverrides, v4Overrides);
    }
    return catalogProperties;
  }, [myProperties, catalogProperties, invOverrides, v4Overrides]);

  // Verification eligibility: strictly own Firestore properties (or admin) plus starter preview items when testing
  const verifiableProperties = useMemo(() => {
    const ownedLive = applyOverrides(
      myProperties.filter((p) => !p.isDemoSeed),
      invOverrides,
      v4Overrides
    );
    const seedPreview = applyOverrides(
      dbProperties.length === 0 ? SEED_PROPERTIES : [],
      invOverrides,
      v4Overrides
    );
    return [...ownedLive, ...seedPreview];
  }, [myProperties, dbProperties, invOverrides, v4Overrides]);

  const combinedOwnerVerifications = useMemo(() => {
    const byId = new Map<string, PropertyVerification>();
    for (const v of previewVerifications) byId.set(v.propertyId, v);
    for (const v of ownerVerifications) byId.set(v.propertyId, v);
    return Array.from(byId.values());
  }, [ownerVerifications, previewVerifications]);

  const selectedProperty = useMemo(
    () => catalogProperties.find((p) => p.id === selectedPropertyId) || null,
    [catalogProperties, selectedPropertyId]
  );

  const savedIds = user && profile ? profile.savedPropertyIds : localSavedIds;

  const loadUserScopedData = useCallback(async () => {
    if (!authReady || !user) {
      setStudentEnquiries([]);
      setMyPartners([]);
      setMyProperties([]);
      setSupplyEnquiries([]);
      setOwnerVerifications([]);
      setDbStudentBookings([]);
      setDbOwnerBookings([]);
      setDbStudentTickets([]);
      setDbOwnerTickets([]);
      setDbStudentReviews([]);
      setDbOwnerReviews([]);
      setDbNotifications([]);
      setDbOwnerEvents([]);
      setDbMaintBlocks([]);
      setDbAvailHistory([]);
      return;
    }

    const uid = user.uid;
    try {
      const [enq, partners, ownProps, supEnq, ownVerifs, stuBk, ownBk, stuTk, ownTk, stuRev, ownRev, notifs, ownEv, mBlocks, aHist] = await Promise.all([
        fetchStudentEnquiries(uid),
        fetchMyPartners(uid),
        fetchOwnerProperties(uid),
        fetchSupplyEnquiries(uid),
        fetchOwnerVerifications(uid),
        fetchStudentBookings(uid).catch(() => [] as BookingRequest[]),
        fetchOwnerBookings(uid).catch(() => [] as BookingRequest[]),
        fetchStudentTickets(uid).catch(() => [] as SupportTicket[]),
        fetchOwnerTickets(uid).catch(() => [] as SupportTicket[]),
        fetchStudentReviews(uid).catch(() => [] as PropertyReview[]),
        fetchOwnerReviews(uid).catch(() => [] as PropertyReview[]),
        fetchUserNotifications(uid).catch(() => [] as AppNotification[]),
        fetchOwnerAnalytics(uid).catch(() => [] as AnalyticsEventRecord[]),
        fetchOwnerMaintenanceBlocks(uid).catch(() => [] as MaintenanceBlock[]),
        fetchOwnerAvailabilityHistory(uid).catch(() => [] as AvailabilityHistoryEntry[]),
      ]);
      setStudentEnquiries(enq);
      setMyPartners(partners);
      setMyProperties(ownProps);
      setSupplyEnquiries(supEnq);
      setOwnerVerifications(ownVerifs);
      setDbStudentBookings(stuBk);
      setDbOwnerBookings(ownBk);
      setDbStudentTickets(stuTk);
      setDbOwnerTickets(ownTk);
      setDbStudentReviews(stuRev);
      setDbOwnerReviews(ownRev);
      setDbNotifications(notifs);
      setDbOwnerEvents(ownEv);
      setDbMaintBlocks(mBlocks);
      setDbAvailHistory(aHist);
    } catch (err) {
      console.error('Failed loading user data:', err);
    }
  }, [authReady, user]);

  useEffect(() => {
    void loadUserScopedData();
  }, [loadUserScopedData]);

  // Persist helpers for V6–V10 preview items
  const saveLocalList = useCallback(<T,>(key: string, next: T[]) => {
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* quota */ }
  }, []);

  const mergeById = <T extends { id: string }>(...lists: T[][]): T[] => {
    const map = new Map<string, T>();
    for (const list of lists) for (const item of list) map.set(item.id, item);
    return Array.from(map.values());
  };

  const combinedStudentBookings = useMemo(
    () => mergeById(previewBookings.filter((b) => !user || b.studentId === user.uid), dbStudentBookings),
    [previewBookings, dbStudentBookings, user]
  );
  const combinedOwnerBookings = useMemo(
    () => mergeById(previewBookings.filter((b) => !user || b.propertyOwnerId === user.uid || isAdmin), dbOwnerBookings),
    [previewBookings, dbOwnerBookings, user, isAdmin]
  );

  const combinedStudentTickets = useMemo(
    () => mergeById(previewTickets.filter((t) => !user || t.studentId === user.uid), dbStudentTickets),
    [previewTickets, dbStudentTickets, user]
  );
  const combinedOwnerTickets = useMemo(
    () => mergeById(previewTickets.filter((t) => !user || t.propertyOwnerId === user.uid || isAdmin), dbOwnerTickets),
    [previewTickets, dbOwnerTickets, user, isAdmin]
  );

  const combinedPublishedReviews = useMemo(
    () => mergeById(previewReviews.filter((r) => r.status === 'published'), dbPublishedReviews),
    [previewReviews, dbPublishedReviews]
  );
  const combinedStudentReviews = useMemo(
    () => mergeById(previewReviews.filter((r) => !user || r.studentId === user.uid), dbStudentReviews),
    [previewReviews, dbStudentReviews, user]
  );
  const combinedOwnerReviews = useMemo(
    () => mergeById(previewReviews.filter((r) => !user || r.propertyOwnerId === user.uid || isAdmin), dbOwnerReviews),
    [previewReviews, dbOwnerReviews, user, isAdmin]
  );

  const combinedNotifications = useMemo(
    () => mergeById(previewNotifications.filter((n) => !user || n.isPreviewOnly || n.recipientId === user.uid || isAdmin), dbNotifications),
    [previewNotifications, dbNotifications, user, isAdmin]
  );
  const unreadNotifCount = useMemo(
    () => combinedNotifications.filter((n) => !n.read && notifPrefs[n.category]).length,
    [combinedNotifications, notifPrefs]
  );

  const combinedOwnerEvents = useMemo(
    () => mergeById(localEvents.filter((e) => !user || e.ownerId === user.uid || isAdmin), dbOwnerEvents),
    [localEvents, dbOwnerEvents, user, isAdmin]
  );

  const combinedMaintBlocks = useMemo(
    () => mergeById(previewMaintBlocks.filter((m) => !user || m.ownerId === user.uid || isAdmin), dbMaintBlocks),
    [previewMaintBlocks, dbMaintBlocks, user, isAdmin]
  );

  const combinedAvailHistory = useMemo(
    () =>
      mergeById(previewAvailHistory.filter((h) => !user || h.ownerId === user.uid || isAdmin), dbAvailHistory)
        .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso)),
    [previewAvailHistory, dbAvailHistory, user, isAdmin]
  );

  const logEvent = useCallback(
    async (params: {
      eventName: AnalyticsEventName;
      propertyId?: string;
      ownerId?: string;
      bookingRef?: string;
      dedupeSuffix?: string;
    }) => {
      const nowIso = new Date().toISOString();
      const actorPseudoId = user ? createPseudoId(user.uid) : createPseudoId(sessionId);
      const dayKey = nowIso.slice(0, 10);
      const dedupeKey = `${params.eventName}:${actorPseudoId}:${params.propertyId || params.bookingRef || params.dedupeSuffix || dayKey}`;
      if (localEvents.some((e) => e.dedupeKey === dedupeKey)) return;

      const record: AnalyticsEventRecord = {
        id: `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        dedupeKey,
        eventName: params.eventName,
        actorPseudoId,
        userRole: isAdmin ? 'admin' : profile?.role || 'guest',
        sessionId,
        ...(params.propertyId ? { propertyId: params.propertyId } : {}),
        ...(params.ownerId ? { ownerId: params.ownerId } : {}),
        ...(params.bookingRef ? { bookingRef: params.bookingRef } : {}),
        timestamp: nowIso,
        isLocalOnly: !user,
      };
      setLocalEvents((prev) => {
        if (prev.some((e) => e.dedupeKey === dedupeKey)) return prev;
        const next = [...prev.slice(-199), record];
        saveLocalList(LOCAL_V10_EVENTS_KEY, next);
        return next;
      });
      if (user) {
        try {
          await logAnalyticsEventFirestore(record);
        } catch {
          // Keep local copy; never block user flow on telemetry
        }
      }
    },
    [user, sessionId, isAdmin, profile?.role, localEvents, saveLocalList]
  );

  const pushNotification = useCallback(
    async (params: {
      dedupeKey: string;
      recipientId: string;
      recipientRole: 'student' | 'supply' | 'admin';
      category: NotificationCategory;
      title: string;
      message: string;
      recordId?: string;
      targetScreen: string;
      isPreviewOnly?: boolean;
    }) => {
      if (combinedNotifications.some((n) => n.dedupeKey === params.dedupeKey)) return;
      const nowIso = new Date().toISOString();
      const notif: AppNotification = {
        id: `nt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        dedupeKey: params.dedupeKey,
        recipientId: params.recipientId,
        recipientRole: params.recipientRole,
        category: params.category,
        title: params.title,
        message: params.message,
        ...(params.recordId ? { recordId: params.recordId } : {}),
        targetScreen: params.targetScreen,
        read: false,
        createdAtIso: nowIso,
        deliveryChannel: 'in_app',
        isPreviewOnly: params.isPreviewOnly,
      };
      if (params.isPreviewOnly || !user) {
        setPreviewNotifications((prev) => {
          if (prev.some((n) => n.dedupeKey === params.dedupeKey)) return prev;
          const next = [notif, ...prev].slice(0, 100);
          saveLocalList(LOCAL_V9_NOTIFS_KEY, next);
          return next;
        });
        return;
      }
      try {
        await saveNotificationFirestore(notif);
        setDbNotifications((prev) => [notif, ...prev]);
      } catch {
        setPreviewNotifications((prev) => {
          const next = [notif, ...prev].slice(0, 100);
          saveLocalList(LOCAL_V9_NOTIFS_KEY, next);
          return next;
        });
      }
    },
    [combinedNotifications, user, saveLocalList]
  );

  const handleMarkNotifRead = async (id: string) => {
    const nowIso = new Date().toISOString();
    setPreviewNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true, readAtIso: nowIso } : n));
      saveLocalList(LOCAL_V9_NOTIFS_KEY, next);
      return next;
    });
    setDbNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true, readAtIso: nowIso } : n)));
    if (user && dbNotifications.some((n) => n.id === id)) {
      await markNotificationReadFirestore(id, nowIso).catch(() => {});
    }
  };

  const handleMarkAllNotifRead = () => {
    const nowIso = new Date().toISOString();
    setPreviewNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true, readAtIso: n.readAtIso || nowIso }));
      saveLocalList(LOCAL_V9_NOTIFS_KEY, next);
      return next;
    });
    setDbNotifications((prev) => prev.map((n) => ({ ...n, read: true, readAtIso: n.readAtIso || nowIso })));
    dbNotifications.filter((n) => !n.read).forEach((n) => {
      void markNotificationReadFirestore(n.id, nowIso).catch(() => {});
    });
  };

  const handleChangeNotifPrefs = (next: NotificationPreferences) => {
    setNotifPrefs(next);
    try { localStorage.setItem(LOCAL_V9_PREFS_KEY, JSON.stringify(next)); } catch { /* quota */ }
  };

  const handleOpenNotifRecord = (n: AppNotification) => {
    void handleMarkNotifRead(n.id);
    if (n.category === 'bookings' && n.recordId) {
      setSelectedBookingId(n.recordId);
    }
    if (n.recipientRole === 'supply') {
      setWorkspace('supply');
      setSupplyScreen((n.targetScreen as SupplyScreen) || 'bookings');
    } else {
      setWorkspace('student');
      setStudentScreen((n.targetScreen as StudentScreen) || 'bookings');
    }
  };

  const handleTriggerDemoNotification = (scenario: DemoNotificationScenario) => {
    const sampleProp =
      catalogProperties.find((p) => savedIds.includes(p.id)) ||
      catalogProperties[0];
    const propTitle = sampleProp?.title || 'Aldgate House';
    const currSym = sampleProp?.currency === 'EUR' ? '€' : sampleProp?.currency === 'CAD' ? 'C$' : sampleProp?.currency === 'AUD' ? 'A$' : '£';
    const stamp = Date.now().toString(36);
    const recipientId = user?.uid || 'preview-student';

    const map: Record<
      DemoNotificationScenario,
      { category: NotificationCategory; title: string; message: string; targetScreen: string }
    > = {
      price_drop: {
        category: 'enquiries',
        title: `Rate dropped on ${propTitle}`,
        message: `Demo alert: Weekly rent dropped by ${currSym}20/wk (now ${currSym}${Math.max(120, (sampleProp?.weeklyRent || 260) - 20)}/wk). Tap Open to inspect the updated breakdown.`,
        targetScreen: sampleProp ? 'details' : 'search',
      },
      low_availability: {
        category: 'bookings',
        title: `Only 2 rooms left at ${propTitle}`,
        message: `Demo alert: High interest for the upcoming intake — only 2 matching units remain unbooked. Review before confirming.`,
        targetScreen: 'saved',
      },
      cost_transparency: {
        category: 'verification',
        title: `Cost & policy disclosures updated`,
        message: `Demo alert: ${propTitle} added deposit terms, utility caps, and refund policy details to reduce missing info gaps.`,
        targetScreen: 'compare',
      },
      offer_expiring: {
        category: 'bookings',
        title: `Booking offer expiring in 24 hours`,
        message: `Demo alert: Review your pending accommodation offer for ${propTitle} before the hold expires automatically.`,
        targetScreen: 'bookings',
      },
      nearby_offer: {
        category: 'bookings',
        title: `Nearby Offer: Save ${currSym}35/wk near campus`,
        message: `Demo alert: Apply offer code EARLYBIRD on a nearby listing (${sampleProp?.walkMinutes || 10} min walk) to lower weekly rent to ${currSym}${Math.max(120, (sampleProp?.weeklyRent || 275) - 35)}/wk.`,
        targetScreen: 'search',
      },
    };

    const chosen = map[scenario];
    if (sampleProp && scenario === 'price_drop') {
      void handleSelectProperty(sampleProp);
    }
    void pushNotification({
      dedupeKey: `demo:${scenario}:${stamp}`,
      recipientId,
      recipientRole: workspace === 'supply' ? 'supply' : 'student',
      category: chosen.category,
      title: chosen.title,
      message: chosen.message,
      targetScreen: workspace === 'supply' ? 'inventory' : chosen.targetScreen,
      isPreviewOnly: true,
    });
    showToast(`Demo alert fired: ${chosen.title}`);
  };

  // V6 Booking handlers
  const handleSubmitBooking = async (payload: {
    property: PropertyListing;
    room: RoomInventory;
    moveInDate: string;
    moveOutDate: string;
    occupants: number;
    studentName: string;
    studentEmail: string;
    studentPhone: string;
    requirements: string;
  }): Promise<BookingRequest> => {
    if (!user) throw new Error('Sign in required to submit a booking request.');
    if (
      hasActiveDuplicateBooking(
        combinedStudentBookings,
        user.uid,
        payload.property.id,
        payload.room.label,
        payload.moveInDate
      )
    ) {
      throw new Error('You already have an active booking request for this property, room type, and move-in date.');
    }
    const nowIso = new Date().toISOString();
    const isSeed = Boolean(payload.property.isDemoSeed);
    const id = `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const referenceId = generateReference('BK');
    const booking: BookingRequest = {
      id,
      referenceId,
      studentId: user.uid,
      studentName: payload.studentName.trim(),
      studentEmail: payload.studentEmail.trim(),
      studentPhone: payload.studentPhone.trim(),
      propertyId: payload.property.id,
      propertyOwnerId: isSeed ? user.uid : payload.property.ownerId,
      propertyTitle: payload.property.title,
      propertyCity: payload.property.city,
      propertyCountry: payload.property.country,
      providerName: payload.property.providerName,
      roomLabel: payload.room.label,
      roomType: payload.room.roomType,
      moveInDate: payload.moveInDate,
      ...(payload.moveOutDate ? { moveOutDate: payload.moveOutDate } : {}),
      occupants: payload.occupants,
      ...(payload.requirements.trim() ? { requirements: payload.requirements.trim() } : {}),
      currency: payload.property.currency,
      quotedWeeklyRent: payload.room.weeklyRent ?? null,
      quotedDepositLocal: payload.property.depositDisclosed === false ? null : payload.property.depositWeeks * payload.room.weeklyRent,
      quotedBookingFeeLocal: payload.property.bookingFeeDisclosed === false ? null : payload.property.bookingFee,
      billsIncluded: payload.property.billsIncluded,
      cancellationPolicy: payload.property.cancellationPolicy || '',
      status: 'request_submitted',
      statusHistory: [
        {
          status: 'request_submitted',
          timestamp: nowIso,
          actorRole: 'student',
          actorName: payload.studentName.trim(),
          reason: 'Booking request submitted (not a confirmed reservation).',
        },
      ],
      submittedAt: nowIso,
      lastUpdatedAt: nowIso,
      isPreviewOnly: isSeed,
    };

    if (isSeed) {
      setPreviewBookings((prev) => {
        const next = [booking, ...prev];
        saveLocalList(LOCAL_V6_BOOKINGS_KEY, next);
        return next;
      });
    } else {
      await saveBookingFirestore(booking);
      await loadUserScopedData();
    }

    await pushNotification({
      dedupeKey: `bk-sub-${booking.id}`,
      recipientId: booking.propertyOwnerId,
      recipientRole: 'supply',
      category: 'bookings',
      title: `New booking request ${booking.referenceId}`,
      message: `${booking.propertyTitle} · ${booking.roomLabel} requested for ${booking.moveInDate}.`,
      recordId: booking.id,
      targetScreen: 'bookings',
      isPreviewOnly: isSeed,
    });
    void logEvent({
      eventName: 'booking_request_submitted',
      propertyId: booking.propertyId,
      ownerId: booking.propertyOwnerId,
      bookingRef: booking.referenceId,
    });
    showToast(`Booking request submitted (${referenceId})`);
    return booking;
  };

  const handleTransitionBooking = async (params: {
    booking: BookingRequest;
    nextStatus: BookingStatus;
    reason: string;
    offer?: BookingOffer;
    confirmationReference?: string;
    inventoryChecked?: boolean;
    stayCompleted?: boolean;
  }) => {
    if (!user) return;
    const role: 'student' | 'provider' = workspace === 'supply' ? 'provider' : 'student';
    const check = canTransitionBooking(params.booking.status, params.nextStatus, role, {
      inventoryChecked: params.inventoryChecked ?? Boolean(params.booking.inventoryCheckedAt),
    });
    if (!check.allowed) throw new Error(check.reason || 'Transition not allowed.');

    // V11 Capacity & overlap check before confirming
    if (params.booking.status !== 'confirmed' && params.nextStatus === 'confirmed') {
      const prop = [...verifiableProperties, ...catalogProperties].find((p) => p.id === params.booking.propertyId);
      if (prop) {
        const cap = checkBookingConfirmationCapacity({
          booking: params.booking,
          property: prop,
          rooms: prop.rooms || [],
          allBookings: combinedOwnerBookings,
          maintenanceBlocks: combinedMaintBlocks,
        });
        if (!cap.allowed) throw new Error(cap.error || 'No remaining room capacity for these dates.');
      }
    }

    const nowIso = new Date().toISOString();
    const nextHistory = [
      ...params.booking.statusHistory.slice(-(FIELD_LIMITS.statusHistoryMax - 1)),
      {
        status: params.nextStatus,
        timestamp: nowIso,
        actorRole: role,
        actorName: user.displayName || undefined,
        ...(params.reason.trim() ? { reason: params.reason.trim() } : {}),
      },
    ];
    const patch: Partial<BookingRequest> = {
      status: params.nextStatus,
      ...(params.reason.trim() ? { lastReason: params.reason.trim() } : {}),
      ...(params.offer ? { offer: params.offer } : {}),
      ...(params.confirmationReference ? { confirmationReference: params.confirmationReference } : {}),
      ...(params.inventoryChecked ? { inventoryCheckedAt: nowIso } : {}),
      ...(params.stayCompleted ? { stayCompleted: true } : {}),
      statusHistory: nextHistory,
      lastUpdatedAt: nowIso,
    };

    if (params.booking.isPreviewOnly) {
      setPreviewBookings((prev) => {
        const next = prev.map((b) => (b.id === params.booking.id ? { ...b, ...patch } : b));
        saveLocalList(LOCAL_V6_BOOKINGS_KEY, next);
        return next;
      });
      // Mirror inventory decrement/release on preview seed items
      const isConfirming = params.booking.status !== 'confirmed' && params.nextStatus === 'confirmed';
      const isReleasing = params.booking.status === 'confirmed' && ['cancelled', 'rejected', 'expired'].includes(params.nextStatus);
      if (isConfirming || isReleasing) {
        const prop = catalogProperties.find((p) => p.id === params.booking.propertyId);
        if (prop) {
          const prevAvail = Math.max(0, prop.availableUnits);
          const nextAvail = isConfirming ? Math.max(0, prevAvail - 1) : Math.min(prop.totalUnits, prevAvail + 1);
          persistOverrides((prev) => ({
            ...prev,
            [prop.id]: { ...prev[prop.id], availableUnits: nextAvail, lastConfirmedDate: nowIso },
          }));
          const hist: AvailabilityHistoryEntry = {
            id: `av-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            propertyId: prop.id,
            ownerId: params.booking.propertyOwnerId,
            propertyTitle: prop.title,
            roomLabel: params.booking.roomLabel,
            dateRangeLabel: params.booking.moveOutDate ? `${params.booking.moveInDate} → ${params.booking.moveOutDate}` : `From ${params.booking.moveInDate}`,
            previousAvailable: prevAvail,
            newAvailable: nextAvail,
            totalInventory: prop.totalUnits,
            changeType: isConfirming ? 'booking_confirmed' : 'booking_released',
            reason: `${isConfirming ? 'Confirmed' : 'Released'} ${params.booking.referenceId}`,
            updatedByUid: user.uid,
            updatedByName: user.displayName || 'Provider',
            updatedAtIso: nowIso,
            isPreviewOnly: true,
          };
          setPreviewAvailHistory((prev) => {
            const next = [hist, ...prev].slice(0, 150);
            saveLocalList(LOCAL_V11_HISTORY_KEY, next);
            return next;
          });
        }
      }
    } else {
      await transitionBookingWithInventoryTransaction({
        booking: params.booking,
        nextStatus: params.nextStatus,
        actorUid: user.uid,
        actorName: user.displayName || 'Provider',
        actorRole: role,
        reason: params.reason,
        offer: params.offer,
        confirmationReference: params.confirmationReference,
        inventoryChecked: params.inventoryChecked,
        stayCompleted: params.stayCompleted,
        statusHistory: nextHistory,
        nowIso,
      });
      await Promise.all([loadUserScopedData(), loadPublicCatalog()]);
    }

    await pushNotification({
      dedupeKey: `bk-${params.booking.id}-${params.nextStatus}-${nowIso.slice(0, 16)}`,
      recipientId: role === 'student' ? params.booking.propertyOwnerId : params.booking.studentId,
      recipientRole: role === 'student' ? 'supply' : 'student',
      category: 'bookings',
      title: `Booking ${params.booking.referenceId}: ${params.nextStatus.replace(/_/g, ' ')}`,
      message: `${params.booking.propertyTitle}${params.reason.trim() ? ` — ${params.reason.trim()}` : ''}`,
      recordId: params.booking.id,
      targetScreen: role === 'student' ? 'bookings' : 'booking_detail',
      isPreviewOnly: params.booking.isPreviewOnly,
    });
    if (params.nextStatus === 'confirmed') {
      void logEvent({ eventName: 'booking_confirmed', propertyId: params.booking.propertyId, ownerId: params.booking.propertyOwnerId, bookingRef: params.booking.referenceId });
    } else if (role === 'student' && params.nextStatus === 'rejected') {
      void logEvent({ eventName: 'booking_offer_responded', propertyId: params.booking.propertyId, ownerId: params.booking.propertyOwnerId, bookingRef: params.booking.referenceId });
    }
    showToast(`Booking updated to ${params.nextStatus.replace(/_/g, ' ')}`);
  };

  // V11 Availability Calendar handlers
  const handleSaveRoomAvailability = async (payload: {
    property: PropertyListing;
    roomLabel: string;
    roomId?: string;
    dateRangeLabel: string;
    previousAvailable: number;
    newAvailable: number;
    totalInventory: number;
    reason: string;
    changeType: 'manual_update' | 'bulk_update';
  }) => {
    if (!user) throw new Error('Sign in required to update availability.');
    const nowIso = new Date().toISOString();
    const isSeed = Boolean(payload.property.isDemoSeed);
    const rooms = payload.property.rooms || [];
    const nextRooms = rooms.map((r) => ({
      id: r.id,
      availableUnits: r.label === payload.roomLabel ? payload.newAvailable : r.availableUnits,
      weeklyRent: r.weeklyRent,
      roomStatus: (r.label === payload.roomLabel ? (payload.newAvailable <= 0 ? 'sold_out' : payload.newAvailable <= 2 ? 'limited' : 'available') : r.roomStatus) as QuickInventorySavePayload['rooms'][number]['roomStatus'],
    }));
    const nextTotalAvail = nextRooms.length > 0
      ? nextRooms.reduce((s, r) => s + r.availableUnits, 0)
      : payload.newAvailable;

    await handleQuickSaveInventory({
      propertyId: payload.property.id,
      isDemoSeed: isSeed,
      availableUnits: Math.min(payload.property.totalUnits, nextTotalAvail),
      totalUnits: payload.property.totalUnits,
      weeklyRent: payload.property.weeklyRent,
      intakeLabel: payload.property.intakeLabel,
      availabilityStatus: nextTotalAvail <= 0 ? 'unconfirmed' : nextTotalAvail <= 5 ? 'limited' : 'available',
      lastConfirmedDate: nowIso,
      rooms: nextRooms,
    });

    const hist: AvailabilityHistoryEntry = {
      id: `av-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      propertyId: payload.property.id,
      ownerId: user.uid,
      propertyTitle: payload.property.title,
      ...(payload.roomId ? { roomId: payload.roomId } : {}),
      roomLabel: payload.roomLabel,
      dateRangeLabel: payload.dateRangeLabel,
      previousAvailable: payload.previousAvailable,
      newAvailable: payload.newAvailable,
      totalInventory: payload.totalInventory,
      changeType: payload.changeType,
      reason: payload.reason,
      updatedByUid: user.uid,
      updatedByName: user.displayName || 'Provider',
      updatedAtIso: nowIso,
      isPreviewOnly: isSeed,
    };

    if (isSeed) {
      setPreviewAvailHistory((prev) => {
        const next = [hist, ...prev].slice(0, 150);
        saveLocalList(LOCAL_V11_HISTORY_KEY, next);
        return next;
      });
    } else {
      await saveAvailabilityHistoryFirestore(hist);
      await loadUserScopedData();
    }
  };

  const handleSaveMaintenanceBlock = async (payload: {
    existingId?: string;
    property: PropertyListing;
    roomLabel: string;
    roomId?: string;
    unitsBlocked: number;
    startDate: string;
    endDate: string;
    reason: string;
    internalNotes?: string;
  }) => {
    if (!user) throw new Error('Sign in required to manage maintenance blocks.');
    const nowIso = new Date().toISOString();
    const isSeed = Boolean(payload.property.isDemoSeed);
    const id = payload.existingId || `mb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const block: MaintenanceBlock = {
      id,
      propertyId: payload.property.id,
      ownerId: user.uid,
      propertyTitle: payload.property.title,
      ...(payload.roomId ? { roomId: payload.roomId } : {}),
      roomLabel: payload.roomLabel,
      unitsBlocked: payload.unitsBlocked,
      startDate: payload.startDate,
      endDate: payload.endDate,
      reason: payload.reason,
      ...(payload.internalNotes ? { internalNotes: payload.internalNotes } : {}),
      createdBy: user.displayName || user.email || 'Provider',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      isPreviewOnly: isSeed,
    };

    if (isSeed) {
      setPreviewMaintBlocks((prev) => {
        const next = payload.existingId ? prev.map((b) => (b.id === id ? block : b)) : [block, ...prev];
        saveLocalList(LOCAL_V11_BLOCKS_KEY, next);
        return next;
      });
    } else {
      if (payload.existingId) {
        await updateMaintenanceBlockFirestore(id, block);
      } else {
        await saveMaintenanceBlockFirestore(block);
      }
      await loadUserScopedData();
    }

    const hist: AvailabilityHistoryEntry = {
      id: `av-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      propertyId: payload.property.id,
      ownerId: user.uid,
      propertyTitle: payload.property.title,
      roomLabel: payload.roomLabel,
      dateRangeLabel: `${payload.startDate} → ${payload.endDate}`,
      previousAvailable: Math.max(0, payload.property.availableUnits),
      newAvailable: Math.max(0, payload.property.availableUnits - payload.unitsBlocked),
      totalInventory: payload.property.totalUnits,
      changeType: 'maintenance_created',
      reason: `Maintenance block (${payload.unitsBlocked} room): ${payload.reason}`,
      updatedByUid: user.uid,
      updatedByName: user.displayName || 'Provider',
      updatedAtIso: nowIso,
      isPreviewOnly: isSeed,
    };
    if (isSeed) {
      setPreviewAvailHistory((prev) => {
        const next = [hist, ...prev].slice(0, 150);
        saveLocalList(LOCAL_V11_HISTORY_KEY, next);
        return next;
      });
    } else {
      await saveAvailabilityHistoryFirestore(hist).catch(() => {});
    }
    showToast(payload.existingId ? 'Maintenance block updated' : 'Maintenance block created');
  };

  const handleDeleteMaintenanceBlock = async (block: MaintenanceBlock) => {
    if (!user) return;
    const nowIso = new Date().toISOString();
    if (block.isPreviewOnly) {
      setPreviewMaintBlocks((prev) => {
        const next = prev.filter((b) => b.id !== block.id);
        saveLocalList(LOCAL_V11_BLOCKS_KEY, next);
        return next;
      });
    } else {
      await deleteMaintenanceBlockFirestore(block.id);
      await loadUserScopedData();
    }
    const prop = [...verifiableProperties, ...catalogProperties].find((p) => p.id === block.propertyId);
    const total = prop?.totalUnits || 1;
    const prevAvail = prop?.availableUnits || 0;
    const hist: AvailabilityHistoryEntry = {
      id: `av-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      propertyId: block.propertyId,
      ownerId: user.uid,
      propertyTitle: block.propertyTitle,
      roomLabel: block.roomLabel,
      dateRangeLabel: `${block.startDate} → ${block.endDate}`,
      previousAvailable: prevAvail,
      newAvailable: Math.min(total, prevAvail + block.unitsBlocked),
      totalInventory: total,
      changeType: 'maintenance_removed',
      reason: `Removed maintenance block: ${block.reason}`,
      updatedByUid: user.uid,
      updatedByName: user.displayName || 'Provider',
      updatedAtIso: nowIso,
      isPreviewOnly: block.isPreviewOnly,
    };
    if (block.isPreviewOnly) {
      setPreviewAvailHistory((prev) => {
        const next = [hist, ...prev].slice(0, 150);
        saveLocalList(LOCAL_V11_HISTORY_KEY, next);
        return next;
      });
    } else {
      await saveAvailabilityHistoryFirestore(hist).catch(() => {});
    }
    showToast('Maintenance block removed');
  };

  // V7 Support handlers
  const handleCreateTicket = async (payload: {
    booking: BookingRequest;
    category: SupportCategory;
    title: string;
    description: string;
    preferredContact: 'in_app' | 'email_not_configured';
    attachment?: SupportAttachmentMeta;
  }): Promise<SupportTicket> => {
    if (!user) throw new Error('Sign in required to create a support ticket.');
    const nowIso = new Date().toISOString();
    const isSeed = Boolean(payload.booking.isPreviewOnly);
    const ticket: SupportTicket = {
      id: `tk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      ticketRef: generateReference('TK'),
      bookingId: payload.booking.id,
      bookingRef: payload.booking.referenceId,
      studentId: user.uid,
      studentName: payload.booking.studentName,
      propertyId: payload.booking.propertyId,
      propertyOwnerId: payload.booking.propertyOwnerId,
      propertyTitle: payload.booking.propertyTitle,
      category: payload.category,
      title: payload.title.trim(),
      description: payload.description.trim(),
      preferredContact: payload.preferredContact,
      ...(payload.attachment ? { attachment: payload.attachment } : {}),
      status: 'open',
      messages: [
        {
          id: `msg-${Date.now().toString(36)}`,
          senderRole: 'student',
          senderName: payload.booking.studentName,
          body: payload.description.trim(),
          timestamp: nowIso,
          statusChangeTo: 'open',
          isSimulated: true,
        },
      ],
      createdAtIso: nowIso,
      lastUpdatedIso: nowIso,
      isPreviewOnly: isSeed,
    };

    if (isSeed) {
      setPreviewTickets((prev) => {
        const next = [ticket, ...prev];
        saveLocalList(LOCAL_V7_TICKETS_KEY, next);
        return next;
      });
    } else {
      await saveSupportTicketFirestore(ticket);
      await loadUserScopedData();
    }
    await pushNotification({
      dedupeKey: `tk-open-${ticket.id}`,
      recipientId: ticket.propertyOwnerId,
      recipientRole: 'supply',
      category: 'support',
      title: `Support ticket ${ticket.ticketRef}`,
      message: `${ticket.title} (${ticket.bookingRef})`,
      recordId: ticket.id,
      targetScreen: 'support',
      isPreviewOnly: isSeed,
    });
    void logEvent({ eventName: 'support_ticket_created', propertyId: ticket.propertyId, ownerId: ticket.propertyOwnerId, bookingRef: ticket.bookingRef });
    showToast(`Support ticket ${ticket.ticketRef} created`);
    return ticket;
  };

  const handleReplyTicket = async (params: {
    ticket: SupportTicket;
    body: string;
    nextStatus?: SupportTicketStatus;
    assignedTo?: string;
    routedToProvider?: boolean;
    resolutionSummary?: string;
  }) => {
    if (!user) return;
    const role: 'student' | 'provider' = workspace === 'supply' ? 'provider' : 'student';
    const nowIso = new Date().toISOString();
    const nextStatus = params.nextStatus || params.ticket.status;
    const nextMessages = [
      ...params.ticket.messages,
      {
        id: `msg-${Date.now().toString(36)}`,
        senderRole: role,
        senderName: user.displayName || role,
        body: params.body,
        timestamp: nowIso,
        statusChangeTo: nextStatus,
        isSimulated: true,
      },
    ];
    const patch: Partial<SupportTicket> = {
      status: nextStatus,
      messages: nextMessages,
      lastUpdatedIso: nowIso,
      ...(params.assignedTo ? { assignedTo: params.assignedTo } : {}),
      ...(params.routedToProvider !== undefined ? { routedToProvider: params.routedToProvider } : {}),
      ...(params.resolutionSummary ? { resolutionSummary: params.resolutionSummary } : {}),
    };
    if (params.ticket.isPreviewOnly) {
      setPreviewTickets((prev) => {
        const next = prev.map((t) => (t.id === params.ticket.id ? { ...t, ...patch } : t));
        saveLocalList(LOCAL_V7_TICKETS_KEY, next);
        return next;
      });
    } else {
      await updateSupportTicketFirestore(params.ticket.id, patch);
      await loadUserScopedData();
    }
    await pushNotification({
      dedupeKey: `tk-reply-${params.ticket.id}-${nowIso.slice(0, 16)}`,
      recipientId: role === 'student' ? params.ticket.propertyOwnerId : params.ticket.studentId,
      recipientRole: role === 'student' ? 'supply' : 'student',
      category: 'support',
      title: `Support update ${params.ticket.ticketRef}`,
      message: params.body.slice(0, 120),
      recordId: params.ticket.id,
      targetScreen: 'support',
      isPreviewOnly: params.ticket.isPreviewOnly,
    });
    showToast(`Ticket ${params.ticket.ticketRef} updated`);
  };

  // V8 Review handlers
  const handleSubmitReview = async (payload: {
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
  }) => {
    if (!user) throw new Error('Sign in required to submit a review.');
    const eligibility = checkReviewEligibility({
      booking: payload.booking,
      studentId: user.uid,
      existingReviews: combinedStudentReviews,
    });
    if (!eligibility.eligible) throw new Error(eligibility.reason || 'Booking is not eligible for review.');
    const nowIso = new Date().toISOString();
    const isSeed = Boolean(payload.booking.isPreviewOnly);
    const review: PropertyReview = {
      id: payload.booking.id,
      bookingId: payload.booking.id,
      bookingRef: payload.booking.referenceId,
      propertyId: payload.booking.propertyId,
      propertyOwnerId: payload.booking.propertyOwnerId,
      propertyTitle: payload.booking.propertyTitle,
      studentId: user.uid,
      reviewerDisplayName: payload.isAnonymous ? 'Anonymous Student' : (user.displayName?.split(' ')[0] || 'Student'),
      isAnonymous: payload.isAnonymous,
      verificationLabel: 'Verified Stay',
      overallRating: payload.overallRating,
      roomAccuracy: payload.roomAccuracy,
      cleanliness: payload.cleanliness,
      facilities: payload.facilities,
      locationExperience: payload.locationExperience,
      communicationSupport: payload.communicationSupport,
      valueForMoney: payload.valueForMoney,
      comment: payload.comment,
      status: 'submitted',
      moderationHistory: [{ status: 'submitted', timestamp: nowIso, actorRole: 'student', note: 'Submitted for admin moderation.' }],
      submittedAt: nowIso,
      lastUpdatedAt: nowIso,
      isPreviewOnly: isSeed,
    };
    if (isSeed) {
      setPreviewReviews((prev) => {
        const next = [review, ...prev.filter((r) => r.bookingId !== review.bookingId)];
        saveLocalList(LOCAL_V8_REVIEWS_KEY, next);
        return next;
      });
    } else {
      await saveReviewFirestore(review);
      await loadUserScopedData();
    }
    void logEvent({ eventName: 'review_submitted', propertyId: review.propertyId, ownerId: review.propertyOwnerId, bookingRef: review.bookingRef });
    showToast('Review submitted for admin moderation');
  };

  const handleRespondReview = async (review: PropertyReview, response: string) => {
    const nowIso = new Date().toISOString();
    const patch = { providerResponse: response, providerRespondedAt: nowIso, lastUpdatedAt: nowIso };
    if (review.isPreviewOnly) {
      setPreviewReviews((prev) => {
        const next = prev.map((r) => (r.id === review.id ? { ...r, ...patch } : r));
        saveLocalList(LOCAL_V8_REVIEWS_KEY, next);
        return next;
      });
    } else {
      await updateReviewFirestore(review.id, patch);
      await Promise.all([loadUserScopedData(), loadPublicCatalog()]);
    }
    showToast('Provider response posted');
  };

  const handleReportReview = async (review: PropertyReview, reason: string) => {
    const patch = { reportedByProvider: true, reportReason: reason, lastUpdatedAt: new Date().toISOString() };
    if (review.isPreviewOnly) {
      setPreviewReviews((prev) => {
        const next = prev.map((r) => (r.id === review.id ? { ...r, ...patch } : r));
        saveLocalList(LOCAL_V8_REVIEWS_KEY, next);
        return next;
      });
    } else {
      await updateReviewFirestore(review.id, patch);
      await loadUserScopedData();
    }
    showToast('Review flagged for admin policy review');
  };

  const handleSelectProperty = async (property: PropertyListing) => {
    setSelectedPropertyId(property.id);
    void logEvent({ eventName: 'property_viewed', propertyId: property.id, ownerId: property.ownerId });
    if (property.isDemoSeed) {
      setSelectedRooms(property.rooms || []);
      return;
    }
    try {
      const rooms = await fetchPropertyRooms(property.id);
      setSelectedRooms(rooms);
    } catch {
      setSelectedRooms(property.rooms || []);
    }
  };

  useEffect(() => {
    if (selectedProperty && selectedProperty.isDemoSeed) {
      setSelectedRooms(selectedProperty.rooms || []);
    }
  }, [selectedProperty]);

  const handleToggleSave = async (propertyId: string) => {
    const currentUnique = Array.from(new Set(savedIds));
    const alreadySaved = currentUnique.includes(propertyId);
    const next = alreadySaved
      ? currentUnique.filter((id) => id !== propertyId)
      : Array.from(new Set([...currentUnique, propertyId])).slice(0, FIELD_LIMITS.savedPropertiesMax);

    if (user && profile) {
      try {
        await updateSavedProperties(user.uid, next);
        refreshProfile({ ...profile, savedPropertyIds: next });
        showToast(alreadySaved ? 'Removed from saved properties' : 'Saved to your account');
      } catch {
        showToast('Could not update saved properties in Firestore. Please try again.');
      }
    } else {
      setLocalSavedIds(next);
      try {
        localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues safely
      }
      showToast(
        alreadySaved
          ? 'Removed from saved properties (browser-only)'
          : 'Saved locally in this browser (sign in to sync)'
      );
    }
    if (!alreadySaved) {
      const prop = catalogProperties.find((p) => p.id === propertyId);
      void logEvent({ eventName: 'property_saved', propertyId, ownerId: prop?.ownerId });
    }
  };

  const handleToggleCompare = (propertyId: string) => {
    const uniquePrev = Array.from(new Set(compareIds));
    if (uniquePrev.includes(propertyId)) {
      const next = uniquePrev.filter((id) => id !== propertyId);
      setCompareIds(next);
      try {
        localStorage.setItem(LOCAL_COMPARE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues safely
      }
      showToast('Removed from comparison');
      return;
    }
    if (uniquePrev.length >= MAX_COMPARE_PROPERTIES) {
      showToast(`Maximum ${MAX_COMPARE_PROPERTIES} properties can be compared. Remove one to add another.`);
      return;
    }
    const next = [...uniquePrev, propertyId];
    setCompareIds(next);
    try {
      localStorage.setItem(LOCAL_COMPARE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues safely
    }
    showToast(
      next.length === MAX_COMPARE_PROPERTIES
        ? `Added to comparison (${next.length}/${MAX_COMPARE_PROPERTIES} — limit reached)`
        : `Added to comparison (${next.length}/${MAX_COMPARE_PROPERTIES})`
    );
    const prop = catalogProperties.find((p) => p.id === propertyId);
    void logEvent({ eventName: 'property_compared', propertyId, ownerId: prop?.ownerId });
  };

  const handleClearCompare = () => {
    setCompareIds([]);
    try {
      localStorage.setItem(LOCAL_COMPARE_KEY, JSON.stringify([]));
    } catch {
      // Ignore storage quota issues safely
    }
    showToast('Comparison cleared');
  };

  const handleQuickSaveInventory = async (payload: QuickInventorySavePayload) => {
    const prevProp = supplyInventoryProperties.find((p) => p.id === payload.propertyId);
    const rentDropped =
      prevProp && payload.weeklyRent < prevProp.weeklyRent
        ? {
            title: prevProp.title,
            oldRent: prevProp.weeklyRent,
            newRent: payload.weeklyRent,
            currency: prevProp.currency,
          }
        : null;

    const emitRentDropIfNeeded = () => {
      if (!rentDropped) return;
      const sym =
        rentDropped.currency === 'EUR'
          ? '€'
          : rentDropped.currency === 'CAD'
          ? 'C$'
          : rentDropped.currency === 'AUD'
          ? 'A$'
          : '£';
      const diff = rentDropped.oldRent - rentDropped.newRent;
      void pushNotification({
        dedupeKey: `rentdrop:${payload.propertyId}:${payload.weeklyRent}:${Date.now().toString(36)}`,
        recipientId: user?.uid || 'preview-student',
        recipientRole: 'student',
        category: 'enquiries',
        title: `Rate dropped on ${rentDropped.title}`,
        message: `Demo alert: Weekly rent decreased by ${sym}${diff}/wk (${sym}${rentDropped.oldRent} → ${sym}${rentDropped.newRent}/wk).`,
        targetScreen: 'search',
        isPreviewOnly: true,
      });
    };

    if (!payload.isDemoSeed && user) {
      await updatePropertyQuickInventory(payload.propertyId, {
        availableUnits: payload.availableUnits,
        totalUnits: payload.totalUnits,
        weeklyRent: payload.weeklyRent,
        intakeLabel: payload.intakeLabel,
        availabilityStatus: payload.availabilityStatus,
        lastConfirmedDate: payload.lastConfirmedDate,
        rooms: payload.rooms,
      });
      await Promise.all([loadUserScopedData(), loadPublicCatalog()]);
      emitRentDropIfNeeded();
      showToast(rentDropped ? 'Inventory saved & Rate Drop demo alert sent' : 'Inventory updated in Firestore');
      return;
    }

    const roomMap: NonNullable<InventoryOverrideEntry['rooms']> = {};
    for (const r of payload.rooms) {
      roomMap[r.id] = {
        availableUnits: r.availableUnits,
        weeklyRent: r.weeklyRent,
        roomStatus: r.roomStatus,
      };
    }
    persistOverrides((prev) => ({
      ...prev,
      [payload.propertyId]: {
        ...prev[payload.propertyId],
        availableUnits: payload.availableUnits,
        totalUnits: payload.totalUnits,
        weeklyRent: payload.weeklyRent,
        intakeLabel: payload.intakeLabel,
        availabilityStatus: payload.availabilityStatus,
        lastConfirmedDate: payload.lastConfirmedDate,
        rooms: roomMap,
      },
    }));
    emitRentDropIfNeeded();
    showToast(
      rentDropped
        ? 'Rent dropped — in-app demo alert added to Notifications'
        : 'Inventory saved & availability confirmed (preview)'
    );
  };

  const handleAddRoom = async (payload: AddRoomPayload) => {
    if (!payload.property.isDemoSeed && user) {
      await addRoomToProperty(payload.property.id, user.uid, {
        label: payload.label,
        roomType: payload.roomType,
        sizeSqm: payload.sizeSqm,
        weeklyRent: payload.weeklyRent,
        availableUnits: payload.availableUnits,
        totalUnits: payload.totalUnits,
        contractWeeks: payload.contractWeeks,
        floorBand: payload.floorBand,
        intakeLabel: payload.intakeLabel,
        roomStatus: payload.roomStatus,
      });
      await Promise.all([loadUserScopedData(), loadPublicCatalog()]);
      showToast(`Added room type "${payload.label}" in Firestore`);
      return;
    }

    const nowIso = new Date().toISOString();
    const previewRoom: RoomInventory = {
      id: `preview-${Date.now()}`,
      propertyId: payload.property.id,
      ownerId: payload.property.ownerId,
      label: payload.label,
      roomType: payload.roomType,
      sizeSqm: payload.sizeSqm,
      weeklyRent: payload.weeklyRent,
      availableUnits: payload.availableUnits,
      totalUnits: payload.totalUnits,
      contractWeeks: payload.contractWeeks,
      floorBand: payload.floorBand,
      intakeLabel: payload.intakeLabel,
      roomStatus: payload.roomStatus,
      lastUpdatedDate: nowIso,
    };

    persistOverrides((prev) => {
      const existing = prev[payload.property.id] || {};
      return {
        ...prev,
        [payload.property.id]: {
          ...existing,
          lastConfirmedDate: nowIso,
          addedRooms: [...(existing.addedRooms || []), previewRoom],
        },
      };
    });
    showToast(`Added room type "${payload.label}" (preview)`);
  };

  const handleUpdateCostClarity = async (payload: CostClaritySavePayload) => {
    if (!payload.property.isDemoSeed && user) {
      await updatePropertyCostClarity(payload.property.id, {
        depositDisclosed: payload.depositDisclosed,
        depositWeeks: payload.depositWeeks,
        bookingFeeDisclosed: payload.bookingFeeDisclosed,
        bookingFee: payload.bookingFee,
        additionalFeesNote: payload.additionalFeesNote,
        missingCosts: payload.missingCosts,
      });
      await Promise.all([loadUserScopedData(), loadPublicCatalog()]);
      showToast('Cost disclosures updated in Firestore');
      return;
    }

    persistOverrides((prev) => ({
      ...prev,
      [payload.property.id]: {
        ...prev[payload.property.id],
        lastConfirmedDate: new Date().toISOString(),
        costClarity: {
          depositDisclosed: payload.depositDisclosed,
          depositWeeks: payload.depositWeeks,
          bookingFeeDisclosed: payload.bookingFeeDisclosed,
          bookingFee: payload.bookingFee,
          additionalFeesNote: payload.additionalFeesNote,
          missingCosts: payload.missingCosts,
        },
      },
    }));
    showToast('Cost disclosures updated (preview)');
  };

  const handleSubmitEnquiry = async (payload: {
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
  }) => {
    if (!user) throw new Error('Sign in required to submit enquiries.');
    if (payload.property.isDemoSeed && dbProperties.length === 0) {
      throw new Error(
        'This starter residence is in preview mode. Add a live property from Supply → Properties to persist enquiries in Firestore.'
      );
    }
    await createEnquiry(user.uid, {
      studentName: payload.studentName,
      studentEmail: payload.studentEmail,
      studentPhone: payload.studentPhone,
      propertyId: payload.property.id,
      propertyOwnerId: payload.property.ownerId,
      propertyTitle: payload.property.title,
      propertyCity: payload.property.city,
      roomLabel: payload.roomLabel,
      intakeTerm: payload.intakeTerm,
      budgetWeekly: payload.budgetWeekly,
      currency: payload.property.currency,
      university: payload.university,
      visaStatus: payload.visaStatus,
      message: payload.message,
    });
    await loadUserScopedData();
    await pushNotification({
      dedupeKey: `enq-sub-${payload.property.id}-${Date.now().toString(36)}`,
      recipientId: payload.property.ownerId,
      recipientRole: 'supply',
      category: 'enquiries',
      title: `New enquiry: ${payload.property.title}`,
      message: `${payload.studentName} enquired about ${payload.roomLabel || 'accommodation'}.`,
      targetScreen: 'enquiries',
    });
    void logEvent({ eventName: 'enquiry_submitted', propertyId: payload.property.id, ownerId: payload.property.ownerId });
    showToast('Enquiry submitted (status: Submitted)');
  };

  const handleOpenSupplyEnquiry = async (enq: StudentEnquiry) => {
    if (!user || enq.status !== 'submitted') return;
    if (enq.propertyOwnerId !== user.uid && !isAdmin) return;
    await markEnquiryViewed(enq);
    await loadUserScopedData();
    showToast('Enquiry marked as Viewed');
  };

  const handleUpdateSupplyEnquiry = async (enq: StudentEnquiry, status: EnquiryStatus, note: string) => {
    if (!user) return;
    await updateEnquiryWithHistory(enq, status, note, 'provider');
    await loadUserScopedData();
    await pushNotification({
      dedupeKey: `enq-upd-${enq.id}-${status}-${new Date().toISOString().slice(0, 16)}`,
      recipientId: enq.studentId,
      recipientRole: 'student',
      category: 'enquiries',
      title: `Enquiry ${ENQUIRY_STATUS_LABELS[status]}`,
      message: `${enq.propertyTitle}${note.trim() ? ` — ${note.trim().slice(0, 100)}` : ''}`,
      recordId: enq.id,
      targetScreen: 'dashboard',
    });
    showToast(`Enquiry marked ${ENQUIRY_STATUS_LABELS[status]} (demo update)`);
  };

  // V4 Property Trust & Verification handlers
  const handleSubmitVerification = async (payload: VerificationSubmitPayload) => {
    if (!user) throw new Error('Sign in required to submit verification.');
    const nowIso = new Date().toISOString();
    const safeSummary =
      payload.transparencyUpdates.summary.trim().length >= 10
        ? payload.transparencyUpdates.summary.trim()
        : payload.property.summary;
    const safeCancellation =
      payload.transparencyUpdates.cancellationPolicy.trim().length >= 5
        ? payload.transparencyUpdates.cancellationPolicy.trim()
        : payload.property.cancellationPolicy;

    const normalizedUpdates = {
      ...payload.transparencyUpdates,
      summary: safeSummary,
      cancellationPolicy: safeCancellation,
    };

    const localPreviewPhotos = normalizedUpdates.gallery.filter((g) => g.source === 'local_preview');

    if (!payload.property.isDemoSeed) {
      if (payload.property.ownerId !== user.uid && !isAdmin) {
        throw new Error('You can only submit verification for properties owned by your account.');
      }
      const existingVer = ownerVerifications.find((v) => v.propertyId === payload.property.id) || null;
      await submitPropertyVerification({
        property: payload.property,
        ownerId: user.uid,
        existingVerification: existingVer,
        transparencyUpdates: normalizedUpdates,
        submissionNotes: payload.submissionNotes,
        supportingDocuments: payload.supportingDocuments,
      });
      if (localPreviewPhotos.length > 0) {
        persistV4Overrides((prev) => ({
          ...prev,
          [payload.property.id]: {
            ...prev[payload.property.id],
            localPreviewPhotos,
          },
        }));
      }
      await Promise.all([loadUserScopedData(), loadPublicCatalog()]);
      showToast(
        localPreviewPhotos.length > 0
          ? 'Submitted for admin review (local device photos saved as browser previews)'
          : 'Submitted for admin review'
      );
      return;
    }

    // Starter catalog preview item: store locally so Student/Supply/Admin V4 flow can be tested without Firestore Storage
    persistV4Overrides((prev) => ({
      ...prev,
      [payload.property.id]: {
        summary: normalizedUpdates.summary,
        distanceSource: normalizedUpdates.distanceSource,
        internetInfo: normalizedUpdates.internetInfo,
        laundryInfo: normalizedUpdates.laundryInfo,
        kitchenInfo: normalizedUpdates.kitchenInfo,
        roomFacilities: normalizedUpdates.roomFacilities,
        buildingFacilities: normalizedUpdates.buildingFacilities,
        contractConditions: normalizedUpdates.contractConditions,
        cancellationPolicy: normalizedUpdates.cancellationPolicy,
        gallery: normalizedUpdates.gallery,
        localPreviewPhotos,
        verificationStatus: 'under_review',
        lastInfoUpdatedDate: nowIso,
      },
    }));

    persistPreviewVerifications((prev) => {
      const existing = prev.find((v) => v.propertyId === payload.property.id) || null;
      const nextHistory: VerificationHistoryItem[] = [
        ...(existing?.history || []).slice(-(FIELD_LIMITS.statusHistoryMax - 1)),
        {
          status: 'under_review',
          timestamp: nowIso,
          actorRole: 'provider',
          note:
            payload.submissionNotes.trim() ||
            (existing
              ? 'Resubmitted listing for admin verification review (preview).'
              : 'Submitted listing for admin verification review (preview).'),
        },
      ];
      const nextRecord: PropertyVerification = {
        propertyId: payload.property.id,
        ownerId: user.uid,
        propertyTitle: payload.property.title,
        providerName: payload.property.providerName,
        city: payload.property.city,
        country: payload.property.country,
        status: 'under_review',
        submissionNotes: payload.submissionNotes.trim(),
        supportingDocuments: payload.supportingDocuments,
        history: nextHistory,
        submittedAt: nowIso,
        lastUpdatedAt: nowIso,
      };
      return existing
        ? prev.map((v) => (v.propertyId === payload.property.id ? nextRecord : v))
        : [...prev, nextRecord];
    });

    showToast('Submitted for admin review (preview)');
  };

  const mySupplyPartner = myPartners.find((p) => p.partnerType === 'supply') || null;
  const uniqueSavedCount = useMemo(() => Array.from(new Set(savedIds)).length, [savedIds]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.city !== DEFAULT_FILTERS.city) count++;
    if (filters.country !== DEFAULT_FILTERS.country) count++;
    if (filters.roomType !== DEFAULT_FILTERS.roomType) count++;
    if (filters.availabilityStatus !== DEFAULT_FILTERS.availabilityStatus) count++;
    if (filters.maxWeeklyInr !== DEFAULT_FILTERS.maxWeeklyInr) count++;
    if (filters.billsIncludedOnly) count++;
    if (filters.visaRefundOnly) count++;
    if (filters.noGuarantorOnly) count++;
    if (filters.installmentsOnly) count++;
    if (filters.availableOnly) count++;
    if (filters.disclosedCostsOnly) count++;
    return count;
  }, [filters]);

  const navClick = (tab: WorkspaceTab, screen?: StudentScreen, supScreen?: SupplyScreen) => {
    setWorkspace(tab);
    if (tab === 'student' && screen) setStudentScreen(screen);
    if (tab === 'supply' && supScreen) setSupplyScreen(supScreen);
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#1E293B]">
      {/* Clean 3-zone Top Bar — Student, Supply & Admin Enquiry Monitoring (no Demand/Partner/Commission portals) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navClick('student', 'landing')}
            className="font-display text-lg font-bold tracking-tight text-[#2563EB] whitespace-nowrap shrink-0 hover:text-[#2563EB] transition-colors"
          >
            StayScope
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              onClick={() => navClick('student', 'search')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#2563EB] ${
                workspace === 'student' && (studentScreen === 'landing' || studentScreen === 'search' || studentScreen === 'details' || studentScreen === 'enquiry')
                  ? 'text-[#2563EB] underline underline-offset-8 decoration-2 decoration-[#2563EB]'
                  : 'text-[#64748B]'
              }`}
            >
              Discover
            </button>
            <button
              onClick={() => navClick('student', 'saved')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#2563EB] ${
                workspace === 'student' && studentScreen === 'saved'
                  ? 'text-[#2563EB] underline underline-offset-8 decoration-2 decoration-[#2563EB]'
                  : 'text-[#64748B]'
              }`}
            >
              Saved{uniqueSavedCount > 0 ? ` (${uniqueSavedCount})` : ''}
            </button>
            <button
              onClick={() => navClick('student', 'compare')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#2563EB] ${
                workspace === 'student' && studentScreen === 'compare'
                  ? 'text-[#2563EB] underline underline-offset-8 decoration-2 decoration-[#2563EB]'
                  : 'text-[#64748B]'
              }`}
            >
              Compare{compareIds.length > 0 ? ` (${compareIds.length}/${MAX_COMPARE_PROPERTIES})` : ''}
            </button>
            <button
              onClick={() => navClick('student', 'dashboard')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#2563EB] ${
                workspace === 'student' && studentScreen === 'dashboard'
                  ? 'text-[#2563EB] underline underline-offset-8 decoration-2 decoration-[#2563EB]'
                  : 'text-[#64748B]'
              }`}
            >
              Student
            </button>
            <button
              onClick={() => navClick('supply', undefined, 'inventory')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#2563EB] ${
                workspace === 'supply'
                  ? 'text-[#2563EB] underline underline-offset-8 decoration-2 decoration-[#2563EB]'
                  : 'text-[#64748B]'
              }`}
            >
              Supply
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => navClick('student', 'search')}
              aria-label="Search accommodation"
              title="Search"
              className={`p-2 rounded-lg transition-colors shrink-0 ${
                workspace === 'student' && studentScreen === 'search'
                  ? 'bg-[#2563EB]/10 text-[#2563EB]'
                  : 'text-[#64748B] hover:text-[#2563EB] hover:bg-slate-100'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navClick('student', 'filters')}
              aria-label={`Filters${activeFilterCount > 0 ? ` (${activeFilterCount} active)` : ''}`}
              title="Filters"
              className={`relative p-2 rounded-lg transition-colors shrink-0 ${
                workspace === 'student' && studentScreen === 'filters'
                  ? 'bg-[#2563EB]/10 text-[#2563EB]'
                  : 'text-[#64748B] hover:text-[#2563EB] hover:bg-slate-100'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {activeFilterCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#10B981] text-white text-[10px] font-bold flex items-center justify-center font-mono">
                  {activeFilterCount > 9 ? '9+' : activeFilterCount}
                </span>
              )}
            </button>
            <NotificationBell
              unreadCount={unreadNotifCount}
              onClick={() => {
                if (workspace === 'supply') {
                  setSupplyScreen('notifications');
                } else {
                  setWorkspace('student');
                  setStudentScreen('notifications');
                }
              }}
            />
            {user ? (
              <>
                <button
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 text-[#1E293B] rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 max-w-[160px] truncate"
                >
                  {user.displayName?.split(' ')[0] || 'Account'}
                </button>
                {accountMenuOpen && (
                  <div className="absolute right-0 top-12 w-56 bg-white border border-slate-200 rounded-xl shadow-sm p-3 z-50">
                    <p className="text-xs font-semibold text-[#1E293B] truncate">{user.displayName || 'StayScope User'}</p>
                    <p className="text-xs text-[#64748B] truncate mt-0.5">{user.email}</p>
                    <button
                      onClick={async () => {
                        setAccountMenuOpen(false);
                        await signOutUser();
                        showToast('Signed out');
                      }}
                      className="w-full mt-3 px-3 py-2 text-xs font-medium text-left text-[#DC2626] hover:bg-red-50 rounded-lg transition-colors"
                    >
                      Sign out
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {signingIn ? 'Signing in...' : 'Sign in'}
              </button>
            )}

            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 text-[#1E293B] hover:bg-slate-100 rounded-lg"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-wrap gap-2">
            <button onClick={() => navClick('student', 'search')} className="px-3 py-2 text-sm font-medium text-[#1E293B] rounded-lg hover:bg-[#F8FAFC]">Discover</button>
            <button onClick={() => navClick('student', 'saved')} className="px-3 py-2 text-sm font-medium text-[#1E293B] rounded-lg hover:bg-[#F8FAFC]">Saved ({uniqueSavedCount})</button>
            <button onClick={() => navClick('student', 'compare')} className="px-3 py-2 text-sm font-medium text-[#1E293B] rounded-lg hover:bg-[#F8FAFC]">Compare ({compareIds.length}/{MAX_COMPARE_PROPERTIES})</button>
            <button onClick={() => navClick('student', 'dashboard')} className="px-3 py-2 text-sm font-medium text-[#1E293B] rounded-lg hover:bg-[#F8FAFC]">Student</button>
            <button onClick={() => navClick('supply', undefined, 'inventory')} className="px-3 py-2 text-sm font-medium text-[#1E293B] rounded-lg hover:bg-[#F8FAFC]">Supply</button>
          </div>
        )}
      </header>

      {authError && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-2.5 text-center text-xs text-[#DC2626]">
          {authError}
        </div>
      )}

      <main className="flex-1">
        {workspace === 'student' && (
          <StudentPortal
            screen={studentScreen}
            onChangeScreen={(s) => {
              setStudentScreen(s);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            properties={catalogProperties}
            selectedProperty={selectedProperty}
            selectedRooms={selectedRooms}
            onSelectProperty={handleSelectProperty}
            filters={filters}
            onChangeFilters={setFilters}
            savedIds={savedIds}
            onToggleSave={handleToggleSave}
            compareIds={compareIds}
            onToggleCompare={handleToggleCompare}
            onClearCompare={handleClearCompare}
            enquiries={studentEnquiries}
            onSubmitEnquiry={handleSubmitEnquiry}
            onUpdatePreferences={async (prefs) => {
              if (!user || !profile) return;
              await updateUserPreferences(user.uid, prefs);
              refreshProfile({ ...profile, ...prefs });
              showToast('Preferences saved');
            }}
            user={user}
            profile={profile}
            signingIn={signingIn}
            onSignIn={signInWithGoogle}
            onOpenSupply={() => navClick('supply', undefined, 'inventory')}
            bookings={combinedStudentBookings}
            selectedBookingId={selectedBookingId}
            onSelectBooking={setSelectedBookingId}
            onSubmitBooking={handleSubmitBooking}
            onTransitionBooking={handleTransitionBooking}
            tickets={combinedStudentTickets}
            supportBookingId={supportBookingId}
            onOpenSupportForBooking={setSupportBookingId}
            onCreateTicket={handleCreateTicket}
            onReplyTicket={handleReplyTicket}
            publishedReviews={combinedPublishedReviews}
            studentReviews={combinedStudentReviews}
            onSubmitReview={handleSubmitReview}
            notifications={combinedNotifications}
            notifPrefs={notifPrefs}
            onChangeNotifPrefs={handleChangeNotifPrefs}
            onMarkNotifRead={handleMarkNotifRead}
            onMarkAllNotifRead={handleMarkAllNotifRead}
            onOpenNotifRecord={handleOpenNotifRecord}
            onTriggerDemoNotif={handleTriggerDemoNotification}
          />
        )}

        {workspace === 'supply' && (
          <SupplyPortal
            screen={supplyScreen}
            onChangeScreen={setSupplyScreen}
            user={user}
            isAdmin={isAdmin}
            signingIn={signingIn}
            onSignIn={signInWithGoogle}
            myPartner={mySupplyPartner}
            inventoryProperties={supplyInventoryProperties}
            verifiableProperties={verifiableProperties}
            verifications={combinedOwnerVerifications}
            supplyEnquiries={supplyEnquiries}
            onRegisterPartner={async (payload) => {
              if (!user) return;
              await submitPartnerApplication(user.uid, payload);
              await loadUserScopedData();
              showToast('Supply registration submitted');
            }}
            onCreateProperty={async (payload) => {
              if (!user) return;
              await createPropertyListing(user.uid, payload, isAdmin);
              await Promise.all([loadUserScopedData(), loadPublicCatalog()]);
              showToast(isAdmin ? 'Listing published' : 'Listing submitted');
            }}
            onQuickSaveInventory={handleQuickSaveInventory}
            onAddRoom={handleAddRoom}
            onUpdateCostClarity={handleUpdateCostClarity}
            onSubmitVerification={handleSubmitVerification}
            onOpenEnquiry={handleOpenSupplyEnquiry}
            onUpdateEnquiry={handleUpdateSupplyEnquiry}
            onInspectAsStudent={(p) => {
              void handleSelectProperty(p);
              navClick('student', 'details');
            }}
            ownerBookings={combinedOwnerBookings}
            onTransitionBooking={handleTransitionBooking}
            ownerTickets={combinedOwnerTickets}
            onReplyTicket={handleReplyTicket}
            ownerReviews={combinedOwnerReviews}
            onRespondReview={handleRespondReview}
            onReportReview={handleReportReview}
            ownerEvents={combinedOwnerEvents}
            notifications={combinedNotifications}
            notifPrefs={notifPrefs}
            onChangeNotifPrefs={handleChangeNotifPrefs}
            onMarkNotifRead={handleMarkNotifRead}
            onMarkAllNotifRead={handleMarkAllNotifRead}
            onOpenNotifRecord={handleOpenNotifRecord}
            onTriggerDemoNotif={handleTriggerDemoNotification}
            maintenanceBlocks={combinedMaintBlocks}
            availabilityHistory={combinedAvailHistory}
            onSaveRoomAvailability={handleSaveRoomAvailability}
            onSaveMaintenanceBlock={handleSaveMaintenanceBlock}
            onDeleteMaintenanceBlock={handleDeleteMaintenanceBlock}
          />
        )}
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#2563EB] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StayScopeApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
