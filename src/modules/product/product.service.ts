import type { ObjectId } from "mongodb";
import { productsCollection, reviewsCollection } from "../../config/db";
import AppError from "../../errors/AppError";
import { CATEGORIES, FILE_TYPES, PRODUCT_STATUSES } from "../../constants/categories";
import { effectivePrice } from "../../utils/productHelpers";
import { round2, toObjectId } from "../../utils/serialize";

export interface ProductInput {
  name?: string;
  category?: string;
  shortDescription?: string;
  description?: string;
  thumbnail?: string;
  previewImages?: string[] | string;
  tags?: string[] | string;
  fileType?: string;
  fileSize?: string;
  regularPrice?: number | string;
  discountPrice?: number | string | null;
  fileKey?: string;
  originalFileName?: string;
}

export function normalizeStringArray(value: string[] | string | undefined): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,\n]/)
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

export function buildProductFields(
  input: ProductInput,
  existing?: Record<string, any>
): Record<string, any> {
  const merged: ProductInput = { ...(existing || {}), ...input };
  const name = String(merged.name || "").trim();
  const category = String(merged.category || "").trim();
  const shortDescription = String(merged.shortDescription || "").trim();
  const description = String(merged.description || "").trim();
  const thumbnail = String(merged.thumbnail || "").trim();
  const previewImages = normalizeStringArray(merged.previewImages);
  const tags = normalizeStringArray(merged.tags);
  const fileType = String(merged.fileType || "").trim();
  const fileSize = String(merged.fileSize || "").trim();
  const regularPrice = Number(merged.regularPrice);
  const rawDiscount = merged.discountPrice;
  const discountPrice =
    rawDiscount === null || rawDiscount === undefined || rawDiscount === ""
      ? null
      : Number(rawDiscount);
  const fileKey = String(merged.fileKey || "").trim();

  if (!name || name.length < 3) throw new AppError(400, "Product name is required (min 3 characters)");
  if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) {
    throw new AppError(400, "A valid category is required");
  }
  if (!shortDescription || shortDescription.length < 10) {
    throw new AppError(400, "Short description is required (min 10 characters)");
  }
  if (!description || description.length < 30) {
    throw new AppError(400, "Full description is required (min 30 characters)");
  }
  if (!thumbnail) throw new AppError(400, "Thumbnail image URL is required");
  if (previewImages.length === 0) {
    throw new AppError(400, "At least one preview image URL is required");
  }
  if (!tags.length) throw new AppError(400, "At least one tag is required");
  if (!FILE_TYPES.includes(fileType as (typeof FILE_TYPES)[number])) {
    throw new AppError(400, "A valid file type is required");
  }
  if (!fileSize) throw new AppError(400, "File size is required");
  if (!Number.isFinite(regularPrice) || regularPrice <= 0) {
    throw new AppError(400, "Regular price must be a positive number");
  }
  if (discountPrice !== null) {
    if (!Number.isFinite(discountPrice) || discountPrice <= 0) {
      throw new AppError(400, "Discount price must be a positive number");
    }
    if (discountPrice >= regularPrice) {
      throw new AppError(400, "Discount price must be less than regular price");
    }
  }
  if (!fileKey) throw new AppError(400, "Digital product file is required");

  return {
    name,
    category,
    shortDescription,
    description,
    thumbnail,
    previewImages,
    tags,
    fileType,
    fileSize,
    regularPrice: round2(regularPrice),
    discountPrice: discountPrice === null ? null : round2(discountPrice),
    effectivePrice: round2(effectivePrice(regularPrice, discountPrice)),
    fileKey,
    originalFileName: merged.originalFileName || fileKey,
    updatedAt: new Date(),
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildPublicProductFilter(query: Record<string, any>): Record<string, any> {
  const filter: Record<string, any> = { status: "Approved" };
  const q = String(query.q || query.search || "").trim();
  if (q) {
    const regex = new RegExp(escapeRegex(q), "i");
    filter.$or = [
      { name: regex },
      { shortDescription: regex },
      { description: regex },
      { tags: regex },
      { category: regex },
      { fileType: regex },
      { sellerName: regex },
    ];
  }
  const category = String(query.category || "").trim();
  if (category && category !== "all") filter.category = category;
  const fileType = String(query.fileType || "").trim();
  if (fileType && fileType !== "all") filter.fileType = fileType;

  const minPrice = Number(query.minPrice);
  const maxPrice = Number(query.maxPrice);
  if (query.minPrice !== undefined && query.minPrice !== "" && Number.isFinite(minPrice)) {
    filter.effectivePrice = { ...(filter.effectivePrice || {}), $gte: minPrice };
  }
  if (query.maxPrice !== undefined && query.maxPrice !== "" && Number.isFinite(maxPrice)) {
    filter.effectivePrice = { ...(filter.effectivePrice || {}), $lte: maxPrice };
  }
  const minRating = Number(query.minRating || query.rating);
  if (
    (query.minRating !== undefined && query.minRating !== "") ||
    (query.rating !== undefined && query.rating !== "")
  ) {
    if (Number.isFinite(minRating) && minRating > 0) {
      filter.rating = { $gte: minRating };
    }
  }
  return filter;
}

export function buildProductSort(sort: string): Record<string, 1 | -1> {
  switch (sort) {
    case "price_asc":
      return { effectivePrice: 1 };
    case "price_desc":
      return { effectivePrice: -1 };
    case "best_selling":
      return { totalSales: -1, rating: -1 };
    case "rating":
      return { rating: -1, totalSales: -1 };
    case "newest":
    case "recent":
      return { createdAt: -1 };
    default:
      return { createdAt: -1 };
  }
}

export async function getProductsByQuery(
  query: Record<string, any>,
  filterOverride?: Record<string, any>
): Promise<{
  items: Record<string, unknown>[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}> {
  const page = Math.max(1, parseInt(String(query.page || "1"), 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(String(query.limit || "12"), 10) || 12));
  const filter = filterOverride || buildPublicProductFilter(query);
  const sort = buildProductSort(String(query.sort || "newest"));
  const collection = productsCollection();
  const total = await collection.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const docs = await collection
    .find(filter)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  const items = docs.map((doc) => {
    const { fileKey: _fileKey, ...rest } = doc as Record<string, any>;
    return { ...rest, id: String(doc._id), _id: undefined };
  });
  return {
    items,
    meta: { total, page, limit, totalPages },
  };
}

export async function getProductReviews(productId: ObjectId) {
  const reviews = await reviewsCollection()
    .find({ productId })
    .sort({ createdAt: -1 })
    .toArray();
  return reviews.map((review) => ({
    ...review,
    id: String(review._id),
    _id: undefined,
    productId: String(review.productId),
    buyerId: String(review.buyerId),
    sellerId: String(review.sellerId),
  }));
}

export async function getSellerProduct(productId: string, sellerId: ObjectId) {
  const id = toObjectId(productId);
  if (!id) throw new AppError(400, "Invalid product id");
  const product = await productsCollection().findOne({ _id: id });
  if (!product) throw new AppError(404, "Product not found");
  if (String(product.sellerId) !== String(sellerId)) {
    throw new AppError(403, "You can only manage your own products");
  }
  return { product, id };
}

export { PRODUCT_STATUSES };
