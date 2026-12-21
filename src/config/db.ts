import { Db, MongoClient, type MongoClientOptions } from "mongodb";
import env from "./env";

// Serverless-friendly pool: small pool, idle connections released quickly,
// and bounded connect/selection timeouts so a dead instance fails fast.
const mongoOptions: MongoClientOptions = {
  maxPoolSize: 10,
  minPoolSize: 0,
  maxIdleTimeMS: 30_000,
  serverSelectionTimeoutMS: 10_000,
  connectTimeoutMS: 10_000,
};

let client: MongoClient | null = null;
let db: Db | null = null;
let connecting: Promise<Db> | null = null;
let indexesFor: Db | null = null;

/**
 * A failed MongoClient.connect() closes that client's topology permanently.
 * Detect it so the next request creates a brand-new client instead of reusing
 * a dead one (which would otherwise throw MongoTopologyClosedError forever in
 * a warm serverless instance).
 */
function isClientBroken(candidate: MongoClient | null): boolean {
  if (!candidate) return true;
  const internal = candidate as unknown as {
    s?: { hasBeenClosed?: boolean };
    topology?: { isDestroyed?: () => boolean } | null;
  };
  if (internal.s?.hasBeenClosed) return true;
  if (internal.topology === null) return true;
  return Boolean(internal.topology?.isDestroyed?.());
}

export async function connectDb(): Promise<Db> {
  if (db && !isClientBroken(client)) return db;
  if (connecting) return connecting;

  connecting = (async () => {
    const candidate = new MongoClient(env.MONGO_URI, mongoOptions);
    try {
      await candidate.connect();
      const database = candidate.db();
      const previous = client;
      client = candidate;
      db = database;
      if (previous) {
        void previous.close().catch(() => undefined);
      }
      // Index creation is idempotent and only needs to happen once per
      // instance. Never block the first request on it.
      if (indexesFor !== database) {
        indexesFor = database;
        void ensureIndexes(database).catch((error) => {
          indexesFor = null;
          console.error("MongoDB index setup failed", error);
        });
      }
      return database;
    } catch (error) {
      await candidate.close().catch(() => undefined);
      db = null;
      client = null;
      throw error;
    }
  })().finally(() => {
    connecting = null;
  });

  return connecting;
}

export function getDb(): Db {
  if (!db) {
    throw new Error("Database not connected. Call connectDb() first.");
  }
  return db;
}

export const usersCollection = () => getDb().collection("user");
export const productsCollection = () => getDb().collection("products");
export const ordersCollection = () => getDb().collection("orders");
export const reviewsCollection = () => getDb().collection("reviews");
export const paymentsCollection = () => getDb().collection("payments");
export const applicationsCollection = () =>
  getDb().collection("sellerApplications");

async function ensureIndexes(database: Db): Promise<void> {
  await Promise.all([
    database
      .collection("user")
      .createIndex({ email: 1 }, { unique: true })
      .catch(() => undefined),
    database.collection("user").createIndex({ role: 1, status: 1 }),
    database.collection("products").createIndex({ status: 1, category: 1 }),
    database
      .collection("products")
      .createIndex({ status: 1, effectivePrice: 1 }),
    database
      .collection("products")
      .createIndex({ status: 1, totalSales: -1 }),
    database
      .collection("products")
      .createIndex({ status: 1, createdAt: -1 }),
    database.collection("products").createIndex({ sellerId: 1, status: 1 }),
    database.collection("products").createIndex({ name: 1 }),
    database
      .collection("orders")
      .createIndex({ buyerId: 1, createdAt: -1 }),
    database
      .collection("orders")
      .createIndex({ "items.sellerId": 1, paymentStatus: 1 }),
    database
      .collection("orders")
      .createIndex({ paymentStatus: 1, createdAt: -1 }),
    database.collection("orders").createIndex({ stripeSessionId: 1 }),
    database
      .collection("reviews")
      .createIndex({ productId: 1, buyerId: 1 }, { unique: true }),
    database.collection("reviews").createIndex({ sellerId: 1 }),
    database.collection("reviews").createIndex({ createdAt: -1 }),
    database.collection("sellerApplications").createIndex({ userId: 1 }),
    database.collection("sellerApplications").createIndex({ status: 1 }),
    database.collection("payments").createIndex({ orderId: 1 }),
    database.collection("payments").createIndex({ transactionId: 1 }),
    database.collection("payments").createIndex({ status: 1 }),
  ]);
}
