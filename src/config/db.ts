import { Db, MongoClient } from "mongodb";
import env from "./env";

const client = new MongoClient(env.MONGO_URI);
let db: Db | null = null;

export async function connectDb(): Promise<Db> {
  if (db) return db;
  await client.connect();
  db = client.db();
  await ensureIndexes(db);
  return db;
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
