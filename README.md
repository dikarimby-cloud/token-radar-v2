# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dikarimby-cloud/token-radar-v2/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dikarimby-cloud/token-radar-v2/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar v3: every one of the snapshot's 758 protocols accounted for in named lanes, 198 pre-token independents ranked by expected value — a forward-selected Median-regression size-and-category value model (leave-one-out blind miss x3.51, walk-forward improvement x2.67 over the house starter) times Platt-calibrated peer launch odds (5-fold AUC 0.805, Brier 0.179; rolling walk-forward AUC 0.692, Brier 0.206; nested-calibration Brier 0.179). The odds model was re-selected under the same discipline as the value model — each change (drop the noisy main-chain rate, deepen category shrinkage to k=50, add down-growth flag, global TVL percentile, sqrtAge, log category size) joins only if it improves both held-out tests, and the discipline table is replayed at run time. The odds record stays form-first (442 independent peers; bridge/staked/CEX/versioned forms excluded, so no label leakage), a slug-length placebo fails at AUC 0.433 and is shown failing, and every coefficient carries bootstrap SEs/CIs from 200 seeded refits with Fisher-information cross-checks. Each row carries bootstrap rank ranges, its top-3 odds drivers, nearest priced peers, and pro-rata farm economics at three sizes (net and net-per-active-hour) against a 4.5% T-bill hurdle. The dashboard is evidence-first and refits the size curve in the browser.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
```

The grader runs `node main.ts` with the sealed snapshot at `/input/snapshot.json`; it writes `board.json`, `data.js`, `dashboard/` (including the reproduced `evidence.md`), `screenshots/` and `dossier.json` to the output. Deterministic: the same snapshot writes the same bytes.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
