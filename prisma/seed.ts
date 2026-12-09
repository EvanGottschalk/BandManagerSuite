// Seeds local development data: the dev user and Night Delay (owned by the dev user).
// Safe to re-run: everything is upserted.
// Run with: npm run db:seed
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { DEMO_BANDS, DEMO_USER } from '../config/demo_data';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const user = await prisma.user.upsert({
    where: { email: DEMO_USER.email },
    update: {},
    create: { email: DEMO_USER.email, name: DEMO_USER.name },
  });

  for (const demo of DEMO_BANDS) {
    const band = await prisma.band.upsert({
      where: { slug: demo.slug },
      update: {},
      create: { slug: demo.slug, name: demo.name, profile: { create: {} } },
    });
    await prisma.membership.upsert({
      where: { userId_bandId: { userId: user.id, bandId: band.id } },
      update: {},
      create: { userId: user.id, bandId: band.id, role: 'owner' },
    });
    if (!user.activeBandId) {
      await prisma.user.update({ where: { id: user.id }, data: { activeBandId: band.id } });
    }
    console.log(`Seeded band "${band.name}" (owner: ${user.email})`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
