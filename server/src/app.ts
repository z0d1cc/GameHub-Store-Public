import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { Prisma } from "@prisma/client";
import { config } from "./config.js";
import { ApiError } from "./http.js";
import { adminRouter } from "./routes/admin.js";
import { devicesRouter } from "./routes/devices.js";
import { gamesRouter } from "./routes/games.js";
import { ordersRouter } from "./routes/orders.js";
import { pkgRouter } from "./routes/pkg.js";
import { storageRouter } from "./routes/storage.js";
import { systemRouter } from "./routes/system.js";

const LOCAL_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|\[::1\])(:\d+)?$/;

export function createApp(): express.Express {
  const app = express();
  app.disable("x-powered-by");

  app.use(
    cors({
      origin(origin, callback) {
        // Same-origin and LAN tools send no Origin header. Browser dev servers on
        // loopback or private LAN addresses are allowed. Public origins are not.
        if (!origin || LOCAL_ORIGIN_REGEX.test(origin)) callback(null, true);
        else callback(null, false);
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-Admin-Pin"],
    })
  );
  app.use(express.json({ limit: "1mb" }));

  // Uploaded cover artwork is stored on the local PC only.
  app.use(
    "/uploads",
    express.static(config.uploadDir, { fallthrough: false, maxAge: "7d", index: false })
  );

  app.use("/api", systemRouter);
  app.use("/api/games", gamesRouter);
  app.use("/api/orders", ordersRouter);
  app.use("/api/devices", devicesRouter);
  app.use("/api/storage", storageRouter);
  app.use("/api/pkg", pkgRouter);
  app.use("/api/admin", adminRouter);

  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ detail: "API route not found." });
  });

  // Serve the built React app from the same port as the API.
  const dist = config.frontendDist;
  app.use(express.static(dist, { index: false, maxAge: "1h" }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }
    // Missing files with an extension are real 404s, not client-side routes.
    if (path.extname(req.path)) {
      next();
      return;
    }
    const indexFile = path.join(dist, "index.html");
    if (fs.existsSync(indexFile)) {
      res.sendFile(indexFile);
      return;
    }
    res.json({
      service: config.appName,
      status: "running",
      frontend: "not built yet",
      next_step:
        "Run `npm run build` in frontend/, or use the Vite dev server on http://127.0.0.1:5173",
      docs: "See README.md for setup",
    });
  });

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ detail: "Not found." });
  });

  // Central error handler: every API error uses the same JSON shape { detail }.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ApiError) {
      res.status(err.status).json({ detail: err.message, ...(err.extra ?? {}) });
      return;
    }
    if (err instanceof multer.MulterError) {
      res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
        detail:
          err.code === "LIMIT_FILE_SIZE"
            ? "Cover image must be 5 MB or smaller."
            : "Upload failed. Send one image file.",
      });
      return;
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === "P2025") {
        res.status(404).json({ detail: "Item not found." });
        return;
      }
      if (err.code === "P2002") {
        res.status(409).json({ detail: "That value already exists." });
        return;
      }
    }
    const typed = err as { type?: string; status?: number };
    if (typed?.type === "entity.parse.failed") {
      res.status(400).json({ detail: "Request body is not valid JSON." });
      return;
    }
    if (typeof typed?.status === "number" && typed.status >= 400 && typed.status < 500) {
      res.status(typed.status).json({ detail: typed.status === 404 ? "Not found." : "Bad request." });
      return;
    }
    console.error("[GAMEHUB] Unhandled error:", err);
    res.status(500).json({ detail: "Unexpected server error. Try again." });
  });

  return app;
}
