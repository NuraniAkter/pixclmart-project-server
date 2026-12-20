import type { ObjectId } from "mongodb";
import { productsCollection, reviewsCollection } from "../config/db";

export async function recomputeProductRating(productId: ObjectId): Promise<void> {
  const stats = await reviewsCollection()
    .aggregate([
      { $match: { productId } },
      {
        $group: {
          _id: "$productId",
          avgRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 },
        },
      },
    ])
    .toArray();
  const avg = stats[0]?.avgRating ?? 0;
  const count = stats[0]?.reviewCount ?? 0;
  await productsCollection().updateOne(
    { _id: productId },
    {
      $set: {
        rating: Math.round(avg * 10) / 10,
        reviewCount: count,
      },
    }
  );
}

export function effectivePrice(regularPrice: number, discountPrice?: number | null): number {
  if (
    typeof discountPrice === "number" &&
    discountPrice > 0 &&
    discountPrice < regularPrice
  ) {
    return discountPrice;
  }
  return regularPrice;
}
