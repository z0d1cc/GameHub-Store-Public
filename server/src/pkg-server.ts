import { prisma } from "./prisma.js";

/**
 * PKG files added in the app are sent to the PS4 through its GoldHEN FTP server
 * (port 2121) into /data/pkg. GAMEHUB does not start a web server on this PC.
 *
 * Older versions filled the catalogue PKG link with a GAMEHUB-hosted address
 * (…/pkg/<token>/file.pkg). Those links no longer work, so they are cleared at
 * start. Web links that staff typed by hand are left alone.
 */

export function hostedLinkMarker(token: string): string {
  return `/pkg/${token}/`;
}

export async function clearLegacyShareUrls(): Promise<number> {
  const shares = await prisma.pkgShare.findMany();
  let cleared = 0;
  for (const share of shares) {
    if (share.gameId === null) continue;
    const marker = hostedLinkMarker(share.token);
    const game = await prisma.game.findUnique({
      where: { id: share.gameId },
      select: { pkgUrl: true },
    });
    if (game?.pkgUrl && game.pkgUrl.includes(marker)) {
      await prisma.game.update({ where: { id: share.gameId }, data: { pkgUrl: null } });
      cleared += 1;
    }
  }
  return cleared;
}
