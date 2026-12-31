import { prisma } from "./prisma.js";
import { seedIfNeeded } from "./seed-data.js";

async function main(): Promise<void> {
  await seedIfNeeded(prisma);
  const [games, devices] = await Promise.all([prisma.game.count(), prisma.device.count()]);
  console.log(`[GAMEHUB] Database ready: ${games} games, ${devices} devices registered.`);
}

main()
  .catch((error) => {
    console.error("[GAMEHUB] Seed failed. Run `npx prisma db push` first.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
