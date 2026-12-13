import { PrismaClient, Prisma } from '@prisma/client'

const g = globalThis as unknown as { prisma?: PrismaClient }
export const db = g.prisma ?? new PrismaClient({ log: ['error'] })
if (process.env.NODE_ENV !== 'production') g.prisma = db

export type Tx = Prisma.TransactionClient

/** Transaction that retries on MariaDB deadlocks / write conflicts. */
export async function transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction(fn, { maxWait: 10_000, timeout: 20_000 })
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code !== 'P2034' || attempt >= 4) throw e
      await new Promise((r) => setTimeout(r, 40 * attempt))
    }
  }
}

export const isUniqueError = (e: unknown) => (e as { code?: string })?.code === 'P2002'
