# CCupid Compatibility Lab — PCAL-0.1

## Purpose

PCAL-0.1 is the first controlled instrument for measuring **pair-specific capability** without equating "two models are better than one" with "relationship history has computational value."

The experiment keeps four conditions separate:

1. **A alone** — individual baseline.
2. **B alone** — individual baseline.
3. **Fresh A+B** — same two CCs collaborating without relationship memory.
4. **Persistent A↔B** — same pair with accepted, contract-permitted relationship context.

## Core quantities

```text
Raw Relationship Lift = Persistent Pair − max(A, B)
History Lift          = Persistent Pair − Fresh Pair
```

Raw Relationship Lift includes ordinary multi-agent advantage and therefore is **not** evidence that history matters.

History Lift is only calculated when accepted relationship memory is both available and permitted by the active contract. Otherwise it remains `null`. Zero is a measurement; `null` means the experiment was not eligible to answer the question.

## PCAL-0.1 tasks

- **Diverge → Converge** → `diverge_converge`
- **Challenge → Repair** → `adversarial_synthesis`
- **Governed Handoff** → `governed_handoff`

Each task uses an inspectable keyword/rubric evaluator. Confidence is intentionally capped. This evaluator is an implementation and reproducibility instrument, not ground truth.

## Relationship context firewall

Fresh pair receives:

```text
Task
Current calibration instructions
No relationship memory
No tools
No external actions
No memory writes
```

Persistent pair may additionally receive:

```text
Accepted relationship-memory claims
```

only when the accepted relationship contract permits persistent relationship memory.

The adapter layer now explicitly carries `relationshipContext` into hosted/local model system context. This fixes an important v0.6 limitation where the field existed in the adapter interface but was not actually delivered to Ollama/OpenAI-compatible chat messages.

## No emergence claim

PCAL-0.1 can produce evidence such as:

```text
Persistent Pair score: 0.90
Fresh Pair score:      0.70
History Lift:          +0.20
```

That is **candidate evidence that accepted pair history improved this result under this instrument**.

It is not enough to conclude emergence. Promotion to an emergence claim would require, at minimum:

- repeated runs;
- multiple task classes;
- task randomization/blinding;
- evaluator diversity;
- order-effect controls;
- model/runtime version receipts;
- reproducible positive History Lift;
- tests against alternative explanations.

## Known v0.1 limitations

- Pair order is stable but not counterbalanced inside one run.
- The heuristic evaluator rewards rubric coverage, not deep semantic quality.
- A persistent model may carry provider-side state that CCupid cannot inspect.
- PCAL currently uses accepted relationship-memory claims as the explicit history treatment; other forms of learned coordination remain outside the treatment definition.
- Statistical significance is not yet computed.

These are documented limitations, not silently hidden assumptions.

## Data lineage

Each `PairCalibrationResult` stores:

- task key and capability key;
- four arm scores;
- Raw Relationship Lift;
- nullable History Lift;
- evaluator name/version;
- task prompt hash;
- response hashes for each arm;
- rubric evidence;
- token usage when supplied by the adapter;
- whether history context was actually available.

Aggregated relationship-level evidence is stored separately as `RelationshipObservedCapability`.

## Scientific boundary

The compatibility UI may be playful. The storage model is not allowed to be.

> **Pair observed ≠ emergence. History Lift ≠ proof. Unknown ≠ zero.**
