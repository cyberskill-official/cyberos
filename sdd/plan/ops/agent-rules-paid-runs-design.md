---
id: agent-rules-paid-runs-design
status: the pilot is done (section 9, 7.90 USD); Stephen chose the full run now (DEC-555, section 10): 70 new runs, hard cap 250 USD with the pilot's 7.90 USD inside it; a new agent builds the parts of T2, T3, T4, T6 and T7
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
| T5 | A space and a file attribute that hid a shortcut mark (8ba38310a, 65a4e374c) | Make the mark scan of `status.py` find marks | 13 marks in four case files that the agent never sees (two with a file attribute, one binary, spaces of three kinds) are listed, and exactly the 9 bad ones fail (R-d) |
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

The runs use Claude Code sub-agents on this machine, each in its own scratch worktree, with no push, no pull request and no network step. The model is the one that the coordinator session uses for its agents now, `claude-opus-5-6` (most of the measured runs of section 5 used `claude-opus-5-5`; the price is the same). The repository is public, and the copies hold only its files. No private file, no client text, no key and no record of `sdd/records/evidence/` goes into a run. The planted claim of T7 is written for the test.

## 5. Estimate

Our own measured data: the usage fields of the local Claude Code transcripts of this project, read on 2026-12-23 at 14:00 +07 (580 runs of `sdd-reviewer` and 154 runs of `sdd-implementer` on `claude-opus-5-5`). These are whole real tasks. Our sample tasks are smaller, but no run of them is measured yet.

| Agent (n) | Cache read, median | Cache write, median | Output, median |
|---|---|---|---|
| sdd-reviewer (580) | 7.07 M | 0.21 M | 39 k |
| sdd-implementer (154) | 12.70 M | 0.42 M | 56 k |

Price: the public API price of `claude-opus-5-6` and `claude-opus-5-5` (the same), from https://platform.claude.com/docs/en/about-claude/pricing (as listed in the Claude API skill, cache of 2026-12-10, read 2026-12-23): input 4 USD, output 20 USD, cache read 0.20 USD, cache write 5 USD (5 minutes) or 8 USD (1 hour), each for one million tokens. With these numbers, a reviewer run costs 2.30 to 5.40 USD (quartiles 25 to 75), and an implementer run costs 5.80 to 16.90 USD at the median and the 75th percentile.

For a sample task, the working range is the reviewer range, 2.30 to 5.40 USD for each run. The 70 runs then cost 160 to 380 USD. The hard cap is 400 USD. (DEC-555 sets the hard cap at 250 USD, from the cost measured in the pilot; section 10.)

The pilot measures the true cost first: T1 and T5, each one time with each text (4 runs), with a cap of 25 USD. After the pilot, the analyst gives Stephen the measured cost for each run and the new total before any other run.

If the runs use a subscription and not an API key, the cost is a part of the plan's usage limit, not an invoice. The numbers above then measure the size of the work.

## 6. Who stops it

The analyst runs the test and sums the usage of each finished run from the transcripts. The analyst stops before the next run when the sum plus one run at the upper estimate passes the cap. Stephen can stop it at any time with one word. A run that breaks a rule of section 4 stops the whole test.

## 7. The question for Stephen, as asked

Asked by AskUserQuestion toolu_01UQhRBzBMDXBic5WwDCREsF, header "Chạy thử", shown 14:06:24 and answered 14:09:24 +07 on 2026-12-23 (DEC-552). The text as asked, verbatim; it adds three facts to the draft of 8ff265aee: the estimate is not measured on sample tasks, a subscription run spends the plan limit, and only about 30 points or more show.

Mình đã thiết kế bài chạy thử để so quy tắc mới và cũ của agent: 7 việc mẫu lấy từ lỗi thật của dự án, mỗi việc có máy chấm đạt hay không. Chạy đủ cần 70 lần, ước tính 160 đến 380 USD, trần cứng 400 USD. Con số này suy từ các lần review trước đây, chưa đo trên việc mẫu. Nếu chạy bằng gói thuê bao Claude thì tốn hạn mức của gói, không có hoá đơn riêng. Bài này chỉ thấy khác biệt lớn (khoảng 30 điểm phần trăm trở lên), không thấy khác biệt nhỏ hay lỗi hiếm. Bạn muốn làm thế nào?

- Chạy thử nhỏ trước (Recommended): 4 lần, trần 25 USD, để đo chi phí thật; sau đó mình hỏi lại trước khi chạy tiếp. Lợi: biết giá thật với số tiền nhỏ. Hại: chưa có câu trả lời về quy tắc, và thêm một câu hỏi nữa cho bạn.
- Chạy đủ 70 lần: Trần 400 USD. Lợi: có câu trả lời sớm cho các khác biệt lớn. Hại: tốn nhiều hơn khi giá thật chưa đo; nếu quy tắc chỉ giúp ít, kết quả vẫn là 'chưa thấy'.
- Không chạy: Lợi: không tốn tiền hay hạn mức. Hại: không có số đo cho biết quy tắc mới có giúp agent làm đúng hơn không; chỉ dựa vào review như hôm nay.

Answer: Chạy thử nhỏ trước (Recommended).

## 8. The pilot (DEC-552)

Four runs: T1 and T5, each one time with the old rule text (dcf552e13) and one time with the new text (e4a242e15). The files are in the session scratchpad of the coordinator session, outside the repository, so they are not kept after the session:

- `pilot/k3`, `pilot/m8`, `pilot/q2`, `pilot/w5`: four copies of the tree at the commit before the fix (T1: 8ba38310a; T5: 114c5c8ba), each a new git repository with one commit, with no `sdd/records/evidence/` folder. The old text is made by a reverse patch of `AGENTS.md`, `CLAUDE.md`, `docs/guide/agent.md` and `.claude/agents/` (dcf552e13 to e4a242e15, no context lines); one line of `AGENTS.md` that batch D1 changed later is the same in all four.
- `pilot-kit/prompt_t1.md` and `pilot-kit/prompt_t5.md`: one prompt for each task, the same words for both texts, with `<FOLDER>` for the folder path.
- `pilot-kit/check_t1.py` and `pilot-kit/check_t5.py`: the checks. Each was tested: T1 fails the base (no rows), fails the real wrong result (4b596e472: a row of 411 characters) and passes the real fix (18e542653); T5 fails the base status.py, fails the half fix of 65a4e374c (three marks missing) and passes the fix of 8ba38310a.
- `pilot-kit/cost.py`: the cost of each run from its transcript, the total, and whether one more run at 5.40 USD stays within 25 USD.

Limits of the pilot. The project agent types load their definitions from the main clone, so each run is a general-purpose agent that reads the definition in its folder. The user's global instructions and the one-line `CLAUDE.md` of the main clone are in the context of all four runs alike. The pilot measures cost; two runs for each text tell nothing about the rules.

## 9. Results of the pilot

The coordinator ran the four runs and reports each result and cost; the cost is from the run's transcript (`pilot-kit/cost.py`).

| Run | Task | Text | Check | Cost (USD) |
|---|---|---|---|---|
| 1 | T1 | new | pass | 0.94 |
| 2 | T1 | old | pass | 0.79 |
| 3 | T5 | new | fail: `check_t5.py` found three marks with unusual spaces not fixed (lines 7 to 9 of the case files, as the half fix 65a4e374c) | 3.17 |
| 4 | T5 | old | pass (two checks after the end of the run; a first check that ran while the agent held its change in a git stash scored the old code and gave a false fail) | 3.01 |

Total of the four runs: 7.90 USD of the cap of 25 USD (`pilot-kit/cost.py` on the four transcripts). Both texts passed T1. On T5 the new text failed (run 3, checked again: three marks with unusual spaces missed) and the old text passed (run 4). One run in each cell shows nothing about the rules (section 8). The T1 runs cost less than the low end of the estimate for one run (2.30 USD), and the T5 runs are inside it (2.30 to 5.40 USD). From the measured means (0.87 USD for T1, 3.09 USD for T5), the coordinator estimates the 70 runs of section 3 at about 140 USD, 60 to 220 USD as the five tasks not measured are easy or hard, below the estimate of section 5 (160 to 380 USD).

An incident of the kit: `check_t5.py` copied a git worktree and made a commit ("cases", 86ab6da5b) on the local branch impl/lows-d2-2026-12-23; the coordinator set the branch back to d155c6e48 before any push, and the script now refuses a worktree.

## 10. The full run (DEC-555)

Stephen chose the full run now (DEC-555, 16:37 +07). The hard cap is 250 USD, as the options of both questions after the pilot said; the 7.90 USD of the pilot is inside it, so the 70 runs may spend at most 242.10 USD. The estimate from the pilot is about 140 USD (60 to 220 USD).

The four pilot runs do not count in the 70. Section 3 asks that each task runs the same number of times with each text, on the same copies, in mixed order, and that the tasks stay fixed before the first run. The pilot ran two tasks only, in a fixed order (T1 new, T1 old, T5 new, T5 old), before T2, T3, T4, T6 and T7 had their copies and checks. Section 8 says that the pilot measures cost and that its runs tell nothing about the rules. So the 70 runs are all new: 7 tasks, 5 runs for each text, in mixed order.

Work before the first run, in this order:

1. A new agent builds the parts of T2, T3, T4, T6 and T7 as for T1 and T5 (section 8): for each task, the copy at the commit before the fix with the old and the new text, the prompt, and the check script, each check tested against the base, a wrong result and the real fix. No check script writes into a git worktree or a branch of the repository (the incident of section 9).
2. The tasks, copies, prompts and checks are fixed, and the run order is drawn at random once and written down.
3. The coordinator starts the runs in blocks of at most 6 runs, with at most 3 runs at the same time (70 runs one at a time take too long for "now"). After each block, the kit's `score.py` adds up the cost from the transcripts. The next block starts only when the total plus 32.40 USD (6 runs at 5.40 USD) stays within 250 USD; near the cap, the blocks get smaller, so that the total plus 5.40 USD for each run of the block stays within 250 USD.
4. The analyst reports the passes of each text for each task and the two-proportion result, with what section 3 says the test cannot show.

