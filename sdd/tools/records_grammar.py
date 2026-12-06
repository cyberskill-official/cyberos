"""The tokens that the records tools read from the rows of the logs, declared once (REC-AUDIT-005 class 5, "SDD process
tooling parses state from free text"). status.py, sdd_docs.py, records_archive.py and release_notes.py import them.

This module is not one of the files that governed_paths.py watches as enforcement (WATCHED), so a change here needs no
[gate-change] title. Standard library only (Python 3.10+). It reads no file and no configuration.
"""
import re

# The Gate 1 verdict words that approve. A row writes them as "gate:1 verdict:approve" or "GATE 1 - APPROVED" (read in
# lower case). A word that only starts with them, such as "approval", approves nothing.
GATE1_APPROVED = ("approve", "approved")

# An open-item token in a row of either log: group 1 is "pending" or "resolves", group 2 is the item id. A token that
# follows a letter, a digit, "_" or "-" is not a token. An id is words of letters, digits, "_" and "-" joined by single
# dots, so a dot at its end ends the id.
OPEN_ITEM_TOKEN = re.compile(r"(?<![\w-])(pending|resolves):([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)")
