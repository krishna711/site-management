import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

type DbInstance = MySql2Database<typeof schema>;

const globalForDb = globalThis as unknown as {
  mysqlPool?: mysql.Pool;
  drizzleDb?: DbInstance;
};

function resolvePoolOptions(): mysql.PoolOptions {
  if (process.env.DATABASE_URL) {
    return {
      uri: process.env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    };
  }

  const host = process.env.DB_HOST;
  const user = process.env.DB_USER;
  const database = process.env.DB_NAME;

  if (host && user && database) {
    return {
      host,
      port: Number(process.env.DB_PORT || "3306"),
      user,
      password: process.env.DB_PASSWORD || "",
      database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    };
  }

  throw new Error(
    "Database not configured: set DATABASE_URL or DB_HOST/DB_USER/DB_NAME"
  );
}

function getDb(): DbInstance {
  if (!globalForDb.drizzleDb) {
    if (!globalForDb.mysqlPool) {
      globalForDb.mysqlPool = mysql.createPool(resolvePoolOptions());
    }
    globalForDb.drizzleDb = drizzle(globalForDb.mysqlPool, {
      schema,
      mode: "default",
    });
  }
  return globalForDb.drizzleDb;
}

export const db = new Proxy({} as DbInstance, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
