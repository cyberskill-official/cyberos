// The organization owner whose access ended (REQ-DIST-14, AC-LAD-20; migration owner_access): the owner still reads the screens of the owner place, and each
// act waits. A screen that shows such a read shows this sentence in the place of each act control, so it shows no control that the server refuses (DEC-248).

/** The owner whose access ended, from the frame: the owner who is not admitted now. */
export const ownerAccessEnded = (frame: { owner: boolean; admitted: boolean }) => frame.owner && !frame.admitted;

export const OWNER_ACCESS_ENDED_WAITS = "Your access ended, so your acts here wait. You can still read this screen. The Organization screen shows how you get your access back.";
