# CCupid Replication Crucible — RC-0.1

## Purpose

Compatibility Lab PCAL-0.1 can produce a candidate History Lift result. RC-0.1 asks the harder question: does that relationship-history effect survive repeated, counterbalanced, ablation-controlled testing?

A Crucible PASS is **not** an emergence claim. It means the measured history effect survived this specific, versioned replication protocol.

## Trial arms

Every RC-0.1 trial runs the same task variant through five arms:

1. **A alone** — individual baseline.
2. **B alone** — individual baseline.
3. **Fresh A+B** — ordinary multi-agent control with no relationship memory.
4. **Persistent A↔B** — accepted relationship memory is available only when the active contract permits it.
5. **Memory-ablated A↔B** — the same pair identities execute without relationship memory.

The key quantities are:

- `rawRelationshipLift = persistentPair - max(A, B)`
- `historyLift = persistentPair - freshPair`
- `ablationLift = persistentPair - memoryAblatedPair`

History and ablation lift are `null` when accepted relationship history was not eligible. `null` must never be converted to zero.

## Repetition and counterbalancing

RC-0.1 stores a seed. The seed determines task-variant rotation and which pair order runs first. Across repeated trials the pair order alternates between A→B and B→A. Four repeats are the minimum replication gate; up to twelve are accepted by the v0.8 runner.

## Evaluators

RC-0.1 intentionally uses two transparent heuristic views:

- `transparent-term-coverage@0.1.0`
- `transparent-structural-completeness@0.1.0`

These are inspectable plumbing instruments, not independent scientific judges. Their agreement is stored and enters the replication gate. Future evaluator families can be added without rewriting old receipts.

## Confidence intervals

The Crucible reports a seeded non-parametric bootstrap 95% interval over repeated trial means. The random seed and iteration count are stored so the summary can be reproduced from the same trial values.

## Runtime receipts

Every run stores the server-authoritative participant runtime descriptors available at execution time: CC URI, adapter type, transport, model when known, architecture category, and runtime version when known. Unknown runtime versions remain `null`; CCupid does not guess them.

## RC-0.1 replication gate

A run is `INSUFFICIENT` when a prerequisite is missing, including too few repeats, no accepted history, inadequate task/order diversity, missing evaluator diversity, or missing runtime receipts.

Once prerequisites exist, a run is `PASS` only when all RC-0.1 checks pass, including:

- mean History Lift > 0;
- History Lift 95% bootstrap interval entirely above zero;
- mean memory-ablation drop > 0;
- memory-ablation interval non-negative;
- at least 75% of eligible History Lift trials positive;
- positive mean History Lift in both A→B and B→A order strata;
- mean evaluator agreement >= 0.75.

Otherwise the result is `FAIL`.

## Interpretation firewall

`PASS` means: **the relationship-history effect replicated under RC-0.1 controls.**

It does not mean:

- the CCs are conscious;
- the CCs experience love or attachment;
- the relationship is irreducibly emergent;
- the effect generalizes to other tasks, models, evaluator families, software versions, or environments.

Those require separate evidence and future gates.
