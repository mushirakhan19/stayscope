import type {
  BookingRequest,
  BookingStatus,
  CalendarDayStatus,
  DailyAvailabilitySnapshot,
  MaintenanceBlock,
  PropertyListing,
  RoomInventory,
} from '../types/stayscope.ts';

// Pure, unit-testable date & occupancy calendar logic for StayScope V11.
// All dates use YYYY-MM-DD strings (timezone-safe lexical comparison).

export const PENDING_BOOKING_STATUSES: BookingStatus[] = [
  'request_submitted',
  'under_review',
  'more_info_required',
  'offer_sent',
  'awaiting_student_decision',
];

export const RELEASE_BOOKING_STATUSES: BookingStatus[] = [
  'rejected',
  'cancelled',
  'expired',
];

export function isIsoDateString(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val);
}

export function normalizeDateKey(isoOrDate?: string): string | null {
  if (!isoOrDate) return null;
  const part = isoOrDate.slice(0, 10);
  return isIsoDateString(part) ? part : null;
}

export function addDays(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function listDatesInRange(startDate: string, endDate: string, maxDays = 120): string[] {
  if (!isIsoDateString(startDate) || !isIsoDateString(endDate) || endDate < startDate) {
    return [];
  }
  const out: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate && out.length < maxDays) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return out;
}

export function getMonthGridDates(year: number, monthZeroIndexed: number): {
  date: string;
  inCurrentMonth: boolean;
}[] {
  const first = new Date(Date.UTC(year, monthZeroIndexed, 1));
  const last = new Date(Date.UTC(year, monthZeroIndexed + 1, 0));
  const startDow = (first.getUTCDay() + 6) % 7; // Monday = 0
  const totalDays = last.getUTCDate();
  const cells: { date: string; inCurrentMonth: boolean }[] = [];

  for (let i = startDow - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(year, monthZeroIndexed, -i));
    cells.push({ date: dt.toISOString().slice(0, 10), inCurrentMonth: false });
  }
  for (let day = 1; day <= totalDays; day++) {
    const dt = new Date(Date.UTC(year, monthZeroIndexed, day));
    cells.push({ date: dt.toISOString().slice(0, 10), inCurrentMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const nextOffset = cells.length - startDow - totalDays + 1;
    const dt = new Date(Date.UTC(year, monthZeroIndexed + 1, nextOffset));
    cells.push({ date: dt.toISOString().slice(0, 10), inCurrentMonth: false });
  }
  return cells;
}

export function getWeekDates(anchorDate: string): string[] {
  const [y, m, d] = anchorDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7; // Monday = 0
  const monday = addDays(anchorDate, -dow);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function bookingCoversDate(booking: BookingRequest, dateKey: string): boolean {
  const start = normalizeDateKey(booking.moveInDate);
  if (!start) return false;
  const end = normalizeDateKey(booking.moveOutDate);
  if (end && end >= start) {
    return dateKey >= start && dateKey <= end;
  }
  // Open-ended / term booking without explicit move-out covers from move-in onward
  return dateKey >= start;
}

export function dateRangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function matchesRoomFilter(
  recordRoomLabel: string,
  selectedRoomLabel: string
): boolean {
  if (selectedRoomLabel === 'all') return true;
  return recordRoomLabel.trim().toLowerCase() === selectedRoomLabel.trim().toLowerCase();
}

export function getConfiguredInventory(
  property: PropertyListing,
  rooms: RoomInventory[],
  selectedRoomLabel: string
): { totalUnits: number; baseAvailableUnits: number; unconfirmed: boolean } {
  const propRooms = rooms.length > 0 ? rooms : property.rooms || [];
  if (selectedRoomLabel !== 'all') {
    const match = propRooms.find(
      (r) => r.label.trim().toLowerCase() === selectedRoomLabel.trim().toLowerCase()
    );
    if (match) {
      return {
        totalUnits: Math.max(0, match.totalUnits),
        baseAvailableUnits: Math.min(Math.max(0, match.availableUnits), Math.max(0, match.totalUnits)),
        unconfirmed: match.roomStatus === 'unconfirmed' || property.availabilityStatus === 'unconfirmed',
      };
    }
  }
  if (propRooms.length > 0) {
    const total = propRooms.reduce((sum, r) => sum + Math.max(0, r.totalUnits), 0);
    const avail = propRooms.reduce((sum, r) => sum + Math.min(Math.max(0, r.availableUnits), Math.max(0, r.totalUnits)), 0);
    return {
      totalUnits: total,
      baseAvailableUnits: Math.min(avail, total),
      unconfirmed: property.availabilityStatus === 'unconfirmed',
    };
  }
  return {
    totalUnits: Math.max(0, property.totalUnits),
    baseAvailableUnits: Math.min(Math.max(0, property.availableUnits), Math.max(0, property.totalUnits)),
    unconfirmed: property.availabilityStatus === 'unconfirmed',
  };
}

export function computeDailyAvailability(params: {
  date: string;
  property: PropertyListing;
  rooms: RoomInventory[];
  selectedRoomLabel: string;
  bookings: BookingRequest[];
  maintenanceBlocks: MaintenanceBlock[];
}): DailyAvailabilitySnapshot {
  const { date, property, rooms, selectedRoomLabel, bookings, maintenanceBlocks } = params;
  const inv = getConfiguredInventory(property, rooms, selectedRoomLabel);

  const scopedBookings = bookings.filter(
    (b) => b.propertyId === property.id && matchesRoomFilter(b.roomLabel, selectedRoomLabel)
  );
  const confirmedBookings = scopedBookings.filter(
    (b) => b.status === 'confirmed' && bookingCoversDate(b, date)
  );
  const pendingBookings = scopedBookings.filter(
    (b) => PENDING_BOOKING_STATUSES.includes(b.status) && bookingCoversDate(b, date)
  );
  const activeBlocks = maintenanceBlocks.filter(
    (m) =>
      m.propertyId === property.id &&
      matchesRoomFilter(m.roomLabel, selectedRoomLabel) &&
      date >= m.startDate &&
      date <= m.endDate
  );

  // One confirmed booking occupies 1 room unit by default; never exceed total inventory
  const confirmedUnits = Math.min(inv.totalUnits, confirmedBookings.length);
  const blockedUnits = Math.min(
    inv.totalUnits - confirmedUnits,
    activeBlocks.reduce((sum, m) => sum + Math.max(0, m.unitsBlocked), 0)
  );

  // Pending booking requests NEVER reduce available inventory!
  const availableUnits = Math.max(
    0,
    Math.min(inv.baseAvailableUnits, inv.totalUnits - confirmedUnits - blockedUnits)
  );
  const pendingUnits = pendingBookings.length;

  const statuses: CalendarDayStatus[] = [];
  if (inv.unconfirmed) statuses.push('unconfirmed_availability');
  if (confirmedUnits > 0) statuses.push('confirmed_booking');
  if (activeBlocks.length > 0 && blockedUnits > 0) statuses.push('maintenance_block');
  if (pendingUnits > 0) statuses.push('pending_request');
  if (availableUnits > 0 && !inv.unconfirmed) statuses.push('available');

  return {
    date,
    totalUnits: inv.totalUnits,
    confirmedUnits,
    pendingUnits,
    blockedUnits,
    availableUnits,
    unconfirmed: inv.unconfirmed,
    statuses,
    confirmedBookings,
    pendingBookings,
    maintenanceBlocks: activeBlocks,
  };
}

export function validateInventoryQuantity(
  proposedAvailable: number,
  totalInventory: number
): { valid: boolean; error?: string } {
  if (!Number.isFinite(proposedAvailable) || !Number.isInteger(proposedAvailable)) {
    return { valid: false, error: 'Available quantity must be a whole number.' };
  }
  if (proposedAvailable < 0) {
    return { valid: false, error: 'Available quantity cannot be negative.' };
  }
  if (proposedAvailable > totalInventory) {
    return {
      valid: false,
      error: `Available quantity (${proposedAvailable}) cannot exceed configured inventory (${totalInventory}).`,
    };
  }
  return { valid: true };
}

export function checkMaintenanceBlockConflict(params: {
  property: PropertyListing;
  rooms: RoomInventory[];
  roomLabel: string;
  startDate: string;
  endDate: string;
  unitsBlocked: number;
  bookings: BookingRequest[];
  existingBlocks: MaintenanceBlock[];
  ignoreBlockId?: string;
}): { allowed: boolean; error?: string; conflictDates: string[] } {
  const {
    property,
    rooms,
    roomLabel,
    startDate,
    endDate,
    unitsBlocked,
    bookings,
    existingBlocks,
    ignoreBlockId,
  } = params;

  if (!isIsoDateString(startDate) || !isIsoDateString(endDate) || endDate < startDate) {
    return { allowed: false, error: 'Select a valid start and end date range.', conflictDates: [] };
  }
  if (!Number.isInteger(unitsBlocked) || unitsBlocked < 1) {
    return { allowed: false, error: 'Blocked rooms must be at least 1.', conflictDates: [] };
  }

  const inv = getConfiguredInventory(property, rooms, roomLabel);
  if (unitsBlocked > inv.totalUnits) {
    return {
      allowed: false,
      error: `Cannot block ${unitsBlocked} room(s): configured inventory is ${inv.totalUnits}.`,
      conflictDates: [],
    };
  }

  const dates = listDatesInRange(startDate, endDate, 366);
  const filteredBlocks = existingBlocks.filter((b) => b.id !== ignoreBlockId);
  const conflictDates: string[] = [];

  for (const date of dates) {
    const confirmedCount = bookings.filter(
      (b) =>
        b.propertyId === property.id &&
        b.status === 'confirmed' &&
        matchesRoomFilter(b.roomLabel, roomLabel) &&
        bookingCoversDate(b, date)
    ).length;

    const alreadyBlocked = filteredBlocks
      .filter(
        (m) =>
          m.propertyId === property.id &&
          matchesRoomFilter(m.roomLabel, roomLabel) &&
          date >= m.startDate &&
          date <= m.endDate
      )
      .reduce((sum, m) => sum + Math.max(0, m.unitsBlocked), 0);

    if (confirmedCount + alreadyBlocked + unitsBlocked > inv.totalUnits) {
      conflictDates.push(date);
    }
  }

  if (conflictDates.length > 0) {
    return {
      allowed: false,
      error: `Maintenance block conflicts with existing confirmed bookings or blocks on ${conflictDates.slice(0, 3).join(', ')}${conflictDates.length > 3 ? ` (+${conflictDates.length - 3} more)` : ''}.`,
      conflictDates,
    };
  }

  return { allowed: true, conflictDates: [] };
}

export function checkBookingConfirmationCapacity(params: {
  booking: BookingRequest;
  property: PropertyListing;
  rooms: RoomInventory[];
  allBookings: BookingRequest[];
  maintenanceBlocks: MaintenanceBlock[];
}): { allowed: boolean; error?: string } {
  const { booking, property, rooms, allBookings, maintenanceBlocks } = params;
  const start = normalizeDateKey(booking.moveInDate);
  if (!start) {
    return { allowed: false, error: 'Booking is missing a valid move-in date.' };
  }
  const end = normalizeDateKey(booking.moveOutDate) || addDays(start, 30);
  const inv = getConfiguredInventory(property, rooms, booking.roomLabel);
  if (inv.totalUnits < 1) {
    return { allowed: false, error: 'Configured room inventory is 0.' };
  }

  // Check overlapping confirmed bookings & maintenance blocks across requested dates (capped at 366 days)
  const dates = listDatesInRange(start, end, 366);
  for (const date of dates) {
    const confirmedOthers = allBookings.filter(
      (b) =>
        b.id !== booking.id &&
        b.propertyId === property.id &&
        b.status === 'confirmed' &&
        matchesRoomFilter(b.roomLabel, booking.roomLabel) &&
        bookingCoversDate(b, date)
    ).length;

    const blocked = maintenanceBlocks
      .filter(
        (m) =>
          m.propertyId === property.id &&
          matchesRoomFilter(m.roomLabel, booking.roomLabel) &&
          date >= m.startDate &&
          date <= m.endDate
      )
      .reduce((sum, m) => sum + Math.max(0, m.unitsBlocked), 0);

    if (confirmedOthers + blocked + 1 > inv.totalUnits) {
      return {
        allowed: false,
        error: `Cannot confirm: no remaining capacity on ${date} (${confirmedOthers} confirmed, ${blocked} blocked, ${inv.totalUnits} total).`,
      };
    }
  }

  return { allowed: true };
}

export function detectBulkUpdateConflicts(params: {
  property: PropertyListing;
  rooms: RoomInventory[];
  roomLabels: string[];
  startDate: string;
  endDate: string;
  newAvailable: number;
  bookings: BookingRequest[];
  maintenanceBlocks: MaintenanceBlock[];
}): {
  roomLabel: string;
  previousAvailable: number;
  newAvailable: number;
  totalInventory: number;
  maxConfirmed: number;
  maxBlocked: number;
  conflict: string | null;
}[] {
  const { property, rooms, roomLabels, startDate, endDate, newAvailable, bookings, maintenanceBlocks } = params;
  const dates = listDatesInRange(startDate, endDate, 180);

  return roomLabels.map((roomLabel) => {
    const inv = getConfiguredInventory(property, rooms, roomLabel);
    let maxConfirmed = 0;
    let maxBlocked = 0;

    for (const date of dates) {
      const conf = bookings.filter(
        (b) =>
          b.propertyId === property.id &&
          b.status === 'confirmed' &&
          matchesRoomFilter(b.roomLabel, roomLabel) &&
          bookingCoversDate(b, date)
      ).length;
      const blk = maintenanceBlocks
        .filter(
          (m) =>
            m.propertyId === property.id &&
            matchesRoomFilter(m.roomLabel, roomLabel) &&
            date >= m.startDate &&
            date <= m.endDate
        )
        .reduce((sum, m) => sum + Math.max(0, m.unitsBlocked), 0);
      if (conf > maxConfirmed) maxConfirmed = conf;
      if (blk > maxBlocked) maxBlocked = blk;
    }

    let conflict: string | null = null;
    if (!Number.isInteger(newAvailable) || newAvailable < 0) {
      conflict = 'Quantity must be a non-negative whole number.';
    } else if (newAvailable > inv.totalUnits) {
      conflict = `Exceeds configured inventory (${inv.totalUnits}).`;
    } else if (newAvailable + maxConfirmed + maxBlocked > inv.totalUnits) {
      conflict = `Conflicts with ${maxConfirmed} confirmed booking(s) and ${maxBlocked} blocked room(s) (max available: ${Math.max(0, inv.totalUnits - maxConfirmed - maxBlocked)}).`;
    }

    return {
      roomLabel,
      previousAvailable: inv.baseAvailableUnits,
      newAvailable,
      totalInventory: inv.totalUnits,
      maxConfirmed,
      maxBlocked,
      conflict,
    };
  });
}

export function getUpcomingCheckInsAndOuts(
  bookings: BookingRequest[],
  fromDate: string,
  horizonDays = 60
): {
  checkIns: BookingRequest[];
  checkOuts: BookingRequest[];
} {
  const endDate = addDays(fromDate, horizonDays);
  const active = bookings.filter((b) => b.status === 'confirmed' || PENDING_BOOKING_STATUSES.includes(b.status));
  const checkIns = active
    .filter((b) => {
      const key = normalizeDateKey(b.moveInDate);
      return key !== null && key >= fromDate && key <= endDate;
    })
    .sort((a, b) => a.moveInDate.localeCompare(b.moveInDate));

  const checkOuts = bookings
    .filter((b) => {
      if (b.status !== 'confirmed') return false;
      const key = normalizeDateKey(b.moveOutDate);
      return key !== null && key >= fromDate && key <= endDate;
    })
    .sort((a, b) => (a.moveOutDate || '').localeCompare(b.moveOutDate || ''));

  return { checkIns, checkOuts };
}
