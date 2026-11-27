import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";
import path from "path";
import fs from "fs";

const dbDir = process.env.DATABASE_DIR ?? path.join(process.cwd(), "data");
const dbUrl = process.env.DATABASE_URL ?? `file:${path.join(dbDir, "graveyard.db")}`;

// Ensure data directory exists
if (dbUrl.startsWith("file:")) {
  const dbPath = dbUrl.replace("file:", "");
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const libsqlClient = createClient({ url: dbUrl });

// The web process and the worker each hold their own connection to the same
// file. WAL + a busy timeout lets them write without SQLITE_BUSY races.
if (dbUrl.startsWith("file:")) {
  libsqlClient.execute("PRAGMA journal_mode = WAL").catch(() => undefined);
  libsqlClient.execute("PRAGMA busy_timeout = 10000").catch(() => undefined);
}

export const db = drizzle(libsqlClient, { schema });

export type Db = typeof db;
