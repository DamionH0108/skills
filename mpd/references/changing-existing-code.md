# MPD reference: Changing Existing Code (改老功能)

Part of the `mpd` skill (`../SKILL.md`), moved out of it on 2026-12-03 to keep the always-loaded file small; the rules are unchanged. Read this when a demand modifies, moves, extracts or replaces the code behind an existing feature: before the DESIGN review, when reviewing its commits, and in the execution thread before EXECUTE. Section names mentioned here that are not in this file are in `../SKILL.md` or in another file listed in its `On-demand References`.

## Changing Existing Code (改老功能)

User decision 2026-11-26 (DEMO-203): 「可以增加工作量，为什么不可以呢。这样子可以不断维护代码啊」, then 「写进规则」. Use this whenever a demand modifies, moves, extracts or replaces the code behind a feature users already have, including turning it into a shared module.

Background: in DEMO-203, commit f0e1001 extracted the single-task account picker into a shared hook. It did so by adopting the product prototype's `useWecomAccountPicker`, and its message said 「单次任务行为不变」. The prototype brought three behaviour changes: a request-version guard, closing the loading flag on reset, and re-ticking the tree on remount. Nobody listed them until the code tour of 2026-11-26 compared old and new code. That was after the push to `test`, and by then the deployed baseline was gone.

Before coding (part of START/DESIGN, reported before EXECUTE):

1. **Current-state list.** Read the old code the demand will touch, and write down how it behaves now and where it is weak.
   - Ask at least: When a request returns, is it still the current one? What happens to in-flight requests on reset or close? Where does a re-created component get its state back from?
   - Also cover defaults, empty and error states, and what gets submitted.
   - The list goes into the change's design document, so it stays as the module's description for the next person.
2. **Lock the old behaviour with tests.** Before changing anything, add tests that pin the current behaviour:
   - unit tests for whatever can be pulled out as pure functions;
   - for the rest, page cases run once on the old version, with requests and DOM recorded.

   Those page records are the baseline. Keep the old version runnable locally (`origin/master` built for the target environment), so the baseline can be rerun after the deployed one is replaced. The execution thread builds and serves it on a local port when the self-test needs it, and records the `origin/master` commit and the address in `legacyChange`; the self-test thread only uses it.
3. **Decide each behaviour.** For every item on the list, decide: keep, change on purpose, or leave as is. Intended changes go into the design, the requirement checklist and, later, the test-submission note.

While coding:

4. **Move first, change later.** The first commit only moves code. The old tests pass unchanged, and a move-aware diff (`git diff --color-moved`, or a line-by-line comparison) shows nothing but the move. Every behaviour change is its own commit, with the reason in the message and the matching test change in the same commit.
5. **Borrowed code is a behaviour change.** Before adopting code from a prototype, another repo or another page, compare it with the old code it replaces. List what it adds (guards, watchers, defaults, error handling), and decide each item as in step 3.
6. **Explain why in comments** wherever the reason cannot be read from the code, for example why a request version is needed.
7. **No unbacked 「行为不变」.** A commit message may say an existing feature's behaviour is unchanged only with its evidence, for example 「逐行对比 113 行，无差异」. Otherwise it writes 「未核对」.

After coding:

8. **Code tour.** Its 改之前 column comes from the current-state list and the baseline, marked 代码事实 or 实测 (`Code Tour`). A row the tour finds that the list missed is marked 推断 and becomes a self-test case.
9. **Self-test and test submission.** The self-test reruns the step-2 page cases on both the baseline and the new code. The test-submission note lists every intended behaviour change and asks testers to regress the old feature.

Control thread:

- Check the current-state list and the test plan in the DESIGN report before allowing EXECUTE.
- When reviewing commits, check that the move commit is a pure move, and that every 「行为不变」 claim has evidence.
- Ledger: `legacyChange` per repo, holding the list (each item and its decision), the baseline (where it is, which commit), the move commit, and the behaviour-change commits.
