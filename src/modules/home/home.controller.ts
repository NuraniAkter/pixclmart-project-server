import {
  ordersCollection,
  productsCollection,
  reviewsCollection,
  usersCollection,
} from "../../config/db";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { CATEGORIES, FILE_TYPES } from "../../constants/categories";

function publicProduct(doc: Record<string, any>) {
  const { fileKey: _fileKey, ...rest } = doc;
  return { ...rest, id: String(doc._id), _id: undefined };
}

export const getHomeData = catchAsync(async (_req, res) => {
  const [
    featured,
    trending,
    recent,
    creators,
    reviewsRaw,
    totalProducts,
    totalCreators,
    categoryRows,
    paidOrders,
  ] = await Promise.all([
      productsCollection()
        .find({ status: "Approved" })
        .sort({ rating: -1, totalSales: -1 })
        .limit(6)
        .toArray(),
      productsCollection()
        .find({ status: "Approved" })
        .sort({ totalSales: -1, rating: -1 })
        .limit(8)
        .toArray(),
      productsCollection()
        .find({ status: "Approved" })
        .sort({ createdAt: -1 })
        .limit(4)
        .toArray(),
      usersCollection()
        .aggregate([
          { $match: { role: "Seller", status: { $ne: "blocked" } } },
          {
            $lookup: {
              from: "products",
              let: { sellerId: "$_id" },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $eq: ["$sellerId", "$$sellerId"] },
                        { $eq: ["$status", "Approved"] },
                      ],
                    },
                  },
                },
                { $count: "count" },
              ],
              as: "productStats",
            },
          },
          {
            $addFields: {
              productCount: {
                $ifNull: [{ $first: "$productStats.count" }, 0],
              },
            },
          },
          { $sort: { productCount: -1, createdAt: 1 } },
          { $limit: 4 },
          {
            $project: {
              _id: 1,
              name: 1,
              image: 1,
              bio: 1,
              productCount: 1,
            },
          },
        ])
        .toArray(),
      reviewsCollection().find({}).sort({ createdAt: -1 }).limit(4).toArray(),
      productsCollection().countDocuments({ status: "Approved" }),
      usersCollection().countDocuments({ role: "Seller" }),
      productsCollection()
        .aggregate([
          { $match: { status: "Approved" } },
          { $group: { _id: "$category", count: { $sum: 1 } } },
        ])
        .toArray(),
      ordersCollection().countDocuments({ paymentStatus: "paid" }),
    ]);

  const countByCategory = new Map<string, number>(
    categoryRows.map((row) => [String(row._id), Number(row.count) || 0])
  );
  const categories = CATEGORIES.map((name) => ({
    name,
    count: countByCategory.get(name) ?? 0,
  }));

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Home data retrieved successfully",
    data: {
      featured: featured.map(publicProduct),
      trending: trending.map(publicProduct),
      recent: recent.map(publicProduct),
      bestSellers: trending.slice(0, 4).map(publicProduct),
      creators: creators.map((c) => ({
        id: String(c._id),
        name: c.name || "",
        image: c.image || null,
        bio: c.bio || "",
        productCount: c.productCount || 0,
      })),
      reviews: reviewsRaw.map((r) => ({
        id: String(r._id),
        reviewerName: r.buyerName || "PixelMart Buyer",
        reviewerImage: r.buyerImage || null,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        product: {
          id: String(r.productId),
          name: r.productName || "Digital Product",
          thumbnail: r.productThumbnail || null,
        },
      })),
      categories,
      fileTypes: FILE_TYPES,
      stats: {
        totalProducts,
        totalCreators,
        paidOrders,
      },
    },
  });
});
