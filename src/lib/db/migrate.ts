import { migrate } from "drizzle-orm/libsql/migrator";
import { db } from "./client";
import path from "path";

const migrationsFolder = path.join(process.cwd(), "src/lib/db/migrations");

async function main() {
  console.log("Running migrations...");
  await migrate(db, { migrationsFolder });
  console.log("Migrations complete.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
