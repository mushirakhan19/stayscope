export type UserRole = 'student' | 'supply' | 'admin';
export type RoomCategory = 'studio' | 'ensuite' | 'shared' | 'apartment';
export type CurrencyCode = 'GBP' | 'EUR' | 'CAD' | 'AUD';
export type PartnerType = 'supply';
export type PartnerStatus = 'pending' | 'approved' | 'rejected';
export type PropertyStatus = 'pending' | 'approved' | 'rejected' | 'archived';

// StayScope V3 exact enquiry statuses
export type EnquiryStatus = 'submitted' | 'viewed' | 'replied' | 'follow_up_needed' | 'closed';
export type VisaStatus = 'applied' | 'approved' | 'planning';

export type AvailabilityStatus = 'available' | 'limited' | 'unconfirmed';
export type RoomAvailabilityStatus = 'available' | 'limited' | 'unconfirmed' | 'sold_out';

export type WorkspaceTab = 'student' | 'supply';
export type StudentScreen =
  | 'landing'
  | 'search'
  | 'filters'
  | 'details'
  | 'enquiry'
  | 'dashboard'
  | 'saved'
  | 'compare'
  | 'bookings'
  | 'booking_detail'
  | 'support'
  | 'reviews'
  | 'notifications';
export type SupplyScreen =
  | 'registration'
  | 'dashboard'
  | 'properties'
  | 'inventory'
  | 'calendar'
  | 'verification'
  | 'enquiries'
  | 'bookings'
  | 'support'
  | 'reviews'
  | 'analytics'
  | 'notifications';
export type AdminScreen =
  | 'enquiries'
  | 'verifications'
  | 'bookings'
  | 'support'
  | 'reviews'
  | 'analytics'
  | 'notifications';

export const MAX_COMPARE_PROPERTIES = 3;

// StayScope V4 — Property Trust & Verification
export type VerificationStatus = 'not_submitted' | 'under_review' | 'verified' | 'changes_required' | 'rejected';
export type PhotoCategory = 'exterior' | 'bedroom' | 'bathroom' | 'kitchen_common';

export interface PropertyPhotoItem {
  id: string;
  category: PhotoCategory;
  caption: string;
  url: string;
  source: 'provider_url' | 'local_preview' | 'catalog';
  uploadedAt?: string;
}

export interface SupportingDocumentItem {
  id: string;
  label: string;
  docType: 'ownership' | 'safety_certificate' | 'floor_plan' | 'policy_pdf' | 'other';
  urlOrRef: string;
  isLocalPreviewOnly?: boolean;
  uploadedAt: string;
}

export interface VerificationHistoryItem {
  status: VerificationStatus;
  timestamp: string;
  actorRole: 'provider' | 'admin';
  note?: string;
}

export interface PropertyVerification {
  propertyId: string;
  ownerId: string;
  propertyTitle: string;
  providerName: string;
  city: string;
  country: string;
  status: VerificationStatus;
  submissionNotes?: string;
  adminFeedback?: string;
  supportingDocuments: SupportingDocumentItem[];
  history: VerificationHistoryItem[];
  submittedAt: string;
  lastUpdatedAt: string;
  reviewedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const ADMIN_EMAIL = 'mushirakhan85@gmail.com';
export const STALE_THRESHOLD_DAYS = 7;

export const FIELD_LIMITS = {
  idMax: 128,
  nameMax: 100,
  orgMax: 140,
  emailMax: 160,
  phoneMax: 30,
  cityMax: 80,
  countryMax: 60,
  titleMax: 120,
  summaryMax: 600,
  policyMax: 300,
  messageMax: 1000,
  noteMax: 500,
  urlMax: 400,
  amenitiesMax: 12,
  missingCostsMax: 6,
  statusHistoryMax: 30,
  galleryMax: 12,
  supportingDocsMax: 8,
  savedPropertiesMax: 30,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  targetCity?: string;
  intakeTerm?: string;
  savedPropertyIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PartnerApplication {
  id: string;
  ownerId: string;
  partnerType: 'supply';
  organizationName: string;
  contactName: string;
  contactEmail: string;
  phone: string;
  city: string;
  country: string;
  website?: string;
  portfolioSize: string;
  status: PartnerStatus;
  notes?: string;
  commissionRatePct: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomInventory {
  id: string;
  propertyId: string;
  ownerId: string;
  label: string;
  roomType: RoomCategory;
  sizeSqm: number;
  weeklyRent: number;
  availableUnits: number;
  totalUnits: number;
  contractWeeks: number;
  floorBand: string;
  intakeLabel: string;
  roomStatus?: RoomAvailabilityStatus;
  lastUpdatedDate?: string;
  updatedAt?: unknown;
}

export interface PropertyListing {
  id: string;
  ownerId: string;
  providerName: string;
  title: string;
  city: string;
  country: string;
  neighborhood: string;
  nearestUniversity: string;
  walkMinutes: number;
  roomType: RoomCategory;
  currency: CurrencyCode;
  weeklyRent: number;
  depositWeeks: number;
  depositDisclosed?: boolean;
  bookingFee: number;
  bookingFeeDisclosed?: boolean;
  additionalFeesNote?: string;
  missingCosts?: string[];
  billsIncluded: boolean;
  estimatedMonthlyUtilities: number;
  cancellationPolicy: string;
  visaRefundPolicy: boolean;
  guarantorRequired: boolean;
  installmentsAllowed: boolean;
  availableUnits: number;
  totalUnits: number;
  availabilityStatus?: AvailabilityStatus;
  lastConfirmedDate?: string;
  intakeLabel: string;
  contractWeeks: number;
  commissionPct: number;
  imageUrl: string;
  summary: string;
  amenities: string[];
  status: PropertyStatus;
  isDemoSeed?: boolean;
  rooms?: RoomInventory[];
  // V4 Transparency & Verification fields (public, zero private documents)
  verificationStatus?: VerificationStatus;
  verifiedAt?: string;
  lastInfoUpdatedDate?: string;
  distanceSource?: string;
  internetInfo?: string;
  laundryInfo?: string;
  kitchenInfo?: string;
  roomFacilities?: string[];
  buildingFacilities?: string[];
  contractConditions?: string;
  gallery?: PropertyPhotoItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EnquiryHistoryItem {
  status: EnquiryStatus;
  timestamp: string;
  actorRole: 'student' | 'provider' | 'admin';
  note?: string;
}

export interface StudentEnquiry {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  propertyId: string;
  propertyOwnerId: string;
  propertyTitle: string;
  propertyCity: string;
  roomLabel: string;
  intakeTerm: string;
  budgetWeekly: number;
  currency: CurrencyCode;
  university: string;
  visaStatus: VisaStatus;
  message: string;
  status: EnquiryStatus;
  providerNote?: string;
  statusHistory: EnquiryHistoryItem[];
  submittedDate: string;
  lastUpdatedDate: string;
  viewedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SearchFilters {
  query: string;
  city: string;
  country: string;
  roomType: 'all' | RoomCategory;
  availabilityStatus: 'all' | AvailabilityStatus;
  maxWeeklyInr: number;
  billsIncludedOnly: boolean;
  visaRefundOnly: boolean;
  noGuarantorOnly: boolean;
  installmentsOnly: boolean;
  availableOnly: boolean;
  disclosedCostsOnly: boolean;
  sortBy: 'rent_asc' | 'rent_desc' | 'walk_asc' | 'freshness';
}

export const DEFAULT_FILTERS: SearchFilters = {
  query: '',
  city: 'all',
  country: 'all',
  roomType: 'all',
  availabilityStatus: 'all',
  maxWeeklyInr: 60000,
  billsIncludedOnly: false,
  visaRefundOnly: false,
  noGuarantorOnly: false,
  installmentsOnly: false,
  availableOnly: false,
  disclosedCostsOnly: false,
  sortBy: 'rent_asc',
};

export const ROOM_TYPE_LABELS: Record<RoomCategory, string> = {
  studio: 'Private Studio',
  ensuite: 'En-suite Room',
  shared: 'Shared Apartment',
  apartment: '1-Bed Apartment',
};

export const AVAILABILITY_LABELS: Record<AvailabilityStatus, string> = {
  available: 'Available',
  limited: 'Limited',
  unconfirmed: 'Unconfirmed',
};

export const ROOM_AVAILABILITY_LABELS: Record<RoomAvailabilityStatus, string> = {
  available: 'Available',
  limited: 'Limited',
  unconfirmed: 'Unconfirmed',
  sold_out: 'Sold out',
};

export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = {
  submitted: 'Submitted',
  viewed: 'Viewed',
  replied: 'Replied',
  follow_up_needed: 'Follow-up Needed',
  closed: 'Closed',
};

export const ENQUIRY_STATUS_DESCRIPTIONS: Record<EnquiryStatus, string> = {
  submitted: 'Enquiry has been created and is waiting for the provider to open it.',
  viewed: 'Provider has opened this enquiry.',
  replied: 'Provider has recorded a response note.',
  follow_up_needed: 'Further communication or documents are needed.',
  closed: 'Enquiry is no longer active. An enquiry does not confirm a booking.',
};

export const ENQUIRY_STAGE_ORDER: EnquiryStatus[] = [
  'submitted',
  'viewed',
  'replied',
  'follow_up_needed',
  'closed',
];

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  not_submitted: 'Not Submitted',
  under_review: 'Under Review',
  verified: 'Verified',
  changes_required: 'Changes Required',
  rejected: 'Rejected',
};

export const VERIFICATION_STATUS_DESCRIPTIONS: Record<VerificationStatus, string> = {
  not_submitted: 'Provider has not submitted this listing for verification review. Information is self-declared.',
  under_review: 'Submitted for admin document and listing review. Not yet verified.',
  verified: 'Reviewed and approved by a StayScope admin based on submitted listing info and photos (not a physical on-site inspection).',
  changes_required: 'Admin requested updates or missing details before this listing can be approved.',
  rejected: 'Submission did not meet verification review requirements.',
};

export const PHOTO_CATEGORY_LABELS: Record<PhotoCategory, string> = {
  exterior: 'Property Exterior',
  bedroom: 'Bedroom',
  bathroom: 'Bathroom',
  kitchen_common: 'Kitchen & Common Area',
};

export const SUPPORTING_DOC_LABELS: Record<SupportingDocumentItem['docType'], string> = {
  ownership: 'Ownership / Management Proof',
  safety_certificate: 'Fire / Safety Certificate',
  floor_plan: 'Floor Plan / Layout',
  policy_pdf: 'Tenancy / Cancellation Policy',
  other: 'Other Supporting Document',
};

// ============================================================
// StayScope V6 — Booking Request & Booking Management
// ============================================================
export type BookingStatus =
  | 'request_submitted'
  | 'under_review'
  | 'more_info_required'
  | 'offer_sent'
  | 'awaiting_student_decision'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'expired';

export interface BookingHistoryItem {
  status: BookingStatus;
  timestamp: string;
  actorRole: 'student' | 'provider' | 'admin';
  actorName?: string;
  reason?: string;
}

export interface BookingOffer {
  weeklyRent: number;
  monthlyRent: number;
  currency: CurrencyCode;
  depositAmount: number | null;
  additionalFeesAmount: number | null;
  billsIncluded: boolean;
  termsSummary: string;
  validUntil: string;
  sentAt: string;
  confirmationReference?: string;
}

export interface BookingRequest {
  id: string;
  referenceId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  propertyId: string;
  propertyOwnerId: string;
  propertyTitle: string;
  propertyCity: string;
  propertyCountry: string;
  providerName: string;
  roomLabel: string;
  roomType: RoomCategory;
  moveInDate: string;
  moveOutDate?: string;
  occupants: number;
  requirements?: string;
  currency: CurrencyCode;
  quotedWeeklyRent: number | null;
  quotedDepositLocal: number | null;
  quotedBookingFeeLocal: number | null;
  billsIncluded: boolean;
  cancellationPolicy: string;
  status: BookingStatus;
  offer?: BookingOffer;
  confirmationReference?: string;
  stayCompleted?: boolean;
  inventoryCheckedAt?: string;
  lastReason?: string;
  statusHistory: BookingHistoryItem[];
  submittedAt: string;
  lastUpdatedAt: string;
  isPreviewOnly?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  request_submitted: 'Request Submitted',
  under_review: 'Under Review',
  more_info_required: 'More Information Required',
  offer_sent: 'Offer Sent',
  awaiting_student_decision: 'Awaiting Student Decision',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

// ============================================================
// StayScope V7 — Post-Booking Student Support
// ============================================================
export type SupportCategory =
  | 'check_in'
  | 'room_mismatch'
  | 'facilities_maintenance'
  | 'payment_billing'
  | 'contract_docs'
  | 'cancellation_refund'
  | 'general';

export type SupportTicketStatus =
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'waiting_for_student'
  | 'waiting_for_provider'
  | 'resolved'
  | 'closed';

export interface SupportMessageItem {
  id: string;
  senderRole: 'student' | 'provider' | 'admin';
  senderName: string;
  body: string;
  timestamp: string;
  statusChangeTo?: SupportTicketStatus;
  isSimulated?: boolean;
}

export interface SupportAttachmentMeta {
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  isLocalMetadataOnly: boolean;
}

export interface SupportTicket {
  id: string;
  ticketRef: string;
  bookingId: string;
  bookingRef: string;
  studentId: string;
  studentName: string;
  propertyId: string;
  propertyOwnerId: string;
  propertyTitle: string;
  category: SupportCategory;
  title: string;
  description: string;
  preferredContact: 'in_app' | 'email_not_configured';
  attachment?: SupportAttachmentMeta;
  status: SupportTicketStatus;
  assignedTo?: string;
  routedToProvider?: boolean;
  resolutionSummary?: string;
  messages: SupportMessageItem[];
  createdAtIso: string;
  lastUpdatedIso: string;
  isPreviewOnly?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const SUPPORT_CATEGORY_LABELS: Record<SupportCategory, string> = {
  check_in: 'Check-in & Move-in Assistance',
  room_mismatch: 'Room or Property Mismatch',
  facilities_maintenance: 'Facilities & Maintenance',
  payment_billing: 'Payment or Billing Query',
  contract_docs: 'Contract or Documentation Query',
  cancellation_refund: 'Cancellation or Refund Query',
  general: 'General Accommodation Support',
};

export const SUPPORT_STATUS_LABELS: Record<SupportTicketStatus, string> = {
  open: 'Open',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  waiting_for_student: 'Waiting for Student',
  waiting_for_provider: 'Waiting for Provider',
  resolved: 'Resolved',
  closed: 'Closed',
};

// ============================================================
// StayScope V8 — Verified Reviews & Student Feedback
// ============================================================
export type ReviewStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'published'
  | 'changes_requested'
  | 'rejected'
  | 'hidden';

export interface ReviewModerationEntry {
  status: ReviewStatus;
  timestamp: string;
  actorRole: 'student' | 'admin' | 'provider';
  note?: string;
}

export interface PropertyReview {
  id: string;
  bookingId: string;
  bookingRef: string;
  propertyId: string;
  propertyOwnerId: string;
  propertyTitle: string;
  studentId: string;
  reviewerDisplayName: string;
  isAnonymous: boolean;
  verificationLabel: 'Verified Stay' | 'Verified Booking';
  overallRating: number;
  roomAccuracy: number;
  cleanliness: number;
  facilities: number;
  locationExperience: number;
  communicationSupport: number;
  valueForMoney: number;
  comment: string;
  status: ReviewStatus;
  adminFeedback?: string;
  providerResponse?: string;
  providerRespondedAt?: string;
  reportedByProvider?: boolean;
  reportReason?: string;
  moderationHistory: ReviewModerationEntry[];
  submittedAt: string;
  lastUpdatedAt: string;
  isPreviewOnly?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under Review',
  published: 'Published',
  changes_requested: 'Changes Requested',
  rejected: 'Rejected',
  hidden: 'Hidden',
};

// ============================================================
// StayScope V9 — Notifications & Reminders
// ============================================================
export type NotificationCategory = 'enquiries' | 'bookings' | 'support' | 'reviews' | 'verification';

export interface AppNotification {
  id: string;
  dedupeKey: string;
  recipientId: string;
  recipientRole: UserRole;
  category: NotificationCategory;
  title: string;
  message: string;
  recordId?: string;
  targetScreen: string;
  read: boolean;
  createdAtIso: string;
  readAtIso?: string;
  deliveryChannel: 'in_app';
  isPreviewOnly?: boolean;
  createdAt?: unknown;
}

export interface NotificationPreferences {
  enquiries: boolean;
  bookings: boolean;
  support: boolean;
  reviews: boolean;
  verification: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enquiries: true,
  bookings: true,
  support: true,
  reviews: true,
  verification: true,
};

// ============================================================
// StayScope V10 — Product Analytics & Performance Dashboard
// ============================================================
export type AnalyticsEventName =
  | 'search_performed'
  | 'property_viewed'
  | 'property_saved'
  | 'property_compared'
  | 'enquiry_submitted'
  | 'booking_request_submitted'
  | 'booking_offer_viewed'
  | 'booking_offer_responded'
  | 'booking_confirmed'
  | 'support_ticket_created'
  | 'review_submitted';

export interface AnalyticsEventRecord {
  id: string;
  dedupeKey: string;
  eventName: AnalyticsEventName;
  actorPseudoId: string;
  userRole: UserRole | 'guest';
  sessionId: string;
  propertyId?: string;
  ownerId?: string;
  bookingRef?: string;
  timestamp: string;
  isLocalOnly?: boolean;
  createdAt?: unknown;
}

// ============================================================
// StayScope V11 — Supply Partner Availability & Occupancy Calendar
// ============================================================
export type CalendarViewMode = 'month' | 'week' | 'list';

export type CalendarDayStatus =
  | 'available'
  | 'confirmed_booking'
  | 'pending_request'
  | 'maintenance_block'
  | 'unconfirmed_availability';

export const CALENDAR_STATUS_LABELS: Record<CalendarDayStatus, string> = {
  available: 'Available',
  confirmed_booking: 'Confirmed Booking',
  pending_request: 'Pending Booking Request',
  maintenance_block: 'Maintenance Block',
  unconfirmed_availability: 'Unconfirmed Availability',
};

export interface MaintenanceBlock {
  id: string;
  propertyId: string;
  ownerId: string;
  propertyTitle: string;
  roomId?: string;
  roomLabel: string;
  unitsBlocked: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (inclusive)
  reason: string;
  internalNotes?: string;
  createdBy: string;
  createdAtIso: string;
  updatedAtIso: string;
  isPreviewOnly?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AvailabilityHistoryEntry {
  id: string;
  propertyId: string;
  ownerId: string;
  propertyTitle: string;
  roomId?: string;
  roomLabel: string;
  dateRangeLabel: string;
  previousAvailable: number;
  newAvailable: number;
  totalInventory: number;
  changeType:
    | 'manual_update'
    | 'bulk_update'
    | 'maintenance_created'
    | 'maintenance_removed'
    | 'booking_confirmed'
    | 'booking_released';
  reason?: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAtIso: string;
  isPreviewOnly?: boolean;
  createdAt?: unknown;
}

export interface DailyAvailabilitySnapshot {
  date: string; // YYYY-MM-DD
  totalUnits: number;
  confirmedUnits: number;
  pendingUnits: number;
  blockedUnits: number;
  availableUnits: number;
  unconfirmed: boolean;
  statuses: CalendarDayStatus[];
  confirmedBookings: BookingRequest[];
  pendingBookings: BookingRequest[];
  maintenanceBlocks: MaintenanceBlock[];
}
