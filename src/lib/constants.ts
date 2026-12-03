/** How many songs one guest can have waiting in the queue at once (the Host is exempt). */
export const MAX_PER_PERSON = 10;

/** A room with no activity for this long is shown as closed, and Firestore TTL deletes its docs. */
export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
