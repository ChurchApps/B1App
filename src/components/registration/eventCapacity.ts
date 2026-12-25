// Event capacity counts people, and everyone in a sign-up needs a spot: the Api takes the whole group or none of it.
export interface EventSpots {
  /** null when the event has no limit. */
  spotsLeft: number | null;
  isFull: boolean;
  /** The people being registered now don't all fit. */
  overCapacity: boolean;
}

export const eventSpots = (capacity: number | null | undefined, peopleRegistered: number, partySize: number): EventSpots => {
  if (!capacity) return { spotsLeft: null, isFull: false, overCapacity: false };
  const spotsLeft = Math.max(0, capacity - peopleRegistered);
  return { spotsLeft, isFull: spotsLeft === 0, overCapacity: partySize > spotsLeft };
};

interface RegistrationWindow {
  registrationOpenDate?: Date | string | null;
  registrationCloseDate?: Date | string | null;
}

export function registrationWindow(event: RegistrationWindow, now = new Date()) {
  if (event.registrationOpenDate && new Date(event.registrationOpenDate) > now) return "upcoming";
  if (event.registrationCloseDate && new Date(event.registrationCloseDate) < now) return "closed";
  return "open";
}
