import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

type DbInstance = MySql2Database<typeof schema>;

const globalForDb = globalThis as unknown as {
  mysqlPool?: mysql.Pool;
  drizzleDb?: DbInstance;
};

function getDb(): DbInstance {
  if (!globalForDb.drizzleDb) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL environment variable is not set");
    }
    if (!globalForDb.mysqlPool) {
      globalForDb.mysqlPool = mysql.createPool({
        uri: url,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
      });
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
