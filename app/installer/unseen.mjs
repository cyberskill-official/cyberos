// The characters that a person does not see in a text, for each scan that looks for a secret in it. A secret with such a character inside
// looks correct on a screen, but a rule does not match it. So a scan reads the text as it is and also the text without them.
// The installer and the application use this one list. The ranges are written here, because JavaScript, SQL and Python can have
// different versions of Unicode (tests/support/note_unseen_cases.json holds UNSEEN and its cases).

/** The permitted characters that draw nothing: the default-ignorable characters of Unicode that HIDING does not have, and the
 *  annotation characters. */
export const UNSEEN = [[0xad, 0xad], [0x34f, 0x34f], [0x61c, 0x61c], [0x115f, 0x1160], [0x17b4, 0x17b5], [0x180b, 0x180f], [0x200b, 0x200f],
  [0x2060, 0x2065], [0x206a, 0x206f], [0x3164, 0x3164], [0xfe00, 0xfe0f], [0xfeff, 0xfeff], [0xffa0, 0xffa0], [0xfff0, 0xfffb], [0x1bca0, 0x1bca3], [0x1d173, 0x1d17a], [0xe0080, 0xe0fff]];
/** The characters that can hide or reorder text: the control characters (not the tab and the line feed), U+2028 and U+2029, the direction
 *  characters and the tag characters. An improvement note refuses them. */
export const HIDING = [[0x0, 0x8], [0xb, 0x1f], [0x7f, 0x9f], [0x2028, 0x202e], [0x2066, 0x2069], [0xe0000, 0xe007f]];

const classOf = (ranges) => new RegExp(`[${ranges.map(([from, to]) => `\\u{${from.toString(16)}}-\\u{${to.toString(16)}}`).join("")}]`, "gu");
const UNSEEN_CLASS = classOf(UNSEEN), HIDDEN_CLASS = classOf([...UNSEEN, ...HIDING]);
/** The text without the permitted characters that draw nothing. */
export const withoutUnseen = (text) => text.replace(UNSEEN_CLASS, "");
/** The text without each character of the two lists: the second form that a scan of a text with no refused characters reads. */
export const withoutHidden = (text) => text.replace(HIDDEN_CLASS, "");
