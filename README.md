# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dikarimby-cloud/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dikarimby-cloud/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar v2: every one of the snapshot's 758 protocols accounted for in named lanes, 198 pre-token independents ranked by expected value — a forward-selected Median-regression size-and-category value model (leave-one-out blind miss x3.51, walk-forward improvement x2.67 over the house starter) times Platt-calibrated peer launch odds (5-fold AUC 0.77, Brier 0.193; rolling walk-forward AUC 0.656 disclosed). Every term joins only if it improves both blind tests; a slug-length placebo fails at AUC 0.433 and is shown failing. Each row carries bootstrap rank ranges from 200 seeded refits, nearest priced peers, and pro-rata farm economics at three sizes against a 4.5% T-bill hurdle. The dashboard is evidence-first and refits the size curve in the browser.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
```

The grader runs `node main.ts` with the sealed snapshot at `/input/snapshot.json`; it writes `board.json`, `data.js`, `dashboard/` (including the reproduced `evidence.md`), `screenshots/` and `dossier.json` to the output. Deterministic: the same snapshot writes the same bytes.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
