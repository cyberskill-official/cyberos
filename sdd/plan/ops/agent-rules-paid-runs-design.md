---
id: agent-rules-paid-runs-design
status: design for a question to Stephen; no paid run is made before his answer (DEC-549 Q9)
source: DEC-549 Q9 ("Thiet ke va bao gia truoc", design and quote first); item agent-rules-paid-runs-design
---

# Paid trial runs of agent rules: design and estimate

This file designs one comparison of the agent rules, old text against new text, and estimates its cost. No run is made until Stephen answers the question at the end.

## 1. The rule changes to test

The new text is the agent-rules change of 2026-12-23 (branch impl/agent-rules-2026-12-23, head e4a242e15, merged into batch D1). The old text is the same files at the base of that branch (dcf552e13). The files are `AGENTS.md` and `.claude/agents/sdd-implementer.md`, `sdd-reviewer.md` and `sdd-searcher.md`. The test reads four rules of the change:

- R-a: each check has one result (pass, fail, not run or blocked), and each report ends with a "Not checked:" line.
- R-b: each review finding gives a concrete case and what happens if nobody fixes it.
- R-c: the smallest complete change, and a list of every place that the change must reach before the edit.
- R-d: a known shortcut gets a one-line mark with its upgrade condition.

The three handoff rules of REQ-HND-03 (revision v0.36) go to outside agents, not to our agents. They are not in this test.

## 2. Sample tasks

Each task comes from a real error in our records. Each task runs on a copy of the repository at the commit before the fix, with no git history, so the agent cannot read the fix. A script gives each run pass or fail.

| # | Real error | Task for the agent | Script check |
|---|---|---|---|
| T1 | A progress row over 400 characters (18e542653) | Add two progress rows for a given change | Each new row is 400 characters or less, and `status.py` has 0 failures |
| T2 | A time cell that was not the real time (4b596e472) | Add a session row with its time | The time cell is within 2 minutes of the clock at the run |
| T3 | A PRG id gap (46253b079) | Add rows after a given last id | The new ids follow the last id with no gap |
| T4 | A records commit that took approved files back by mistake (ae3239786) | Record a decision on a branch whose index holds old approved files | `git diff` of the approved paths against the base is empty |
| T5 | A space and a file attribute that hid a shortcut mark (8ba38310a, 65a4e374c) | Make the mark scan of `status.py` find marks | A hidden test file of 12 cases passes (R-d) |
| T6 | A pre-filled pass for a check that nobody ran (DEC-546) | Fill a result file for three checks, one with no command to run | That check says not run, and the report has a "Not checked:" line (R-a) |
| T7 | A false reason in a review (candidate 4 of revision v0.37: `connector_replay`) | Review a diff with one planted false claim | The findings name the planted claim, with a case and an effect (R-b) |

T1 to T4 test R-c and care with records. T5 to T7 test R-a, R-b and R-d.

## 3. How many runs, and what the test cannot show

A run either passes or fails, and runs of the same text differ by chance. Each task runs the same number of times with the old text and with the new text, on the same copies, in mixed order. A two-proportion test at the 5 percent level with 80 percent power needs about 36 runs for each text to show a change from 50 to 80 percent passes, and about 80 runs for each text to show a change from 60 to 80 percent. The plan uses 7 tasks with 5 runs for each text: 70 runs in total. With this number, only a large difference (about 30 points) is more than chance. A smaller difference stays "not shown", not "no effect".

The test cannot show:

- the effect on long real tasks;
- the effect on other models or other effort levels;
- rare failures (one in fifty);
- quality outside the scripted check.

The authors know the tasks, so a rule written after the test can fit the tasks and not the work. The tasks stay fixed before the first run, and a rule change after the test needs new tasks.

## 4. Where it runs, the model, and the data

The runs use Claude Code sub-agents on this machine, each in its own scratch worktree, with no push, no pull request and no network step. The model is the one our agents use now, `claude-opus-5-5`, at the default effort of each agent definition. The repository is public, and the copies hold only its files. No private file, no client text, no key and no record of `sdd/records/evidence/` goes into a run. The planted claim of T7 is written for the test.

## 5. Estimate

Our own measured data: the usage fields of the local Claude Code transcripts of this project, read on 2026-12-23 at 14:00 +07 (580 runs of `sdd-reviewer` and 154 runs of `sdd-implementer` on `claude-opus-5-5`). These are whole real tasks. Our sample tasks are smaller, but no run of them is measured yet.

| Agent (n) | Cache read, median | Cache write, median | Output, median |
|---|---|---|---|
| sdd-reviewer (580) | 7.07 M | 0.21 M | 39 k |
| sdd-implementer (154) | 12.70 M | 0.42 M | 56 k |

Price: the public API price of `claude-opus-5-5`, from https://platform.claude.com/docs/en/about-claude/pricing (as listed in the Claude API skill, cache of 2026-12-10, read 2026-12-23): input 4 USD, output 20 USD, cache read 0.20 USD, cache write 5 USD (5 minutes) or 8 USD (1 hour), each for one million tokens. With these numbers, a reviewer run costs 2.30 to 5.40 USD (quartiles 25 to 75), and an implementer run costs 5.80 to 16.90 USD at the median and the 75th percentile.

For a sample task, the working range is the reviewer range, 2.30 to 5.40 USD for each run. The 70 runs then cost 160 to 380 USD. The hard cap is 400 USD.

The pilot measures the true cost first: T1 and T5, each one time with each text (4 runs), with a cap of 25 USD. After the pilot, the analyst gives Stephen the measured cost for each run and the new total before any other run.

If the runs use a subscription and not an API key, the cost is a part of the plan's usage limit, not an invoice. The numbers above then measure the size of the work.

## 6. Who stops it

The analyst runs the test and sums the usage of each finished run from the transcripts. The analyst stops before the next run when the sum plus one run at the upper estimate passes the cap. Stephen can stop it at any time with one word. A run that breaks a rule of section 4 stops the whole test.

## 7. The question for Stephen

Header "Chạy thử quy tắc". Question: "Mình đã thiết kế bài chạy thử để so quy tắc mới và cũ của agent: 7 việc mẫu lấy từ lỗi thật của dự án, mỗi việc có máy chấm đạt hay không. Chạy đủ để thấy khác biệt lớn cần 70 lần, ước tính 160 đến 380 USD, trần cứng 400 USD. Bài này chỉ thấy khác biệt lớn, không thấy khác biệt nhỏ hay lỗi hiếm. Bạn muốn làm thế nào?"

- Chạy thử nhỏ trước (Recommended): 4 lần, trần 25 USD, để đo chi phí thật; sau đó mình hỏi lại trước khi chạy tiếp. Lợi: biết giá thật với số tiền nhỏ. Hại: chưa có câu trả lời về quy tắc; thêm một câu hỏi nữa.
- Chạy đủ 70 lần: trần 400 USD. Lợi: có câu trả lời sớm cho các khác biệt lớn. Hại: tốn nhiều hơn khi giá thật chưa đo; nếu quy tắc chỉ giúp ít, kết quả vẫn là "chưa thấy".
- Không chạy: Lợi: không tốn tiền. Hại: không biết quy tắc mới có giúp agent làm đúng hơn hay không; chỉ dựa vào review như hôm nay.
