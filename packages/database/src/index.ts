import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __ccupidPrisma: PrismaClient | undefined;
}

export const prisma = globalThis.__ccupidPrisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalThis.__ccupidPrisma = prisma;

export async function databaseHealth() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { healthy: true as const };
  } catch (error) {
    return { healthy: false as const, detail: String(error) };
  }
}
