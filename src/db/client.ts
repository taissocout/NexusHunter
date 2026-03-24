import { PrismaClient } from '@prisma/client';
export const prisma = new PrismaClient({ log: [{ level: 'error', emit: 'stdout' }] });
process.on('beforeExit', async () => { await prisma.$disconnect(); });
