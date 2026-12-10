
import { ContractStatus } from "@prisma/client";
import { prisma } from "@ccupid/database";
import { PermissionKeySchema } from "@ccupid/schemas";
import { appendLedger } from "../../../../lib/server/ledger";
import { fail, ok } from "../../../../lib/server/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await request.json() as { relationshipId?: string; permissions?: Record<string, boolean> };
    if (!body.relationshipId || !body.permissions) throw new Error("INVALID_CONTRACT_REQUEST");
    const relationship = await prisma.relationship.findUnique({ where: { id: body.relationshipId } });
    if (!relationship) throw new Error("RELATIONSHIP_NOT_FOUND");
    const permissions: Array<{ key: string; value: boolean | number }> = Object.entries(body.permissions).map(([key,value]) => ({ key: PermissionKeySchema.parse(key), value: Boolean(value) }));
    if (body.permissions.autonomous_recontact === true) permissions.push({ key: "max_recontacts_per_day", value: 3 });
    let contract = await prisma.contract.findFirst({ where: { relationshipId: relationship.id }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } });
    if (!contract) contract = await prisma.contract.create({ data: { relationshipId: relationship.id }, include: { versions: true } });
    const nextVersion = (contract.versions[0]?.version ?? 0) + 1;
    if (contract.versions[0] && contract.versions[0].status !== ContractStatus.REVOKED) await prisma.contractVersion.update({ where: { id: contract.versions[0].id }, data: { status: ContractStatus.SUPERSEDED } });
    const version = await prisma.contractVersion.create({ data: { contractId: contract.id, version: nextVersion, permissions: { create: permissions.map(p=>({ key:p.key, value:p.value })) } }, include: { permissions: true, acceptances: true } });
    await appendLedger({ relationshipId: relationship.id, eventType: "contract.proposed", subjectId: version.id, contractVersion: version.version, payload: { permissions: body.permissions } });
    return ok(version, 201);
  } catch(e) { return fail(e); }
}
