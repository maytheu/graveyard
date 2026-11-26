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

export const db = drizzle(libsqlClient, { schema });

export type Db = typeof db;
