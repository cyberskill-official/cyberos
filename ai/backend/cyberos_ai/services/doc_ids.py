"""The id a document is cited, read and linked by (PoC-B, #297): `SPC-2`, `GH-repo-b-7`, `GD-quy-trinh-3f9a2c`.

One pattern for every source, so citations `[title](ID)`, the specs API path, the tools' arguments and the chat UI's
citation parser need no change when a connector is added: a connector names its documents within this alphabet and
keeps the real path or URL in the document's title and url.
"""

import re

DOC_ID_PATTERN = r"[A-Za-z0-9_.-]{1,64}"
DOC_ID_RE = re.compile(rf"^{DOC_ID_PATTERN}$")
