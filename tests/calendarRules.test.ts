import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  checkBookingConfirmationCapacity,
  checkMaintenanceBlockConflict,
  computeDailyAvailability,
  detectBulkUpdateConflicts,
  getMonthGridDates,
  getUpcomingCheckInsAndOuts,
  getWeekDates,
  validateInventoryQuantity,
} from '../src/lib/calendarRules.ts';
import type {
  BookingRequest,
  MaintenanceBlock,
  PropertyListing,
  RoomInventory,
} from '../src/types/stayscope.ts';

const baseProperty: PropertyListing = {
  id: 'prop-cal-1',
  ownerId: 'owner-1',
  providerName: 'Harbor Living',
  title: 'Harbor Court',
  city: 'London',
  country: 'United Kingdom',
  neighborhood: 'Aldgate',
  nearestUniversity: 'Queen Mary University',
  walkMinutes: 12,
  roomType: 'ensuite',
  currency: 'GBP',
  weeklyRent: 280,
  depositWeeks: 2,
  bookingFee: 0,
  billsIncluded: true,
  estimatedMonthlyUtilities: 0,
  cancellationPolicy: '14-day cooling-off period',
  visaRefundPolicy: true,
  guarantorRequired: false,
  installmentsAllowed: true,
  availableUnits: 3,
  totalUnits: 3,
  availabilityStatus: 'available',
  intakeLabel: 'Sep 2026',
  contractWeeks: 44,
  commissionPct: 0,
  imageUrl: 'https://example.com/prop.jpg',
  summary: 'Modern student accommodation near campus.',
  amenities: ['Wi-Fi', 'Laundry'],
  status: 'approved',
};

const baseRooms: RoomInventory[] = [
  {
    id: 'room-ensuite',
    propertyId: 'prop-cal-1',
    ownerId: 'owner-1',
    label: 'Classic Ensuite',
    roomType: 'ensuite',
    sizeSqm: 16,
    weeklyRent: 280,
    availableUnits: 2,
    totalUnits: 2,
    contractWeeks: 44,
    floorBand: 'Floors 2-4',
    intakeLabel: 'Sep 2026',
    roomStatus: 'available',
  },
  {
    id: 'room-studio',
    propertyId: 'prop-cal-1',
    ownerId: 'owner-1',
    label: 'Compact Studio',
    roomType: 'studio',
    sizeSqm: 22,
    weeklyRent: 340,
    availableUnits: 1,
    totalUnits: 1,
    contractWeeks: 44,
    floorBand: 'Floors 5-6',
    intakeLabel: 'Sep 2026',
    roomStatus: 'unconfirmed',
  },
];

function makeBooking(overrides: Partial<BookingRequest>): BookingRequest {
  return {
    id: 'bk-1',
    referenceId: 'BK-001',
    studentId: 'stu-1',
    studentName: 'Rohan Sharma',
    studentEmail: 'rohan@example.edu',
    studentPhone: '+91 9876543210',
    propertyId: 'prop-cal-1',
    propertyOwnerId: 'owner-1',
    propertyTitle: 'Harbor Court',
    propertyCity: 'London',
    propertyCountry: 'United Kingdom',
    providerName: 'Harbor Living',
    roomLabel: 'Classic Ensuite',
    roomType: 'ensuite',
    moveInDate: '2026-09-10',
    moveOutDate: '2026-09-20',
    occupants: 1,
    currency: 'GBP',
    quotedWeeklyRent: 280,
    quotedDepositLocal: 560,
    quotedBookingFeeLocal: 0,
    billsIncluded: true,
    cancellationPolicy: '14-day cooling-off period',
    status: 'request_submitted',
    statusHistory: [],
    submittedAt: '2026-08-01T10:00:00.000Z',
    lastUpdatedAt: '2026-08-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeBlock(overrides: Partial<MaintenanceBlock>): MaintenanceBlock {
  return {
    id: 'blk-1',
    propertyId: 'prop-cal-1',
    ownerId: 'owner-1',
    propertyTitle: 'Harbor Court',
    roomLabel: 'Classic Ensuite',
    unitsBlocked: 1,
    startDate: '2026-09-12',
    endDate: '2026-09-15',
    reason: 'Plumbing inspection',
    createdBy: 'owner-1',
    createdAtIso: '2026-08-10T10:00:00.000Z',
    updatedAtIso: '2026-08-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('StayScope V11 Availability Calendar rules', () => {
  it('validates inventory quantity bounds strictly', () => {
    assert.equal(validateInventoryQuantity(0, 5).valid, true);
    assert.equal(validateInventoryQuantity(5, 5).valid, true);
    assert.equal(validateInventoryQuantity(-1, 5).valid, false);
    assert.equal(validateInventoryQuantity(6, 5).valid, false);
    assert.equal(validateInventoryQuantity(2.5, 5).valid, false);
    assert.equal(validateInventoryQuantity(Number.NaN, 5).valid, false);
  });

  it('never reduces available inventory for pending booking requests', () => {
    const pending = makeBooking({ id: 'bk-pending', status: 'offer_sent' });
    const snap = computeDailyAvailability({
      date: '2026-09-14',
      property: baseProperty,
      rooms: baseRooms,
      selectedRoomLabel: 'Classic Ensuite',
      bookings: [pending],
      maintenanceBlocks: [],
    });

    assert.equal(snap.totalUnits, 2);
    assert.equal(snap.confirmedUnits, 0);
    assert.equal(snap.pendingUnits, 1);
    assert.equal(snap.blockedUnits, 0);
    assert.equal(snap.availableUnits, 2);
    assert.ok(snap.statuses.includes('pending_request'));
    assert.ok(snap.statuses.includes('available'));
  });

  it('reduces available inventory for confirmed bookings and maintenance blocks', () => {
    const confirmed = makeBooking({ id: 'bk-conf', status: 'confirmed' });
    const block = makeBlock({ unitsBlocked: 1 });
    const snap = computeDailyAvailability({
      date: '2026-09-14',
      property: baseProperty,
      rooms: baseRooms,
      selectedRoomLabel: 'Classic Ensuite',
      bookings: [confirmed],
      maintenanceBlocks: [block],
    });

    assert.equal(snap.confirmedUnits, 1);
    assert.equal(snap.blockedUnits, 1);
    assert.equal(snap.availableUnits, 0);
    assert.ok(snap.statuses.includes('confirmed_booking'));
    assert.ok(snap.statuses.includes('maintenance_block'));
    assert.ok(!snap.statuses.includes('available'));
  });

  it('flags unconfirmed availability status clearly', () => {
    const snap = computeDailyAvailability({
      date: '2026-09-14',
      property: baseProperty,
      rooms: baseRooms,
      selectedRoomLabel: 'Compact Studio',
      bookings: [],
      maintenanceBlocks: [],
    });

    assert.equal(snap.unconfirmed, true);
    assert.ok(snap.statuses.includes('unconfirmed_availability'));
  });

  it('prevents maintenance blocks from overriding confirmed bookings or exceeding total inventory', () => {
    const confirmed = makeBooking({ id: 'bk-conf-1', status: 'confirmed' });
    const conflict = checkMaintenanceBlockConflict({
      property: baseProperty,
      rooms: baseRooms,
      roomLabel: 'Classic Ensuite',
      startDate: '2026-09-14',
      endDate: '2026-09-16',
      unitsBlocked: 2, // 1 confirmed + 2 blocked = 3 > 2 total
      bookings: [confirmed],
      existingBlocks: [],
    });
    assert.equal(conflict.allowed, false);
    assert.ok(conflict.conflictDates.includes('2026-09-14'));

    const exceeds = checkMaintenanceBlockConflict({
      property: baseProperty,
      rooms: baseRooms,
      roomLabel: 'Classic Ensuite',
      startDate: '2026-10-01',
      endDate: '2026-10-02',
      unitsBlocked: 3,
      bookings: [],
      existingBlocks: [],
    });
    assert.equal(exceeds.allowed, false);

    const allowed = checkMaintenanceBlockConflict({
      property: baseProperty,
      rooms: baseRooms,
      roomLabel: 'Classic Ensuite',
      startDate: '2026-09-14',
      endDate: '2026-09-16',
      unitsBlocked: 1, // 1 confirmed + 1 blocked = 2 <= 2 total
      bookings: [confirmed],
      existingBlocks: [],
    });
    assert.equal(allowed.allowed, true);
  });

  it('guards booking confirmation capacity against double-booking and maintenance blocks', () => {
    const confirmed = makeBooking({ id: 'bk-1', status: 'confirmed' });
    const block = makeBlock({ startDate: '2026-09-10', endDate: '2026-09-20', unitsBlocked: 1 });
    const candidate = makeBooking({ id: 'bk-2', status: 'awaiting_student_decision' });

    const denied = checkBookingConfirmationCapacity({
      booking: candidate,
      property: baseProperty,
      rooms: baseRooms,
      allBookings: [confirmed, candidate],
      maintenanceBlocks: [block],
    });
    assert.equal(denied.allowed, false);
    assert.match(denied.error || '', /no remaining capacity/i);

    const allowed = checkBookingConfirmationCapacity({
      booking: candidate,
      property: baseProperty,
      rooms: baseRooms,
      allBookings: [confirmed, candidate],
      maintenanceBlocks: [],
    });
    assert.equal(allowed.allowed, true);
  });

  it('detects bulk update conflicts accurately across multiple rooms', () => {
    const confirmed = makeBooking({ id: 'bk-conf-ensuite', status: 'confirmed' });
    const block = makeBlock({ unitsBlocked: 1 });
    const results = detectBulkUpdateConflicts({
      property: baseProperty,
      rooms: baseRooms,
      roomLabels: ['Classic Ensuite', 'Compact Studio'],
      startDate: '2026-09-12',
      endDate: '2026-09-15',
      newAvailable: 1,
      bookings: [confirmed],
      maintenanceBlocks: [block],
    });

    const ensuite = results.find((r) => r.roomLabel === 'Classic Ensuite');
    const studio = results.find((r) => r.roomLabel === 'Compact Studio');
    assert.ok(ensuite?.conflict);
    assert.equal(studio?.conflict, null);
  });

  it('filters upcoming check-ins and check-outs within horizon and excludes cancelled bookings', () => {
    const confirmedIn = makeBooking({
      id: 'bk-in',
      status: 'confirmed',
      moveInDate: '2026-09-10',
      moveOutDate: '2026-09-25',
    });
    const pendingIn = makeBooking({
      id: 'bk-pend',
      status: 'under_review',
      moveInDate: '2026-09-12',
      moveOutDate: '2026-09-20',
    });
    const cancelled = makeBooking({
      id: 'bk-canc',
      status: 'cancelled',
      moveInDate: '2026-09-11',
      moveOutDate: '2026-09-18',
    });
    const farOut = makeBooking({
      id: 'bk-far',
      status: 'confirmed',
      moveInDate: '2027-01-15',
      moveOutDate: '2027-06-30',
    });

    const { checkIns, checkOuts } = getUpcomingCheckInsAndOuts(
      [confirmedIn, pendingIn, cancelled, farOut],
      '2026-09-01',
      30
    );

    assert.deepEqual(checkIns.map((b) => b.id), ['bk-in', 'bk-pend']);
    assert.deepEqual(checkOuts.map((b) => b.id), ['bk-in']);
  });

  it('generates timezone-safe Monday-start month and week grids', () => {
    const week = getWeekDates('2026-09-10'); // Thursday
    assert.equal(week.length, 7);
    assert.equal(week[0], '2026-09-07');
    assert.equal(week[6], '2026-09-13');

    const month = getMonthGridDates(2026, 8); // September 2026
    assert.equal(month.length % 7, 0);
    assert.equal(month.filter((c) => c.inCurrentMonth).length, 30);
  });
});
