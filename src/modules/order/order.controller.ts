import fs from "node:fs";
import path from "node:path";
import {
  ordersCollection,
  productsCollection,
} from "../../config/db";
import env from "../../config/env";
import AppError from "../../errors/AppError";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { round2, serializeDoc, toObjectId } from "../../utils/serialize";

function formatOrder(order: Record<string, any>) {
  return {
    ...serializeDoc(order),
    buyerId: String(order.buyerId),
    items: (order.items || []).map((item: any) => ({
      ...item,
      productId: String(item.productId),
      sellerId: String(item.sellerId),
    })),
  };
}

export const getMyOrders = catchAsync(async (req, res) => {
  const orders = await ordersCollection()
    .find({ buyerId: req.user!._id })
    .sort({ createdAt: -1 })
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Orders retrieved successfully",
    data: orders.map(formatOrder),
  });
});

export const getOrderById = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid order id");
  const order = await ordersCollection().findOne({ _id: id });
  if (!order) throw new AppError(404, "Order not found");
  const isOwner = String(order.buyerId) === String(req.user!._id);
  const isSeller = (order.items || []).some(
    (item: any) =>
      String(item.sellerId) === String(req.user!._id) &&
      order.paymentStatus === "paid"
  );
  if (!isOwner && !isSeller && req.user!.role !== "Admin") {
    throw new AppError(403, "You cannot access this order");
  }
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order retrieved successfully",
    data: formatOrder(order),
  });
});

export const downloadProduct = catchAsync(async (req, res) => {
  const productId = toObjectId(String(req.params.productId));
  if (!productId) throw new AppError(400, "Invalid product id");
  const order = await ordersCollection().findOne({
    buyerId: req.user!._id,
    paymentStatus: "paid",
    "items.productId": productId,
  });
  if (!order) {
    throw new AppError(403, "Purchase this product before downloading it");
  }
  const product = await productsCollection().findOne({ _id: productId });
  if (!product) throw new AppError(404, "Product not found");
  const safeKey = path.basename(String(product.fileKey || ""));
  if (!safeKey) throw new AppError(404, "Product file is not available");
  const uploadRoot = path.resolve(process.cwd(), env.UPLOAD_DIR, "products");
  const filePath = path.join(uploadRoot, safeKey);
  if (!fs.existsSync(filePath)) {
    throw new AppError(404, "Product file is missing from storage");
  }
  const now = new Date();
  await ordersCollection().updateOne(
    { _id: order._id, "items.productId": productId },
    {
      $set: { "items.$.downloadedAt": now, updatedAt: now },
      $inc: { "items.$.downloadCount": 1 },
    }
  );
  const downloadName =
    product.originalFileName || `${product.name}.${product.fileType}`;
  res.download(filePath, String(downloadName));
});

export const sellerSales = catchAsync(async (req, res) => {
  const sellerId = req.user!._id;
  const orders = await ordersCollection()
    .find({ paymentStatus: "paid", "items.sellerId": sellerId })
    .sort({ paidAt: -1, createdAt: -1 })
    .toArray();
  const rows: Record<string, any>[] = [];
  for (const order of orders) {
    for (const item of order.items as any[]) {
      if (String(item.sellerId) !== String(sellerId)) continue;
      const gross = round2(item.price * (item.quantity || 1));
      const commission = round2(gross * 0.1);
      const net = round2(gross * 0.9);
      rows.push({
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        productId: String(item.productId),
        productName: item.name,
        productThumbnail: item.thumbnail,
        buyerName: order.buyerName,
        buyerEmail: order.buyerEmail,
        purchaseDate: order.paidAt || order.createdAt,
        quantity: item.quantity || 1,
        grossSale: gross,
        commission,
        netEarnings: net,
        paymentStatus: order.paymentStatus,
      });
    }
  }
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Sales retrieved successfully",
    data: rows,
  });
});

export const sellerEarnings = catchAsync(async (req, res) => {
  const sellerId = req.user!._id;
  const rows = await ordersCollection()
    .aggregate([
      { $match: { paymentStatus: "paid", "items.sellerId": sellerId } },
      { $unwind: "$items" },
      { $match: { "items.sellerId": sellerId } },
      {
        $project: {
          orderId: "$_id",
          orderNumber: 1,
          buyerName: 1,
          date: { $ifNull: ["$paidAt", "$createdAt"] },
          productName: "$items.name",
          productId: "$items.productId",
          quantity: { $ifNull: ["$items.quantity", 1] },
          gross: {
            $multiply: ["$items.price", { $ifNull: ["$items.quantity", 1] }],
          },
        },
      },
      {
        $project: {
          orderId: 1,
          orderNumber: 1,
          buyerName: 1,
          date: 1,
          productName: 1,
          productId: 1,
          quantity: 1,
          gross: { $round: ["$gross", 2] },
          commission: { $round: [{ $multiply: ["$gross", 0.1] }, 2] },
          netEarnings: { $round: [{ $multiply: ["$gross", 0.9] }, 2] },
        },
      },
      { $sort: { date: -1 } },
    ])
    .toArray();
  const totals = rows.reduce(
    (acc, row) => ({
      gross: round2(acc.gross + Number(row.gross || 0)),
      commission: round2(acc.commission + Number(row.commission || 0)),
      net: round2(acc.net + Number(row.netEarnings || 0)),
    }),
    { gross: 0, commission: 0, net: 0 }
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Earnings retrieved successfully",
    data: {
      totals: {
        grossSales: totals.gross,
        platformCommission: totals.commission,
        netEarnings: totals.net,
      },
      history: rows.map((row) => ({
        ...row,
        id: `${String(row.orderId)}-${String(row.productId)}`,
        _id: undefined,
        orderId: String(row.orderId),
        productId: String(row.productId),
      })),
    },
  });
});

export const adminListOrders = catchAsync(async (req, res) => {
  const filter: Record<string, any> = {};
  const status = String(req.query.status || "");
  if (status && status !== "all") {
    if (status === "paid" || status === "pending" || status === "failed") {
      filter.paymentStatus = status;
    } else {
      filter.orderStatus = status;
    }
  }
  const search = String(req.query.search || req.query.q || "").trim();
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [
      { orderNumber: regex },
      { buyerEmail: regex },
      { buyerName: regex },
    ];
  }
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "10"), 10) || 10));
  const total = await ordersCollection().countDocuments(filter);
  const orders = await ordersCollection()
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Orders retrieved successfully",
    data: orders.map(formatOrder),
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

export const adminGetOrder = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid order id");
  const order = await ordersCollection().findOne({ _id: id });
  if (!order) throw new AppError(404, "Order not found");
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Order retrieved successfully",
    data: formatOrder(order),
  });
});
