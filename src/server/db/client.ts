import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

// One PrismaClient per server process. In dev, Next.js hot reload re-evaluates modules,
// so the client is cached on globalThis to avoid exhausting database connections.
// The connection is opened lazily on the first query, so importing this file never
// requires DATABASE_URL (e.g. during `next build`).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
