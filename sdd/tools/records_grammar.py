"""The tokens that the records tools read from the rows of the logs, declared once (REC-AUDIT-005 class 5, "SDD process
tooling parses state from free text"). status.py, sdd_docs.py, records_archive.py, release_notes.py and
governed_paths.py import them.

status.py and sdd_docs.py import this module, and the gate runs them, so it is one of the files that governed_paths.py
watches as enforcement (WATCHED, T-MERGE01-01). A change here needs the [gate-change] token, and a pull request of the
agent account that changes it is dangerous (REQ-MERGE-01). Standard library only (Python 3.10+). It reads no file and
no configuration.
"""
import re

# The Gate 1 verdict words that approve. A row writes them as "gate:1 verdict:approve" or "GATE 1 - APPROVED" (read in
# lower case). A word that only starts with them, such as "approval", approves nothing.
GATE1_APPROVED = ("approve", "approved")

# A gate verdict row of the decisions log: "gate:<1|2> verdict:<word> subject:<commit>", with an optional
# "scope:<ids>". Group 1 is the gate, group 2 the verdict word, group 3 the subject commit (7 to 40 hex digits) and
# group 4 the scope (None when the row has none). Rows of the legacy form "GATE 1 - APPROVED" do not match it.
GATE_VERDICT = re.compile(r"gate:([12])\s+verdict:(\w+)\s+subject:([0-9a-f]{7,40})(?:\s+scope:([A-Za-z0-9,_-]+))?")
# all scope: tokens of a verdict row: those that directly follow its subject. A scope: in the text after them is not a token
GATE_SCOPES = re.compile(r"gate:[12]\s+verdict:\w+\s+subject:[0-9a-f]{7,40}((?:\s+scope:[A-Za-z0-9,_-]+)+)")


def gate_scopes(line):
    """The package ids of a verdict row, from each of its scope: tokens, in their order. status.py and sdd_docs.py use it."""
    m = GATE_SCOPES.search(line)
    return [p for ids in re.findall(r"scope:(\S+)", m.group(1)) for p in ids.split(",") if p] if m else []



# An open-item token in a row of either log: group 1 is "pending" or "resolves", group 2 is the item id. A token that
# follows a letter, a digit, "_" or "-" is not a token. An id is words of letters, digits, "_" and "-" joined by single
# dots, so a dot at its end ends the id.
OPEN_ITEM_TOKEN = re.compile(r"(?<![\w-])(pending|resolves):([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)")

# The records lines of the approver's acts (REQ-MERGE-01, T-MERGE01-01). status.py and sdd_docs.py read these forms, and
# governed_paths.dangerous_changes() finds them in the lines that a pull request adds, changes or removes.

# The old form of a gate verdict row: "GATE <1|2> - APPROVED", "ACCEPTED" or "REJECTED", with an em dash or a hyphen
# (CO-01). Group 1 is the gate and group 2 the verdict word.
GATE_VERDICT_OLD = re.compile(r"GATE ([12]) [—-] (APPROVED|ACCEPTED|REJECTED)")

# The adoption of a constitution version: "CONSTITUTION vX.Y - ADOPTED", with an em dash or a hyphen (CO-01, DEC-148).
# Group 1 is the version.
CONSTITUTION_ADOPTED = re.compile(r"CONSTITUTION v(\d+\.\d+) [—-] ADOPTED")

# A push to the main database: "main-schema:<migration>". Group 1 is the migration (four digits, then its name).
MAIN_SCHEMA = re.compile(r"main-schema:([0-9]{4}[A-Za-z0-9_]*)")

# A line of the standing register that names the work packages a Gate 1 authorizes:
# "authorized-packages: SDD-XXX-nn, ... — DEC-nnn". Group 1 is the package list and group 2 the decision.
AUTHORIZED_PACKAGES = re.compile(r"^authorized-packages:\s*(.+?)\s*—\s*(DEC-\d{3})", re.M)

# A GOD override token, in any letter case.
OVERRIDE = re.compile(r"override:", re.I)
