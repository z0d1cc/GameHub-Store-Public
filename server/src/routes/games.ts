import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "../auth.js";
import { isAvailability, isGenre } from "../domain.js";
import { ApiError } from "../http.js";
import { prisma } from "../prisma.js";
import {
  effectivePrice,
  logActivity,
  serializeGame,
  uniqueSlug,
} from "../utils.js";
import {
  gameCreateSchema,
  gameUpdateSchema,
  parseId,
  validate,
} from "../validation.js";

export const gamesRouter = Router();

const SORTS = ["featured", "title", "rating", "size", "price_asc", "price_desc"] as const;

async function findGame(ref: string) {
  const id = /^\d+$/.test(ref) ? Number(ref) : null;
  const game = await prisma.game.findFirst({
    where: id !== null ? { id } : { slug: ref },
  });
  if (!game) throw new ApiError(404, "Game not found.");
  return game;
}

function toPrismaCreate(input: ReturnType<typeof gameCreateSchema.parse>) {
  return {
    title: input.title,
    genre: input.genre,
    tagline: input.tagline,
    description: input.description,
    coverUrl: input.cover_url,
    fileSizeGb: input.file_size_gb ?? null,
    compatibility: input.compatibility,
    players: input.players,
    developer: input.developer,
    releaseYear: input.release_year ?? null,
    rating: input.rating,
    availability: input.availability,
    featured: input.featured,
    approved: input.approved,
    identificationStatus: input.identification_status,
    regularPrice: input.regular_price,
    promotionalPrice: input.promotional_price ?? null,
    currency: "DZD",
    pkgUrl: input.pkg_url ? input.pkg_url : null,
  };
}

gamesRouter.get("/", async (req, res) => {
  const genre = typeof req.query.genre === "string" && req.query.genre ? req.query.genre : undefined;
  const search =
    typeof req.query.search === "string" && req.query.search.trim()
      ? req.query.search.trim()
      : undefined;
  const availability =
    typeof req.query.availability === "string" && req.query.availability
      ? req.query.availability
      : undefined;
  const featuredRaw = typeof req.query.featured === "string" ? req.query.featured : undefined;
  const sortRaw = typeof req.query.sort === "string" && req.query.sort ? req.query.sort : "featured";
  const scope = typeof req.query.scope === "string" ? req.query.scope : "";

  if (genre && !isGenre(genre)) throw new ApiError(400, "Unknown genre.");
  if (availability && !isAvailability(availability)) {
    throw new ApiError(400, "Unknown availability option.");
  }
  if (search && search.length > 80) throw new ApiError(400, "Search text is too long.");
  if (featuredRaw !== undefined && featuredRaw !== "true" && featuredRaw !== "false") {
    throw new ApiError(400, "The featured filter must be true or false.");
  }
  if (!(SORTS as readonly string[]).includes(sortRaw)) {
    throw new ApiError(400, "Unknown sort option.");
  }
  const sort = sortRaw as (typeof SORTS)[number];

  const parsePriceBound = (raw: unknown, label: string): number | undefined => {
    if (typeof raw !== "string" || !raw.trim()) return undefined;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 0) throw new ApiError(400, `${label} must be a whole number of dinars.`);
    return value;
  };
  const minPrice = parsePriceBound(req.query.min_price, "min_price");
  const maxPrice = parsePriceBound(req.query.max_price, "max_price");

  const where: Prisma.GameWhereInput = {};
  // Customers only see games that staff approved for the storefront.
  if (scope !== "admin") where.approved = true;
  if (genre) where.genre = genre;
  if (availability) where.availability = availability;
  if (featuredRaw !== undefined) where.featured = featuredRaw === "true";
  if (search) {
    where.OR = [
      { title: { contains: search } },
      { tagline: { contains: search } },
      { description: { contains: search } },
      { genre: { contains: search } },
      { developer: { contains: search } },
    ];
  }

  const orderBy: Prisma.GameOrderByWithRelationInput[] =
    sort === "title"
      ? [{ title: "asc" }]
      : sort === "rating"
        ? [{ rating: "desc" }, { title: "asc" }]
        : [{ featured: "desc" }, { rating: "desc" }, { title: "asc" }];

  let games = await prisma.game.findMany({ where, orderBy });

  if (minPrice !== undefined || maxPrice !== undefined) {
    games = games.filter((game) => {
      const price = effectivePrice(game);
      if (minPrice !== undefined && price < minPrice) return false;
      if (maxPrice !== undefined && price > maxPrice) return false;
      return true;
    });
  }

  if (sort === "size") {
    games.sort((a, b) => {
      if (a.fileSizeGb === null && b.fileSizeGb === null) return a.title.localeCompare(b.title);
      if (a.fileSizeGb === null) return 1;
      if (b.fileSizeGb === null) return -1;
      return a.fileSizeGb - b.fileSizeGb || a.title.localeCompare(b.title);
    });
  } else if (sort === "price_asc" || sort === "price_desc") {
    const direction = sort === "price_asc" ? 1 : -1;
    games.sort(
      (a, b) => direction * (effectivePrice(a) - effectivePrice(b)) || a.title.localeCompare(b.title)
    );
  }

  res.json(games.map(serializeGame));
});

gamesRouter.get("/:id/price-history", requireAdmin, async (req, res) => {
  const id = parseId(String(req.params.id), "Game");
  const game = await prisma.game.findUnique({ where: { id }, select: { id: true } });
  if (!game) throw new ApiError(404, "Game not found.");
  const rows = await prisma.priceHistory.findMany({
    where: { gameId: id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
  });
  res.json(
    rows.map((row) => ({
      id: row.id,
      game_id: row.gameId,
      old_regular_price: row.oldRegularPrice,
      new_regular_price: row.newRegularPrice,
      old_promotional_price: row.oldPromotionalPrice,
      new_promotional_price: row.newPromotionalPrice,
      currency: "DZD",
      created_at: row.createdAt.toISOString(),
    }))
  );
});

gamesRouter.get("/:gameRef", async (req, res) => {
  const game = await findGame(String(req.params.gameRef));
  res.json(serializeGame(game));
});

gamesRouter.post("/", requireAdmin, async (req, res) => {
  const input = validate(gameCreateSchema, req.body);
  if (
    input.promotional_price !== null &&
    input.promotional_price !== undefined &&
    input.regular_price > 0 &&
    input.promotional_price > input.regular_price
  ) {
    throw new ApiError(422, "promotional_price: Promotional price cannot be higher than the regular price.");
  }
  const created = await prisma.$transaction(async (tx) => {
    const slug = await uniqueSlug(tx, input.slug || input.title);
    const game = await tx.game.create({
      data: { ...toPrismaCreate(input), slug },
    });
    if (game.regularPrice > 0 || game.promotionalPrice !== null) {
      await tx.priceHistory.create({
        data: {
          gameId: game.id,
          oldRegularPrice: 0,
          newRegularPrice: game.regularPrice,
          oldPromotionalPrice: null,
          newPromotionalPrice: game.promotionalPrice,
        },
      });
    }
    await logActivity(tx, "catalogue", `Added “${game.title}” to the catalogue.`);
    return game;
  });
  res.status(201).json(serializeGame(created));
});

gamesRouter.put("/:id", requireAdmin, async (req, res) => {
  const id = parseId(String(req.params.id), "Game");
  const input = validate(gameUpdateSchema, req.body);
  const existing = await prisma.game.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Game not found.");

  const nextRegular = input.regular_price !== undefined ? input.regular_price : existing.regularPrice;
  const nextPromo =
    input.promotional_price !== undefined ? input.promotional_price : existing.promotionalPrice;
  if (nextPromo !== null && nextPromo > 0 && nextRegular > 0 && nextPromo > nextRegular) {
    throw new ApiError(422, "promotional_price: Promotional price cannot be higher than the regular price.");
  }

  const data: Prisma.GameUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.genre !== undefined) data.genre = input.genre;
  if (input.tagline !== undefined) data.tagline = input.tagline;
  if (input.description !== undefined) data.description = input.description;
  if (input.cover_url !== undefined) data.coverUrl = input.cover_url;
  if (input.file_size_gb !== undefined) data.fileSizeGb = input.file_size_gb;
  if (input.compatibility !== undefined) data.compatibility = input.compatibility;
  if (input.players !== undefined) data.players = input.players;
  if (input.developer !== undefined) data.developer = input.developer;
  if (input.release_year !== undefined) data.releaseYear = input.release_year;
  if (input.rating !== undefined) data.rating = input.rating;
  if (input.availability !== undefined) data.availability = input.availability;
  if (input.featured !== undefined) data.featured = input.featured;
  if (input.approved !== undefined) data.approved = input.approved;
  if (input.identification_status !== undefined) {
    data.identificationStatus = input.identification_status;
  }
  if (input.regular_price !== undefined) data.regularPrice = input.regular_price;
  if (input.promotional_price !== undefined) data.promotionalPrice = input.promotional_price;
  if (input.pkg_url !== undefined) data.pkgUrl = input.pkg_url ? input.pkg_url : null;

  const priceChanged =
    nextRegular !== existing.regularPrice || nextPromo !== existing.promotionalPrice;

  const updated = await prisma.$transaction(async (tx) => {
    if (input.slug !== undefined) data.slug = await uniqueSlug(tx, input.slug, id);
    const game = await tx.game.update({ where: { id }, data });
    if (priceChanged) {
      await tx.priceHistory.create({
        data: {
          gameId: id,
          oldRegularPrice: existing.regularPrice,
          newRegularPrice: nextRegular,
          oldPromotionalPrice: existing.promotionalPrice,
          newPromotionalPrice: nextPromo,
        },
      });
    }
    await logActivity(tx, "catalogue", `Updated catalogue entry “${game.title}”.`);
    return game;
  });
  res.json(serializeGame(updated));
});

gamesRouter.delete("/:id", requireAdmin, async (req, res) => {
  const id = parseId(String(req.params.id), "Game");
  const existing = await prisma.game.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Game not found.");
  await prisma.$transaction(async (tx) => {
    await tx.game.delete({ where: { id } });
    await logActivity(
      tx,
      "catalogue",
      `Removed “${existing.title}” from the catalogue. Existing requests keep a snapshot.`
    );
  });
  res.status(204).end();
});
