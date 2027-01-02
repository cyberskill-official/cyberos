---
id: ADR-020
title: The simple CHAT - places, readers from the home of each place, and content-free push
status: proposed (revision v0.55, REV-SDD-055; point 3 amended in revision v0.57; point 3 amended in revision v0.56; point 6 added in revision v0.58)
derives_from: spec §33 REQ-CHAT-01 to REQ-CHAT-23 and spec §2 REQ-ACC-15, with the read check of plan §32 (revision v0.55); DEC-697, DEC-699, DEC-700, DEC-701, DEC-702, DEC-704, DEC-705, DEC-706, DEC-707, DEC-711, DEC-712, DEC-713, DEC-725, DEC-726, DEC-779
---

# ADR-020 - The simple CHAT

**Context.** The approved text has no message between people. Its only conversation is the AI conversation of a draft. The first release holds the module `chat` (DEC-697; REQ-MOD-01). A message must reach only a person who can read its place, and the module keeps no set of readers apart from the access mechanism (REQ-ACC-15).

**Decision (proposed).**
1. **Places and records.** The group Messages holds places, the two persons of a direct message, and messages with each version of their text. It also holds files, mentions, read positions, links to records, questions for one person, proof copies, and requests to hide with their decisions. A message lives in one place, and a place has one home. No message, place or file has a list of readers of its own (REQ-CHAT-01, REQ-CHAT-02).
2. **One read check.** Each row policy of the group asks the read check of plan §32 with the place and the time (REQ-ACC-15). The readers of a place come from its home; the readers of a direct message are its two persons (REQ-CHAT-10). The check refuses an agent account, an assistant and a paired credential in each place (REQ-CHAT-03).
3. **No job deletes.** No job deletes a message, and no text changes in place; Xoa hides (REQ-CHAT-08). The file of ends holds one line for each change of the state of a message (hidden, held, shown or removed): its number and the time, with no content. A line hidden also says its cause, the writer or a decision (revision v0.57). A restore applies these lines before the first sign-in (plan §3.2). (Revision v0.56) A decision on a message that stays hidden by a Xoa also writes a line hidden, with the cause "decision to show" or "decision" (REQ-CHAT-08).
4. **Notices and push.** A mention, a question and a direct message make a notice only for a person who can read the place (REQ-CHAT-09). A push job sends each push for the applications in CyberSkill's installation and for the browser in each installation, with the same fixed sentence and no content (ADR-012 point 9; DEC-779).
5. **Screens.** The talk beside a work, the room of a project, the room of the company, Trao doi and a direct message (REQ-UI-04). Each place to write shows the line Ai doc duoc (REQ-CHAT-04).
6. **Search and filters (revision v0.58).** The server keeps computed words and kinds for each shown message, in a table that is no record. Each call answers from the places that the person reads now, and never filters after it reads. A search writes nothing. A page that filters only the messages that it holds is refused, because a page holds only some of the messages of a place (REQ-CHAT-20 to REQ-CHAT-23).

**Consequences.** One read check answers for SDD and for CHAT (REQ-ACC-15). A push holds no content (REQ-CHAT-09). A real removal is an act of a person, never of a job (REQ-CHAT-08).

**Alternatives considered.** A separate chat tool linked to CyberOS: two sets of readers. A Realtime channel as the read check: refused by spec §14.
