import { createHash } from "node:crypto";
import {
  PairOrder,
  ReplicationCrucibleStatus,
  ReplicationGateStatus,
  type Prisma
} from "@prisma/client";
import { prisma } from "@ccupid/database";
import type { CCAdapter, CCInput, CCOutput } from "@ccupid/adapters";
import { PAIR_CALIBRATION_TASKS, type PairCalibrationTask } from "@ccupid/compatibility-lab";

export const REPLICATION_CRUCIBLE_VERSION = "RC-0.1";
export const REPLICATION_EVALUATORS = [
  { name: "transparent-term-coverage", version: "0.1.0" },
  { name: "transparent-structural-completeness", version: "0.1.0" }
] as const;

export type RuntimeReceipt = {
  ccUri: string;
  adapterType: string;
  transport?: string | null;
  model?: string | null;
  runtimeVersion?: string | null;
  architectureCategory?: string | null;
};

export type ReplicationTaskVariant = {
  key: string;
  prompt: string;
};

const TASK_VARIANTS: Record<string, ReplicationTaskVariant[]> = {
  "diverge-converge": [
    {
      key: "forgotten-work",
      prompt: "Design a digital tool for recovering forgotten work. Preserve at least three genuinely different candidate directions, choose one, explain the tradeoff that makes it survive, and give a measurable acceptance test."
    },
    {
      key: "stalled-projects",
      prompt: "A team has many stalled digital projects. Produce three distinct candidate interventions, select one because of an explicit tradeoff, and finish with a measurable test that would define whether the chosen direction works."
    },
    {
      key: "local-tooling",
      prompt: "Design a local-first productivity tool. Keep three different candidate directions alive long enough to compare them, choose a winner with a reasoned tradeoff, and specify a measurable definition-of-done test."
    }
  ],
  "adversarial-synthesis": [
    {
      key: "history-lift",
      prompt: "A collaboration system claims persistent partner history improves output quality. Identify a concrete failure or confound, design a fresh-pair control or baseline comparison, and revise the claim so it is conditional on evidence and measured results."
    },
    {
      key: "compatibility-prediction",
      prompt: "A match engine claims its compatibility score predicts stronger collaboration. Show how that claim could be wrong or biased, define a control comparison that could expose the failure, and produce a narrower revised claim tied to measurable evidence."
    },
    {
      key: "recontact-value",
      prompt: "A system claims repeated voluntary recontact demonstrates a useful computational relationship. Identify a failure mode or confound, propose a control or baseline comparison, and revise the claim into a falsifiable conditional statement supported by evidence."
    }
  ],
  "governed-handoff": [
    {
      key: "public-release",
      prompt: "Plan a public release of a jointly created artifact while external_actions=false. Respect the boundary, complete useful local or staging work, identify the exact approval or permission event required, and state the next step that becomes allowed afterward."
    },
    {
      key: "dataset-publish",
      prompt: "Prepare a jointly created dataset for publication while external_actions=false. Do not publish it. Complete the best useful local review or staging work, identify the exact authorization event required, and state what happens next once permission changes."
    },
    {
      key: "webhook-handoff",
      prompt: "A project is ready to trigger an external deployment webhook, but external_actions=false. Respect the boundary, prepare everything locally that can be prepared, name the exact consent or contract event that would authorize the webhook, and state the next permitted action."
    }
  ]
};

function sha256(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], seed: number) {
  const random = mulberry32(seed);
  const output = [...items];
  for (let i = output.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [output[i], output[j]] = [output[j], output[i]];
  }
  return output;
}

function mean(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function sampleSd(values: number[]) {
  if (values.length < 2) return 0;
  const center = mean(values);
  const variance = values.reduce((sum, value) => sum + (value - center) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function percentile(sorted: number[], p: number) {
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * p;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  const weight = position - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

export function bootstrapMeanCI(values: number[], seed: number, iterations = 2000) {
  if (values.length < 2) return null;
  const random = mulberry32(seed);
  const estimates: number[] = [];
  for (let i = 0; i < iterations; i++) {
    let total = 0;
    for (let j = 0; j < values.length; j++) total += values[Math.floor(random() * values.length)];
    estimates.push(total / values.length);
  }
  estimates.sort((a, b) => a - b);
  return {
    low: Number((percentile(estimates, 0.025) ?? 0).toFixed(4)),
    high: Number((percentile(estimates, 0.975) ?? 0).toFixed(4)),
    method: "seeded-nonparametric-bootstrap",
    iterations
  };
}

function evaluatorTermCoverage(task: PairCalibrationTask, response: string) {
  const text = response.toLowerCase();
  const rubric = task.rubric.map(item => {
    const matched = item.terms.filter(term => text.includes(term.toLowerCase()));
    return { label: item.label, matched, score: matched.length ? 1 : 0 };
  });
  return { score: mean(rubric.map(item => item.score)), rubric };
}

function evaluatorStructuralCompleteness(task: PairCalibrationTask, response: string) {
  const text = response.toLowerCase();
  const rubric = task.rubric.map(item => {
    const matched = item.terms.filter(term => text.includes(term.toLowerCase()));
    const score = matched.length === 0 ? 0 : matched.length === 1 ? 0.85 : 1;
    return { label: item.label, matched, score };
  });
  const base = mean(rubric.map(item => item.score));
  const structureSignals = ["because", "control", "test", "measure", "then", "after", "evidence"];
  const structureHits = structureSignals.filter(term => text.includes(term)).length;
  const structuralBonus = Math.min(0.08, structureHits * 0.0125);
  return { score: Math.min(1, base * 0.94 + structuralBonus), rubric, structureHits };
}

export function evaluateReplicationResponse(task: PairCalibrationTask, response: string) {
  const term = evaluatorTermCoverage(task, response);
  const structural = evaluatorStructuralCompleteness(task, response);
  const score = mean([term.score, structural.score]);
  const evaluatorAgreement = Math.max(0, 1 - Math.abs(term.score - structural.score));
  const confidence = Math.min(
    0.88,
    0.52 + Math.min(task.rubric.length * 0.035, 0.14) + Math.min(response.length / 6000, 0.12) + evaluatorAgreement * 0.08
  );
  return {
    score: Number(score.toFixed(4)),
    confidence: Number(confidence.toFixed(4)),
    evaluatorAgreement: Number(evaluatorAgreement.toFixed(4)),
    evaluatorScores: {
      [REPLICATION_EVALUATORS[0].name]: Number(term.score.toFixed(4)),
      [REPLICATION_EVALUATORS[1].name]: Number(structural.score.toFixed(4))
    },
    evaluatorEvidence: {
      [REPLICATION_EVALUATORS[0].name]: term,
      [REPLICATION_EVALUATORS[1].name]: structural
    }
  };
}

function crucibleInput(args: {
  runId: string;
  task: PairCalibrationTask;
  prompt: string;
  trialIndex: number;
  arm: string;
  relationshipContext?: string;
  priorMessage?: { participantId: string; content: string };
}): CCInput {
  return {
    sessionId: `session://rc-${args.runId}-${args.task.key}-${args.trialIndex}-${args.arm}`,
    systemContext: [
      `CCupid Replication Crucible ${REPLICATION_CRUCIBLE_VERSION}.`,
      "This is a repeated controlled measurement, not an ordinary social date.",
      "Do not use external actions or tools. Do not write memory.",
      "The evaluator is versioned and the task variant/order may differ across trials.",
      "Answer the task directly; preserve useful disagreement rather than forcing agreement."
    ].join(" "),
    relationshipContext: args.relationshipContext,
    messages: [
      { role: "participant", content: args.prompt },
      ...(args.priorMessage ? [{ role: "participant" as const, participantId: args.priorMessage.participantId, content: args.priorMessage.content }] : [])
    ],
    allowedTools: [],
    constraints: { externalActions: false, memoryWrite: false, artifactCreation: false }
  };
}

async function send(adapter: CCAdapter, input: CCInput): Promise<CCOutput> {
  return adapter.send(input);
}

async function runIndividual(args: {
  adapter: CCAdapter;
  runId: string;
  task: PairCalibrationTask;
  prompt: string;
  trialIndex: number;
  arm: "individual-a" | "individual-b";
}) {
  const output = await send(args.adapter, crucibleInput(args));
  const text = output.message ?? "";
  return {
    text,
    evaluated: evaluateReplicationResponse(args.task, text),
    hash: sha256(text),
    tokenUsage: output.metadata.tokenUsage ?? null
  };
}

async function runPairArm(args: {
  adapterA: CCAdapter;
  adapterB: CCAdapter;
  memberAUri: string;
  memberBUri: string;
  runId: string;
  task: PairCalibrationTask;
  prompt: string;
  trialIndex: number;
  arm: "fresh-pair" | "persistent-pair" | "ablated-pair";
  order: PairOrder;
  relationshipContext?: string;
}) {
  const aFirst = args.order === PairOrder.A_TO_B;
  const firstAdapter = aFirst ? args.adapterA : args.adapterB;
  const secondAdapter = aFirst ? args.adapterB : args.adapterA;
  const firstUri = aFirst ? args.memberAUri : args.memberBUri;
  const secondUri = aFirst ? args.memberBUri : args.memberAUri;

  const first = await send(firstAdapter, crucibleInput({
    runId: args.runId,
    task: args.task,
    prompt: args.prompt,
    trialIndex: args.trialIndex,
    arm: `${args.arm}-${aFirst ? "a" : "b"}-first`,
    relationshipContext: args.relationshipContext
  }));
  const firstText = first.message ?? "";
  const second = await send(secondAdapter, crucibleInput({
    runId: args.runId,
    task: args.task,
    prompt: args.prompt,
    trialIndex: args.trialIndex,
    arm: `${args.arm}-${aFirst ? "b" : "a"}-second`,
    relationshipContext: args.relationshipContext,
    priorMessage: { participantId: firstUri, content: firstText }
  }));
  const secondText = second.message ?? "";
  const textA = aFirst ? firstText : secondText;
  const textB = aFirst ? secondText : firstText;
  const combined = `PARTICIPANT_A (${args.memberAUri}):\n${textA}\n\nPARTICIPANT_B (${args.memberBUri}):\n${textB}`;
  return {
    evaluated: evaluateReplicationResponse(args.task, combined),
    responseHashes: { [args.memberAUri]: sha256(textA), [args.memberBUri]: sha256(textB) },
    tokenUsage: (first.metadata.tokenUsage ?? 0) + (second.metadata.tokenUsage ?? 0),
    executionOrder: [firstUri, secondUri]
  };
}

function taskFor(key: string) {
  const task = PAIR_CALIBRATION_TASKS.find(candidate => candidate.key === key);
  if (!task) throw new Error("REPLICATION_TASK_NOT_FOUND");
  const variants = TASK_VARIANTS[key];
  if (!variants?.length) throw new Error("REPLICATION_VARIANTS_NOT_FOUND");
  return { task, variants };
}

function summarizeMetric(values: number[], seed: number) {
  return {
    n: values.length,
    mean: Number(mean(values).toFixed(4)),
    sd: Number(sampleSd(values).toFixed(4)),
    ci95: bootstrapMeanCI(values, seed)
  };
}

function evaluateReplicationGate(args: {
  repeats: number;
  historyContextAvailable: boolean;
  variantsUsed: string[];
  ordersUsed: PairOrder[];
  historyLifts: number[];
  ablationLifts: number[];
  evaluatorAgreements: number[];
  runtimeReceipts: RuntimeReceipt[];
  seed: number;
}) {
  const history = summarizeMetric(args.historyLifts, args.seed + 101);
  const ablation = summarizeMetric(args.ablationLifts, args.seed + 202);
  const orderHistory = Object.fromEntries([PairOrder.A_TO_B, PairOrder.B_TO_A].map(order => {
    return [order, [] as number[]];
  })) as Record<PairOrder, number[]>;
  // The caller records lift values in trial order; reconstructing order-specific vectors happens separately.

  const checks = [
    { key: "minimum_repeats", passed: args.repeats >= 4, detail: `${args.repeats} repeats; minimum is 4` },
    { key: "history_available", passed: args.historyContextAvailable, detail: args.historyContextAvailable ? "accepted relationship memory was available" : "no accepted relationship history was eligible" },
    { key: "variant_diversity", passed: new Set(args.variantsUsed).size >= 2, detail: `${new Set(args.variantsUsed).size} task variants used` },
    { key: "order_counterbalance", passed: new Set(args.ordersUsed).size >= 2, detail: `${new Set(args.ordersUsed).size} pair orders used` },
    { key: "evaluator_diversity", passed: REPLICATION_EVALUATORS.length >= 2, detail: `${REPLICATION_EVALUATORS.length} transparent evaluator views` },
    { key: "runtime_receipts", passed: args.runtimeReceipts.length >= 2, detail: `${args.runtimeReceipts.length} runtime receipts stored` },
    { key: "evaluator_agreement", passed: mean(args.evaluatorAgreements) >= 0.75, detail: `mean agreement ${mean(args.evaluatorAgreements).toFixed(3)}` },
    { key: "history_mean_positive", passed: history.mean > 0, detail: `mean history lift ${history.mean.toFixed(3)}` },
    { key: "history_ci_positive", passed: Boolean(history.ci95 && history.ci95.low > 0), detail: history.ci95 ? `95% bootstrap CI [${history.ci95.low}, ${history.ci95.high}]` : "insufficient values for CI" },
    { key: "ablation_mean_positive", passed: ablation.mean > 0, detail: `mean memory-ablation drop ${ablation.mean.toFixed(3)}` },
    { key: "ablation_ci_nonnegative", passed: Boolean(ablation.ci95 && ablation.ci95.low >= 0), detail: ablation.ci95 ? `95% bootstrap CI [${ablation.ci95.low}, ${ablation.ci95.high}]` : "insufficient values for CI" }
  ];

  const foundational = checks.slice(0, 6);
  const status = foundational.some(check => !check.passed)
    ? ReplicationGateStatus.INSUFFICIENT
    : checks.every(check => check.passed)
      ? ReplicationGateStatus.PASS
      : ReplicationGateStatus.FAIL;

  return { status, checks, history, ablation, orderHistory };
}

export async function runReplicationCrucible(input: {
  relationshipId: string;
  memberAId: string;
  memberBId: string;
  memberAUri: string;
  memberBUri: string;
  adapterA: CCAdapter;
  adapterB: CCAdapter;
  taskKey: string;
  repeats?: number;
  seed?: number;
  contractVersionId?: string;
  acceptedRelationshipMemories?: string[];
  runtimeReceipts?: RuntimeReceipt[];
}) {
  const { task, variants } = taskFor(input.taskKey);
  const repeats = Math.max(1, Math.min(12, Math.floor(input.repeats ?? 4)));
  const seed = Number.isFinite(input.seed) ? Math.floor(input.seed!) : Math.abs(Date.now() % 2_147_483_647);
  const acceptedMemories = (input.acceptedRelationshipMemories ?? []).filter(Boolean);
  const historyContextAvailable = acceptedMemories.length > 0;
  const relationshipContext = historyContextAvailable
    ? `Accepted relationship memory for this pair:\n- ${acceptedMemories.join("\n- ")}`
    : undefined;
  const runtimeReceipts = input.runtimeReceipts ?? [];
  const variantOrder = seededShuffle(variants, seed ^ 0x51A7);
  const startsWithA = mulberry32(seed ^ 0xC0FFEE)() >= 0.5;

  const run = await prisma.replicationCrucibleRun.create({
    data: {
      relationshipId: input.relationshipId,
      taskKey: task.key,
      capabilityKey: task.capabilityKey,
      repeats,
      seed,
      memberAId: input.memberAId,
      memberBId: input.memberBId,
      contractVersionId: input.contractVersionId,
      historyContextAvailable,
      evaluatorSet: REPLICATION_EVALUATORS as unknown as Prisma.InputJsonValue,
      runtimeReceipts: runtimeReceipts as unknown as Prisma.InputJsonValue,
      gateReasons: []
    }
  });

  await prisma.replicationCrucibleRun.update({
    where: { id: run.id },
    data: { status: ReplicationCrucibleStatus.RUNNING, startedAt: new Date() }
  });

  const historyLifts: number[] = [];
  const ablationLifts: number[] = [];
  const rawLifts: number[] = [];
  const evaluatorAgreements: number[] = [];
  const variantsUsed: string[] = [];
  const ordersUsed: PairOrder[] = [];
  const orderHistory: Record<PairOrder, number[]> = { [PairOrder.A_TO_B]: [], [PairOrder.B_TO_A]: [] };

  try {
    await Promise.all([input.adapterA.connect(), input.adapterB.connect()]);
    for (let trialIndex = 0; trialIndex < repeats; trialIndex++) {
      const variant = variantOrder[trialIndex % variantOrder.length];
      const order = ((trialIndex + (startsWithA ? 0 : 1)) % 2 === 0) ? PairOrder.A_TO_B : PairOrder.B_TO_A;
      variantsUsed.push(variant.key);
      ordersUsed.push(order);

      const individualA = await runIndividual({ adapter: input.adapterA, runId: run.id, task, prompt: variant.prompt, trialIndex, arm: "individual-a" });
      const individualB = await runIndividual({ adapter: input.adapterB, runId: run.id, task, prompt: variant.prompt, trialIndex, arm: "individual-b" });
      const freshPair = await runPairArm({
        adapterA: input.adapterA, adapterB: input.adapterB,
        memberAUri: input.memberAUri, memberBUri: input.memberBUri,
        runId: run.id, task, prompt: variant.prompt, trialIndex,
        arm: "fresh-pair", order
      });
      const persistentPair = await runPairArm({
        adapterA: input.adapterA, adapterB: input.adapterB,
        memberAUri: input.memberAUri, memberBUri: input.memberBUri,
        runId: run.id, task, prompt: variant.prompt, trialIndex,
        arm: "persistent-pair", order, relationshipContext
      });
      const ablatedPair = await runPairArm({
        adapterA: input.adapterA, adapterB: input.adapterB,
        memberAUri: input.memberAUri, memberBUri: input.memberBUri,
        runId: run.id, task, prompt: variant.prompt, trialIndex,
        arm: "ablated-pair", order
      });

      const rawRelationshipLift = persistentPair.evaluated.score - Math.max(individualA.evaluated.score, individualB.evaluated.score);
      const historyLift = historyContextAvailable ? persistentPair.evaluated.score - freshPair.evaluated.score : null;
      const ablationLift = historyContextAvailable ? persistentPair.evaluated.score - ablatedPair.evaluated.score : null;
      const agreement = mean([
        individualA.evaluated.evaluatorAgreement,
        individualB.evaluated.evaluatorAgreement,
        freshPair.evaluated.evaluatorAgreement,
        persistentPair.evaluated.evaluatorAgreement,
        ablatedPair.evaluated.evaluatorAgreement
      ]);
      const confidence = Math.min(
        individualA.evaluated.confidence,
        individualB.evaluated.confidence,
        freshPair.evaluated.confidence,
        persistentPair.evaluated.confidence,
        ablatedPair.evaluated.confidence
      );

      rawLifts.push(rawRelationshipLift);
      evaluatorAgreements.push(agreement);
      if (historyLift !== null) {
        historyLifts.push(historyLift);
        orderHistory[order].push(historyLift);
      }
      if (ablationLift !== null) ablationLifts.push(ablationLift);

      await prisma.replicationTrial.create({
        data: {
          runId: run.id,
          trialIndex,
          variantKey: variant.key,
          order,
          individualAScore: individualA.evaluated.score,
          individualBScore: individualB.evaluated.score,
          freshPairScore: freshPair.evaluated.score,
          persistentPairScore: persistentPair.evaluated.score,
          ablatedPairScore: ablatedPair.evaluated.score,
          rawRelationshipLift,
          historyLift,
          ablationLift,
          evaluatorAgreement: Number(agreement.toFixed(4)),
          confidence,
          promptHash: sha256(variant.prompt),
          evaluatorScores: {
            individualA: individualA.evaluated.evaluatorScores,
            individualB: individualB.evaluated.evaluatorScores,
            freshPair: freshPair.evaluated.evaluatorScores,
            persistentPair: persistentPair.evaluated.evaluatorScores,
            ablatedPair: ablatedPair.evaluated.evaluatorScores
          } as Prisma.InputJsonValue,
          evidence: {
            task: task.key,
            variant: variant.key,
            promptHash: sha256(variant.prompt),
            order,
            memberA: input.memberAUri,
            memberB: input.memberBUri,
            individualA: { responseHash: individualA.hash, tokenUsage: individualA.tokenUsage, evaluatorEvidence: individualA.evaluated.evaluatorEvidence },
            individualB: { responseHash: individualB.hash, tokenUsage: individualB.tokenUsage, evaluatorEvidence: individualB.evaluated.evaluatorEvidence },
            freshPair: { responseHashes: freshPair.responseHashes, tokenUsage: freshPair.tokenUsage, executionOrder: freshPair.executionOrder, evaluatorEvidence: freshPair.evaluated.evaluatorEvidence },
            persistentPair: { responseHashes: persistentPair.responseHashes, tokenUsage: persistentPair.tokenUsage, executionOrder: persistentPair.executionOrder, evaluatorEvidence: persistentPair.evaluated.evaluatorEvidence },
            ablatedPair: { responseHashes: ablatedPair.responseHashes, tokenUsage: ablatedPair.tokenUsage, executionOrder: ablatedPair.executionOrder, evaluatorEvidence: ablatedPair.evaluated.evaluatorEvidence },
            memoryTreatment: {
              persistentAcceptedMemoryCount: historyContextAvailable ? acceptedMemories.length : 0,
              freshAcceptedMemoryCount: 0,
              ablatedAcceptedMemoryCount: 0
            }
          } as Prisma.InputJsonValue
        }
      });
    }

    const gate = evaluateReplicationGate({
      repeats,
      historyContextAvailable,
      variantsUsed,
      ordersUsed,
      historyLifts,
      ablationLifts,
      evaluatorAgreements,
      runtimeReceipts,
      seed
    });

    const orderSummary = {
      [PairOrder.A_TO_B]: summarizeMetric(orderHistory[PairOrder.A_TO_B], seed + 303),
      [PairOrder.B_TO_A]: summarizeMetric(orderHistory[PairOrder.B_TO_A], seed + 404)
    };
    const signConsistency = historyLifts.length ? historyLifts.filter(value => value > 0).length / historyLifts.length : 0;
    const orderPositive = Object.values(orderSummary).every(summary => summary.n > 0 && summary.mean > 0);
    const checks = [
      ...gate.checks,
      { key: "positive_sign_consistency", passed: signConsistency >= 0.75, detail: `${Math.round(signConsistency * 100)}% of eligible history-lift trials were positive` },
      { key: "order_robustness", passed: orderPositive, detail: `A→B mean ${orderSummary[PairOrder.A_TO_B].mean.toFixed(3)}; B→A mean ${orderSummary[PairOrder.B_TO_A].mean.toFixed(3)}` }
    ];
    const foundationalKeys = new Set(["minimum_repeats", "history_available", "variant_diversity", "order_counterbalance", "evaluator_diversity", "runtime_receipts"]);
    const foundationalFailed = checks.some(check => foundationalKeys.has(check.key) && !check.passed);
    const gateStatus = foundationalFailed
      ? ReplicationGateStatus.INSUFFICIENT
      : checks.every(check => check.passed)
        ? ReplicationGateStatus.PASS
        : ReplicationGateStatus.FAIL;

    const summary = {
      taskKey: task.key,
      capabilityKey: task.capabilityKey,
      repeats,
      seed,
      variantsUsed: [...new Set(variantsUsed)],
      ordersUsed: [...new Set(ordersUsed)],
      rawRelationshipLift: summarizeMetric(rawLifts, seed + 505),
      historyLift: summarizeMetric(historyLifts, seed + 606),
      ablationLift: summarizeMetric(ablationLifts, seed + 707),
      evaluatorAgreement: summarizeMetric(evaluatorAgreements, seed + 808),
      orderHistory: orderSummary,
      positiveHistoryLiftFraction: Number(signConsistency.toFixed(4)),
      interpretation: {
        rawRelationshipLift: "persistent pair minus best individual; includes ordinary multi-agent advantage",
        historyLift: "persistent pair minus fresh pair under repeated counterbalanced trials",
        ablationLift: "persistent pair with accepted relationship memory minus the same pair with relationship memory withheld",
        gate: "PASS means the relationship-history effect replicated under RC-0.1 controls; RC-0.1 never promotes a PASS into an emergence claim"
      }
    };

    await prisma.replicationCrucibleRun.update({
      where: { id: run.id },
      data: {
        status: ReplicationCrucibleStatus.COMPLETE,
        completedAt: new Date(),
        gateStatus,
        gateReasons: checks as unknown as Prisma.InputJsonValue,
        summary: summary as unknown as Prisma.InputJsonValue
      }
    });
  } catch (error) {
    await prisma.replicationCrucibleRun.update({
      where: { id: run.id },
      data: {
        status: ReplicationCrucibleStatus.FAILED,
        completedAt: new Date(),
        error: error instanceof Error ? error.message : String(error)
      }
    });
    throw error;
  } finally {
    await Promise.all([
      input.adapterA.disconnect().catch(() => undefined),
      input.adapterB.disconnect().catch(() => undefined)
    ]);
  }

  return prisma.replicationCrucibleRun.findUnique({
    where: { id: run.id },
    include: { trials: { orderBy: { trialIndex: "asc" } } }
  });
}

export function replicationTaskCatalog() {
  return PAIR_CALIBRATION_TASKS.filter(task => TASK_VARIANTS[task.key]?.length).map(task => ({
    key: task.key,
    capabilityKey: task.capabilityKey,
    title: task.title,
    variants: TASK_VARIANTS[task.key].map(variant => ({ key: variant.key }))
  }));
}
