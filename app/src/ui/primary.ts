// The one primary action of a screen (REQ-UI-03 (3)): the button look and the mark the accessibility check and the e2e smokes read.
// Every screen spreads this object; none writes the three attributes itself (ux-fixes review lows).
export const PRIMARY = { className: "cs-button", "data-variant": "primary", "data-primary-action": true } as const;
