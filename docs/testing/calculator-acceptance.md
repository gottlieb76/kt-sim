# Calculator migration acceptance

These are the acceptance scenarios for [story #5](https://github.com/gottlieb76/kt-sim/issues/5).
Run the [independent acceptance task #34](https://github.com/gottlieb76/kt-sim/issues/34) after calculator migration and workbench integration.

The calculator compatibility and keyboard scenarios in `src/acceptance/` are
executable baselines. During migration, run them against the composed calculator
and its workbench integration. The remaining scenarios define the evidence to
collect or automate as the implementation lands.

| Scenario | Given | When | Then |
|---|---|---|---|
| Exact migration parity | Every supported 1-12 D6 configuration, all hit and crit target pairs, three reroll policies, and budgets from zero through pool size | Run the fixed and composed calculators against the same settings before cutover | Exact canonical states, eligibility, summaries, and displayed projections agree at the initial checkpoint and every reroll checkpoint, including unused slots. Compare invalid configurations and record every discrepancy as a migration blocker. |
| Independent probability checks | Two labelled D6s, all threshold pairs and policies, and budgets of zero, one, or two | Enumerate original dice, targets, and replacements independently at each checkpoint | Exact distributions and retained eligibility agree. Face 2 stays selectable when it classifies as a crit, non-crits reroll original misses first, and a same-face replacement stays ineligible. Run closed-form checks across all supported pool sizes as an additional oracle. |
| Named stage state | A developer-defined plan that rolls, selects, replaces, classifies, and explicitly reduces state | Run the plan and reorder compatible stages using the documented example | Named exact results appear in declaration order. Earlier snapshots remain inspectable and unchanged. An incompatible stage or one requiring discarded facts receives an actionable error. Reuse #4 engine evidence and verify the calculator recipe and inspector wiring. |
| Stage inspection | A completed result with a selected final checkpoint | Use the keyboard to select earlier checkpoints and unclassified stages | Selection is announced and the view uses the completed evaluation. The view shows exact fractions and stage-appropriate facts. Classification summaries require a classified result. Labels distinguish reduced state from retained history. |
| Changes and recovery | A selected final stage, a pending calculation where applicable, or a previous successful result | Shrink the reroll budget, reset, or trigger an invalid input or explicit evaluation limit | The selection clamps when needed and reset restores the example. Errors identify the problem and a useful correction. In-flight and failed calculations publish no stale or partial results. A corrected configuration yields fresh exact results. |
| Responsiveness | Representative cases and worst-supported 12-D6 cases at high budgets | Measure evaluation and rendering, edit settings rapidly, and select stages | Supported settings finish within the declared evaluation limits and stage selection performs no new evaluation. If worker execution is used, check that a superseded request can be cancelled, late replies cannot replace current results, and exact fractions survive transfer. Record the cases, environment, timings, and limits. |
| Accessible presentation | The running workbench on desktop and a narrow viewport | Make changes and inspect named stages with keyboard navigation | Controls have useful accessible names and visible focus. Exact results, stage selection, scrolling, status, and errors remain usable. Inspect loading and empty states wherever applicable. |
| Runnable documentation | A fresh checkout with supported Node | Follow the documented workbench and extension examples | The examples run, explain retained state and supported limits, and demonstrate developer-defined stages. Record results for typecheck, lint, tests, and build. |

Retain the independent probability and workbench coverage after the legacy
comparison path is removed. Acceptance is complete when the tester records the
results and resolves or escalates material discrepancies.
