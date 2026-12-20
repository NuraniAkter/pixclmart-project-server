import { ordersCollection, productsCollection, reviewsCollection } from "../../config/db";
import AppError from "../../errors/AppError";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { recomputeProductRating } from "../../utils/productHelpers";
import { serializeDoc, toObjectId } from "../../utils/serialize";

async function hasPurchased(buyerId: any, productId: any): Promise<boolean> {
  const count = await ordersCollection().countDocuments({
    buyerId,
    paymentStatus: "paid",
    "items.productId": productId,
  });
  return count > 0;
}

function formatReview(review: Record<string, any>) {
  return {
    ...review,
    id: String(review._id),
    _id: undefined,
    buyerId: String(review.buyerId),
    productId: String(review.productId),
    sellerId: String(review.sellerId),
  };
}

export const getReviewEligibility = catchAsync(async (req, res) => {
  const productId = toObjectId(String(req.params.productId));
  if (!productId) throw new AppError(400, "Invalid product id");
  const product = await productsCollection().findOne({ _id: productId });
  if (!product) throw new AppError(404, "Product not found");
  const purchased = await hasPurchased(req.user!._id, productId);
  const existing = await reviewsCollection().findOne({
    productId,
    buyerId: req.user!._id,
  });
  const isOwner = String(product.sellerId) === String(req.user!._id);
  const canReview =
    req.user!.role === "Buyer" && purchased && !isOwner && !existing;
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Eligibility checked",
    data: {
      purchased,
      canReview,
      isOwner,
      existingReview: existing ? formatReview(existing) : null,
    },
  });
});

export const createReview = catchAsync(async (req, res) => {
  if (req.user!.role !== "Buyer") {
    throw new AppError(403, "Only Buyers can submit reviews");
  }
  const productId = toObjectId(String(req.body?.productId));
  if (!productId) throw new AppError(400, "Invalid product id");
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment || "").trim();
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    throw new AppError(400, "Rating must be between 1 and 5");
  }
  if (comment.length < 3) {
    throw new AppError(400, "Please write a short review comment");
  }
  const product = await productsCollection().findOne({ _id: productId });
  if (!product) throw new AppError(404, "Product not found");
  if (String(product.sellerId) === String(req.user!._id)) {
    throw new AppError(403, "You cannot review your own product");
  }
  const purchased = await hasPurchased(req.user!._id, productId);
  if (!purchased) {
    throw new AppError(403, "Only verified purchasers can review this product");
  }
  const existing = await reviewsCollection().findOne({
    productId,
    buyerId: req.user!._id,
  });
  if (existing) {
    throw new AppError(400, "You have already reviewed this product");
  }
  const doc = {
    productId,
    productName: product.name,
    productThumbnail: product.thumbnail,
    buyerId: req.user!._id,
    buyerName: req.user!.name,
    buyerImage: req.user!.image || null,
    sellerId: product.sellerId,
    sellerName: product.sellerName || "",
    rating,
    comment,
    verifiedPurchase: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const result = await reviewsCollection().insertOne(doc);
  await recomputeProductRating(productId);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Review submitted successfully",
    data: formatReview({ ...doc, _id: result.insertedId }),
  });
});

export const updateReview = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid review id");
  const review = await reviewsCollection().findOne({ _id: id });
  if (!review) throw new AppError(404, "Review not found");
  if (String(review.buyerId) !== String(req.user!._id)) {
    throw new AppError(403, "You can only update your own review");
  }
  const rating = Number(req.body?.rating ?? review.rating);
  const comment = String(req.body?.comment ?? review.comment).trim();
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    throw new AppError(400, "Rating must be between 1 and 5");
  }
  if (comment.length < 3) throw new AppError(400, "Review comment is too short");
  await reviewsCollection().updateOne(
    { _id: id },
    { $set: { rating, comment, updatedAt: new Date() } }
  );
  await recomputeProductRating(review.productId);
  const fresh = await reviewsCollection().findOne({ _id: id });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Review updated successfully",
    data: formatReview(fresh!),
  });
});

export const deleteReview = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid review id");
  const review = await reviewsCollection().findOne({ _id: id });
  if (!review) throw new AppError(404, "Review not found");
  if (String(review.buyerId) !== String(req.user!._id)) {
    throw new AppError(403, "You can only delete your own review");
  }
  await reviewsCollection().deleteOne({ _id: id });
  await recomputeProductRating(review.productId);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Review deleted successfully",
    data: { id: String(id) },
  });
});

export const getMyReviews = catchAsync(async (req, res) => {
  const reviews = await reviewsCollection()
    .find({ buyerId: req.user!._id })
    .sort({ createdAt: -1 })
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Your reviews retrieved successfully",
    data: reviews.map((r) => formatReview(r)),
  });
});

export const sellerListReviews = catchAsync(async (req, res) => {
  const filter: Record<string, any> = { sellerId: req.user!._id };
  const productId = String(req.query.productId || "");
  if (productId && productId !== "all") {
    const pid = toObjectId(productId);
    if (pid) filter.productId = pid;
  }
  const rating = Number(req.query.rating);
  if (Number.isFinite(rating) && rating > 0) filter.rating = rating;
  const reviews = await reviewsCollection()
    .find(filter)
    .sort({ createdAt: -1 })
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Reviews retrieved successfully",
    data: reviews.map((r) => formatReview(r)),
  });
});

export const adminListReviews = catchAsync(async (req, res) => {
  const filter: Record<string, any> = {};
  const rating = Number(req.query.rating);
  if (Number.isFinite(rating) && rating > 0) filter.rating = rating;
  const search = String(req.query.search || "").trim();
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ buyerName: regex }, { productName: regex }, { comment: regex }];
  }
  const reviews = await reviewsCollection()
    .find(filter)
    .sort({ createdAt: -1 })
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Reviews retrieved successfully",
    data: reviews.map((r) => formatReview(r)),
  });
});

export const adminDeleteReview = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid review id");
  const reason = String(req.body?.moderationReason || "").trim();
  if (reason.length < 3) {
    throw new AppError(400, "A moderation reason is required");
  }
  const review = await reviewsCollection().findOne({ _id: id });
  if (!review) throw new AppError(404, "Review not found");
  await reviewsCollection().deleteOne({ _id: id });
  await recomputeProductRating(review.productId);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Review removed successfully",
    data: { id: String(id), moderationReason: reason },
  });
});

export { serializeDoc };
