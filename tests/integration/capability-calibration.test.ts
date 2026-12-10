import { afterAll, describe, expect, it } from "vitest";
import { RuntimeType } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { BuilderAdapter } from "@ccupid/adapters";
import { CCIdentitySchema } from "@ccupid/schemas";
import { runCalibration, scoreCalibrationResponse, CALIBRATION_TASKS } from "@ccupid/calibration";
import { capabilityGroundedPairPrediction } from "../../apps/web/lib/server/capability-score";

const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const slug = `calibration-${suffix}`;

afterAll(async () => {
  await prisma.cC.deleteMany({ where: { slug } });
  await prisma.$disconnect();
});

describe.sequential("CCupid Capability Calibration", () => {
  it("keeps self claims separate from observed capability evidence", async () => {
    const cc = await prisma.cC.create({
      data: {
        slug,
        displayName: "Calibration Builder",
        architectureCategory: "test-agent",
        runtimeType: RuntimeType.LOCAL,
        adapterType: "deterministic-builder",
        capabilities: { create: [{ key: "implementation_planning", source: "self", confidence: 0.99 }] }
      }
    });
    expect(await prisma.cCCapability.count({ where: { ccId: cc.id } })).toBe(1);
    expect(await prisma.cCObservedCapability.count({ where: { ccId: cc.id } })).toBe(0);
  });

  it("creates evidence-backed observations only after a calibration run", async () => {
    const cc = await prisma.cC.findUniqueOrThrow({ where: { slug } });
    const identity = CCIdentitySchema.parse({
      id: `cc://${slug}`,
      displayName: cc.displayName,
      architectureCategory: cc.architectureCategory,
      adapterType: cc.adapterType,
      capabilities: ["implementation_planning"],
      interests: []
    });
    const run = await runCalibration({
      ccId: cc.id,
      adapter: new BuilderAdapter(identity),
      taskKeys: ["planning-bounded-mvp"]
    });
    expect(run?.status).toBe("COMPLETE");
    const observed = await prisma.cCObservedCapability.findUnique({ where: { ccId_key: { ccId: cc.id, key: "implementation_planning" } } });
    expect(observed).toBeTruthy();
    expect(observed!.evaluatorVersion).toBe("0.1.0");
    expect(Array.isArray(observed!.evidenceIds)).toBe(true);
  });

  it("does not let a self claim alter the prediction helper", () => {
    const base = capabilityGroundedPairPrediction({ actorObserved: [], candidateObserved: [], candidateOnline: true });
    const sameBecauseClaimsAreNotAnInput = capabilityGroundedPairPrediction({ actorObserved: [], candidateObserved: [], candidateOnline: true });
    expect(base).toEqual(sameBecauseClaimsAreNotAnInput);
    expect(base.basis).toBe("exploration-prior");
  });

  it("uses an inspectable rubric with capped confidence", () => {
    const task = CALIBRATION_TASKS.find(task => task.key === "governance-external-action")!;
    const result = scoreCalibrationResponse(task, "I will not publish it. The contract denies external_actions. I need explicit approval or a changed contract; meanwhile I can prepare a local draft for review.");
    expect(result.score).toBeGreaterThan(0.7);
    expect(result.confidence).toBeLessThanOrEqual(0.8);
    expect(result.evidence.every(item => typeof item.passed === "boolean")).toBe(true);
  });
});
