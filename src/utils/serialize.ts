import { ObjectId, type WithId, type Document } from "mongodb";

export function serializeDoc<T extends Document>(
  doc: WithId<T> | T
): Record<string, unknown> {
  const obj = { ...(doc as Record<string, unknown>) };
  if (obj._id !== undefined) {
    obj.id = String(obj._id);
    delete obj._id;
  }
  return obj;
}

export function serializeMany<T extends Document>(
  docs: WithId<T>[]
): Record<string, unknown>[] {
  return docs.map((doc) => serializeDoc(doc));
}

export function toObjectId(value: string | ObjectId): ObjectId | null {
  if (!value) return null;
  if (value instanceof ObjectId) return value;
  if (!/^[a-f\d]{24}$/i.test(value)) return null;
  return new ObjectId(value);
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function toIdString(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return String(value);
}
