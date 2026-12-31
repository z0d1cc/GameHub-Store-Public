import { z } from "zod";
import { AVAILABILITIES, GENRES, IDENTIFICATION_STATUSES, ORDER_STATUSES, PAYMENT_STATUSES } from "./domain.js";
import { ApiError } from "./http.js";

const price = z
  .number()
  .int("Price must be a whole number of dinars.")
  .min(0, "Price cannot be negative.")
  .max(50_000_000, "Price is too large.");

const gameShape = {
  title: z.string().trim().min(1, "Title is required.").max(80),
  genre: z.enum(GENRES),
  tagline: z.string().trim().max(160),
  description: z.string().trim().max(1500),
  cover_url: z.string().trim().max(500),
  file_size_gb: z.number().min(0, "File size cannot be negative.").max(500).nullable(),
  compatibility: z.string().trim().min(1).max(120),
  players: z.string().trim().max(40),
  developer: z.string().trim().max(80),
  release_year: z.number().int().min(1990).max(2100).nullable(),
  rating: z.number().min(0).max(5),
  availability: z.enum(AVAILABILITIES),
  featured: z.boolean(),
  approved: z.boolean(),
  identification_status: z.enum(IDENTIFICATION_STATUSES),
  regular_price: price,
  promotional_price: price
    .refine((value) => value > 0, "Promotional price must be greater than 0, or empty.")
    .nullable(),
  pkg_url: z
    .string()
    .trim()
    .max(1000)
    .refine(
      (value) => value === "" || /^https?:\/\/\S+$/i.test(value),
      "Package link must start with http:// or https://, or be empty."
    ),
};

export const gameCreateSchema = z.object({
  ...gameShape,
  slug: z.string().trim().min(1).max(80).nullable().optional(),
  tagline: gameShape.tagline.default(""),
  description: gameShape.description.default(""),
  cover_url: gameShape.cover_url.default(""),
  file_size_gb: gameShape.file_size_gb.optional(),
  compatibility: gameShape.compatibility.default("PlayStation 4 · Firmware 12.02"),
  players: gameShape.players.default("1 player"),
  developer: gameShape.developer.default("GameHub Originals"),
  release_year: gameShape.release_year.optional(),
  rating: gameShape.rating.default(0),
  availability: gameShape.availability.default("available"),
  featured: gameShape.featured.default(false),
  approved: gameShape.approved.default(true),
  identification_status: gameShape.identification_status.default("confirmed"),
  regular_price: gameShape.regular_price.default(0),
  promotional_price: gameShape.promotional_price.optional(),
  pkg_url: gameShape.pkg_url.default(""),
});

export const gameUpdateSchema = z
  .object({
    ...gameShape,
    slug: z.string().trim().min(1).max(80),
  })
  .partial();

export const orderCreateSchema = z
  .object({
    customer_name: z.string().max(60).nullable().optional(),
    customer_phone: z.string().max(30).nullable().optional(),
    note: z.string().max(300).nullable().optional(),
    items: z
      .array(z.object({ game_id: z.number().int().positive() }))
      .min(1, "Add at least one game to your request.")
      .max(24),
  })
  .superRefine((data, ctx) => {
    const ids = data.items.map((item) => item.game_id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: "custom",
        message: "Each game can only be added once.",
        path: ["items"],
      });
    }
  });

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
});

export const orderPaymentSchema = z
  .object({
    payment_status: z.enum(PAYMENT_STATUSES),
    paid_amount: z
      .number()
      .int("Paid amount must be a whole number of dinars.")
      .min(0, "Paid amount cannot be negative.")
      .max(50_000_000)
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.payment_status === "partially_paid" && !(data.paid_amount && data.paid_amount > 0)) {
      ctx.addIssue({
        code: "custom",
        message: "Enter the amount the customer has paid so far.",
        path: ["paid_amount"],
      });
    }
  });

export const deviceRegisterSchema = z.object({
  id: z
    .string()
    .regex(/^[A-Za-z0-9_-]{2,48}$/, "Device ID must use 2-48 letters, numbers, - or _."),
  name: z.string().trim().min(1).max(80),
  kind: z.string().trim().min(2).max(24).default("kiosk"),
  firmware: z.string().trim().max(40).nullable().optional(),
  storage_total_gb: z.number().min(0).nullable().optional(),
  storage_free_gb: z.number().min(0).nullable().optional(),
  supported_operation: z.string().trim().max(200).default(""),
  ip_address: z.string().trim().max(64).nullable().optional(),
});

export const deviceHeartbeatSchema = z.object({
  firmware: z.string().trim().max(40).nullable().optional(),
  storage_total_gb: z.number().min(0).nullable().optional(),
  storage_free_gb: z.number().min(0).nullable().optional(),
  supported_operation: z.string().trim().max(200).nullable().optional(),
  ip_address: z.string().trim().max(64).nullable().optional(),
});

export const deviceUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  maintenance: z.boolean().optional(),
  firmware: z.string().trim().max(40).optional(),
  supported_operation: z.string().trim().max(200).optional(),
  ip_address: z
    .string()
    .trim()
    .max(64)
    .refine(
      (value) => value === "" || /^[A-Za-z0-9.\-:[\]]+$/.test(value),
      "Enter only an IP address or host name, for example 192.168.1.50."
    )
    .optional(),
});

export const installDispatchSchema = z.object({
  device_id: z.string().trim().min(1, "Choose a PS4 station.").max(64),
});

export const adminSessionSchema = z.object({
  pin: z.string().min(1).max(64),
});

/* ------------------------------------------------------------------ */
/* PKG files uploaded to the PS4 over FTP                              */
/* ------------------------------------------------------------------ */

export const pkgShareCreateSchema = z.object({
  game_id: z.number().int().positive().nullable().optional(),
  file_path: z.string().trim().min(1, "Choose a PKG file.").max(1000),
});

export const pkgTestSchema = z.object({
  device_id: z.string().trim().min(1, "Choose a PS4 station.").max(64),
});

/* ------------------------------------------------------------------ */
/* Storage (Multi-HDD Manager)                                         */
/* ------------------------------------------------------------------ */

export const driveRegisterSchema = z
  .object({
    drive_letter: z
      .string()
      .trim()
      .regex(/^[A-Za-z]:?$/, "Drive letter must look like G or G:.")
      .optional(),
    root_path: z.string().trim().min(1).max(500).optional(),
    custom_name: z.string().trim().max(40).default(""),
  })
  .refine((data) => Boolean(data.drive_letter) || Boolean(data.root_path), "Choose a drive letter.");

export const driveUpdateSchema = z.object({
  custom_name: z.string().trim().max(40),
});

export const scanRequestSchema = z.object({
  drive_id: z.number().int().positive().optional(),
});

export const settingsUpdateSchema = z
  .object({
    store_name: z.string().trim().min(1).max(60),
    store_tagline: z.string().trim().max(120),
    currency: z.enum(["DZD"]),
    kiosk_notice: z.string().trim().max(300),
    low_storage_warning_gb: z.number().min(0).max(100000),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Send at least one setting to update.");

export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const field = issue.path.join(".");
      return field ? `${field}: ${issue.message}` : issue.message;
    })
    .join(". ");
}

/** Validate a request body and return typed data, or throw a 422 ApiError. */
export function validate<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ApiError(422, formatZodError(result.error));
  }
  return result.data;
}

/** Parse a positive integer route parameter, or throw a 404. */
export function parseId(value: string, label = "Item"): number {
  if (!/^\d+$/.test(value)) {
    throw new ApiError(404, `${label} not found.`);
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError(404, `${label} not found.`);
  }
  return id;
}
