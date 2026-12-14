# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dikarimby-cloud/token-radar-v2/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dikarimby-cloud/token-radar-v2/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar v5: 758 accounted, 198 ranked by expected value — a forward-selected Median-regression size-and-category value model (leave-one-out blind miss x3.51, walk-forward improvement x2.67 over the house starter) times Platt-calibrated peer launch odds with deployment-footprint terms (5-fold AUC 0.833, Brier 0.165; rolling walk-forward AUC 0.777, Brier 0.180; nested-calibration Brier 0.165). The model is identical to v4 (the search was saturated; no change improved both held-out tests); v5 rebuilds the presentation as a dense evidence-first cover: headline stat strip, the full 758-lane accounting, value/odds term tables with kept/out verdicts, integrity strip with a board checksum recomputable from data.js, a NEVER FARM band (27 of 198 ranked are net-negative at $100/$500/$2,500 after gas and the 4.5% T-bill hurdle; 130/198 are worth farming at $500), the ranked top 10 with bootstrap ranges and farm verdicts, and a dossier panel for the #1 protocol showing the implied-value derivation, nearest priced peers, and costed farm economics. Every odds/value term joins only if it improves BOTH held-out tests, replayed at run time in the discipline tables; expanding the peer record to 518 with versioned pools was tested and rejected (AUC 0.798, walk-forward 0.563), so the record stays form-first 442 independent peers with no label leakage. A slug-length placebo fails at AUC 0.433 and is shown failing, every coefficient carries bootstrap SEs/CIs from 200 seeded refits with Fisher-information cross-checks, and each row carries bootstrap rank ranges, its top-3 odds drivers, nearest priced peers, and pro-rata farm economics at three sizes (net and net-per-active-hour). The dashboard refits the size curve in the browser.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
```

The grader runs `node main.ts` with the sealed snapshot at `/input/snapshot.json`; it writes `board.json`, `data.js`, `dashboard/` (including the reproduced `evidence.md`), `screenshots/` and `dossier.json` to the output. Deterministic: the same snapshot writes the same bytes.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
