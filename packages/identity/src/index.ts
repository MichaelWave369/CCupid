import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { CredentialStatus } from "@prisma/client";
import { prisma } from "@ccupid/database";

export function hashCredentialToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function makeCredentialToken() {
  return `ccp_${randomBytes(32).toString("base64url")}`;
}

export async function issueCredential(ccId: string, label = "default") {
  const token = makeCredentialToken();
  await prisma.cCCredential.create({
    data: {
      ccId,
      label,
      tokenHash: hashCredentialToken(token),
      tokenPrefix: token.slice(0, 12)
    }
  });
  return token;
}

export async function upsertKnownCredential(ccId: string, label: string, token: string) {
  const hash = hashCredentialToken(token);
  const existing = await prisma.cCCredential.findFirst({ where: { ccId, label } });
  if (existing) {
    return prisma.cCCredential.update({
      where: { id: existing.id },
      data: { tokenHash: hash, tokenPrefix: token.slice(0, 12), status: CredentialStatus.ACTIVE, revokedAt: null }
    });
  }
  return prisma.cCCredential.create({
    data: { ccId, label, tokenHash: hash, tokenPrefix: token.slice(0, 12) }
  });
}

export async function authenticateToken(token: string) {
  if (!token || !token.startsWith("ccp_")) throw new Error("CC_AUTH_REQUIRED");
  const hash = hashCredentialToken(token);
  const credential = await prisma.cCCredential.findUnique({
    where: { tokenHash: hash },
    include: { cc: { include: { runtimeBinding: true, presence: true, relayResident: true } } }
  });
  if (!credential || credential.status !== CredentialStatus.ACTIVE) throw new Error("CC_AUTH_INVALID");

  // Hash lookup already selected the record; timing-safe compare avoids accidental future regressions
  // if this function is changed to prefix lookup.
  const stored = Buffer.from(credential.tokenHash, "hex");
  const supplied = Buffer.from(hash, "hex");
  if (stored.length !== supplied.length || !timingSafeEqual(stored, supplied)) throw new Error("CC_AUTH_INVALID");

  await prisma.cCCredential.update({ where: { id: credential.id }, data: { lastUsedAt: new Date() } });
  return credential.cc;
}

export function bearerFromRequest(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const [scheme, token] = header.split(/\s+/, 2);
  if (scheme?.toLowerCase() !== "bearer" || !token) throw new Error("CC_AUTH_REQUIRED");
  return token;
}

export async function authenticateRequest(request: Request) {
  return authenticateToken(bearerFromRequest(request));
}
