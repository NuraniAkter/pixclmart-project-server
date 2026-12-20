import type { Request } from "express";
import { ObjectId, type Filter, type Document } from "mongodb";
import { ordersCollection, productsCollection } from "../../config/db";
import AppError from "../../errors/AppError";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { round2, serializeDoc, toObjectId } from "../../utils/serialize";
import {
  buildProductFields,
  getProductReviews,
  getProductsByQuery,
  getSellerProduct,
  PRODUCT_STATUSES,
} from "./product.service";

function publicProduct(doc: Record<string, any>) {
  const { fileKey: _fileKey, ...rest } = doc;
  return { ...rest, id: String(doc._id), _id: undefined };
}

export const listProducts = catchAsync(async (req, res) => {
  const { items, meta } = await getProductsByQuery(req.query as Record<string, any>);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Products retrieved successfully",
    data: items,
    meta,
  });
});

export const featuredProducts = catchAsync(async (_req, res) => {
  const docs = await productsCollection()
    .find({ status: "Approved" })
    .sort({ rating: -1, totalSales: -1, createdAt: -1 })
    .limit(6)
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Featured products retrieved successfully",
    data: docs.map(publicProduct),
  });
});

export const trendingProducts = catchAsync(async (_req, res) => {
  const docs = await productsCollection()
    .find({ status: "Approved" })
    .sort({ totalSales: -1, rating: -1 })
    .limit(8)
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Trending products retrieved successfully",
    data: docs.map(publicProduct),
  });
});

export const recentProducts = catchAsync(async (_req, res) => {
  const docs = await productsCollection()
    .find({ status: "Approved" })
    .sort({ createdAt: -1 })
    .limit(8)
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Recently added products retrieved successfully",
    data: docs.map(publicProduct),
  });
});

export const getProduct = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid product id");
  const product = await productsCollection().findOne({
    _id: id,
    status: "Approved",
  });
  if (!product) throw new AppError(404, "Product not found");
  const reviews = await getProductReviews(id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Product retrieved successfully",
    data: { ...publicProduct(product as Record<string, any>), reviews },
  });
});

export const getProductPublicReviews = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid product id");
  const reviews = await getProductReviews(id);
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Reviews retrieved successfully",
    data: reviews,
  });
});

// ---------- Seller ----------

export const listSellerProducts = catchAsync(async (req, res) => {
  const sellerId = req.user!._id;
  const filter: Record<string, any> = { sellerId };
  const status = String(req.query.status || "");
  if (status && status !== "all") filter.status = status;
  const search = String(req.query.search || req.query.q || "").trim();
  if (search) {
    filter.name = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  }
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "10"), 10) || 10));
  const total = await productsCollection().countDocuments(filter);
  const docs = await productsCollection()
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Your products retrieved successfully",
    data: docs.map(publicProduct),
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

export const getSellerProductById = catchAsync(async (req, res) => {
  const { product } = await getSellerProduct(
    String(req.params.id),
    req.user!._id
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Product retrieved successfully",
    data: publicProduct(product as Record<string, any>),
  });
});

export const createProduct = catchAsync(async (req, res) => {
  const fields = buildProductFields(req.body || {});
  const now = new Date();
  const doc = {
    ...fields,
    status: "Pending",
    rejectionReason: null,
    sellerId: req.user!._id,
    sellerName: req.user!.name,
    sellerImage: req.user!.image || null,
    totalSales: 0,
    rating: 0,
    reviewCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  const result = await productsCollection().insertOne(doc);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Product submitted for admin approval",
    data: { ...doc, id: String(result.insertedId), _id: undefined },
  });
});

export const updateSellerProduct = catchAsync(async (req, res) => {
  const { product, id } = await getSellerProduct(
    String(req.params.id),
    req.user!._id
  );
  const fields = buildProductFields(req.body || {}, product as Record<string, any>);
  const updated = {
    ...fields,
    status: "Pending",
    rejectionReason: null,
    sellerName: req.user!.name,
    sellerImage: req.user!.image || null,
  };
  await productsCollection().updateOne({ _id: id }, { $set: updated });
  const fresh = await productsCollection().findOne({ _id: id });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Product updated and sent for re-approval",
    data: publicProduct(fresh as Record<string, any>),
  });
});

export const deleteSellerProduct = catchAsync(async (req, res) => {
  const { product, id } = await getSellerProduct(
    String(req.params.id),
    req.user!._id
  );
  const paidSales = await ordersCollection().countDocuments({
    paymentStatus: "paid",
    "items.productId": id,
  });
  if (paidSales > 0 || product.status === "Approved") {
    await productsCollection().updateOne(
      { _id: id },
      { $set: { status: "Archived", updatedAt: new Date() } }
    );
    return sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Product archived because it has sales or is live",
      data: { id: String(id), archived: true },
    });
  }
  await productsCollection().deleteOne({ _id: id });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Product deleted successfully",
    data: { id: String(id), deleted: true },
  });
});

// ---------- Admin ----------

export const adminListProducts = catchAsync(async (req, res) => {
  const filter: Record<string, any> = {};
  const status = String(req.query.status || "");
  if (status && status !== "all") filter.status = status;
  const category = String(req.query.category || "");
  if (category && category !== "all") filter.category = category;
  const search = String(req.query.search || req.query.q || "").trim();
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: regex }, { sellerName: regex }];
  }
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "10"), 10) || 10));
  const total = await productsCollection().countDocuments(filter as Filter<Document>);
  const docs = await productsCollection()
    .find(filter as Filter<Document>)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Products retrieved successfully",
    data: docs.map((doc) => serializeDoc(doc)),
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

export const adminGetProduct = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid product id");
  const product = await productsCollection().findOne({ _id: id });
  if (!product) throw new AppError(404, "Product not found");
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Product retrieved successfully",
    data: serializeDoc(product),
  });
});

export const adminUpdateProductStatus = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid product id");
  const status = String(req.body?.status || "");
  const rejectionReason = String(req.body?.rejectionReason || "").trim();
  if (!PRODUCT_STATUSES.includes(status as (typeof PRODUCT_STATUSES)[number])) {
    throw new AppError(400, "Invalid product status");
  }
  if (status === "Rejected" && rejectionReason.length < 3) {
    throw new AppError(400, "Rejection reason is required");
  }
  const product = await productsCollection().findOne({ _id: id });
  if (!product) throw new AppError(404, "Product not found");
  const update: Record<string, any> = {
    status,
    updatedAt: new Date(),
    reviewedAt: new Date(),
    reviewedBy: req.user!.name,
  };
  if (status === "Rejected") update.rejectionReason = rejectionReason;
  else update.rejectionReason = null;
  await productsCollection().updateOne({ _id: id }, { $set: update });
  const fresh = await productsCollection().findOne({ _id: id });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `Product ${status.toLowerCase()} successfully`,
    data: serializeDoc(fresh!),
  });
});

export const adminDeleteProduct = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid product id");
  const result = await productsCollection().deleteOne({ _id: id });
  if (!result.deletedCount) throw new AppError(404, "Product not found");
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Product deleted successfully",
    data: { id: String(id) },
  });
});
