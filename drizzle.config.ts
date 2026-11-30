import { defineConfig } from "drizzle-kit";

function getDbCredentials() {
  if (process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME) {
    return {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || "3306"),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME,
    };
  }

  return {
    url: process.env.DATABASE_URL || "",
  };
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: getDbCredentials(),
});
