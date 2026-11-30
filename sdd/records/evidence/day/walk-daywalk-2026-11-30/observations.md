# T-DAY01-11 on daywalk: observations outside the measured walks (2026-11-30)

Made while preparing the records walks 3 and 4 act on; not walk results. Each is investigated after the four walks and decided with the walk findings.

- P-1 (revision page, Readiness): the line "The checks add no gate." stands above the list of what blocks marking the revision ready ("no criteria", "no bounded tasks", "no contribution declared"), and reads as a contradiction of it.
- P-2 (revision content): revisions #1 and #2 of "Day walk plan", made with "Make a package from this draft", show the specification as `"title": "Make a package from this draft"` and `"text": ""`: a button's label, not the draft's title or text. The draft's content may not carry into the revision.
- P-3 (walk 4): Stephen described recording the evidence reviewer's assessment as "accept the delivery". The database holds an assessment (satisfied), no Gate 2 decision; whether the assessment control's wording reads like acceptance is to be checked against the delivery screen.
- P-2 explained, not a product fault: the draft's saved version 1 holds `{"title": "Make a package from this draft"}` (content_sha256 eb8ac147ef2f7892969c54ed5c830f069a0c1066149884ce6edc4f5caea57e98, read-only read-back), so that text was typed into the draft's title during the preparation, likely taken from the agent's instruction that named the button; draftToForm (RevisionForm.tsx:39-41) carried the draft's title and intent into the revision as designed. Closed.
