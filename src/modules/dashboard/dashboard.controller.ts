import {
  ordersCollection,
  productsCollection,
  reviewsCollection,
  usersCollection,
} from "../../config/db";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { round2 } from "../../utils/serialize";

function lastMonths(count: number): { key: string; label: string }[] {
  const result: { key: string; label: string }[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleString("en-US", { month: "short", year: "2-digit" });
    result.push({ key, label });
  }
  return result;
}

export const buyerDashboard = catchAsync(async (req, res) => {
  const buyerId = req.user!._id;
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const [statsAgg, recentOrders, totalReviews, recentDownloads, monthlyAgg] =
    await Promise.all([
      ordersCollection()
        .aggregate([
          { $match: { buyerId, paymentStatus: "paid" } },
          { $unwind: "$items" },
          {
            $group: {
              _id: null,
              totalSpent: { $sum: "$items.price" },
              downloadableProducts: {
                $sum: { $ifNull: ["$items.quantity", 1] },
              },
              orders: { $addToSet: "$_id" },
            },
          },
          {
            $project: {
              _id: 0,
              totalSpent: { $round: ["$totalSpent", 2] },
              downloadableProducts: 1,
              totalPurchases: { $size: "$orders" },
            },
          },
        ])
        .toArray(),
      ordersCollection()
        .find({ buyerId, paymentStatus: "paid" })
        .sort({ paidAt: -1, createdAt: -1 })
        .limit(5)
        .toArray(),
      reviewsCollection().countDocuments({ buyerId }),
      ordersCollection()
        .aggregate([
          { $match: { buyerId, paymentStatus: "paid" } },
          { $unwind: "$items" },
          { $match: { "items.downloadedAt": { $ne: null } } },
          { $sort: { "items.downloadedAt": -1 } },
          { $limit: 5 },
          {
            $project: {
              _id: 0,
              productId: "$items.productId",
              name: "$items.name",
              thumbnail: "$items.thumbnail",
              downloadedAt: "$items.downloadedAt",
              downloadCount: "$items.downloadCount",
              orderId: "$_id",
              orderNumber: "$orderNumber",
            },
          },
        ])
        .toArray(),
      ordersCollection()
        .aggregate([
          { $match: { buyerId, paymentStatus: "paid", createdAt: { $gte: sixMonthsAgo } } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: { $ifNull: ["$paidAt", "$createdAt"] } } },
              spent: { $sum: "$totalAmount" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ])
        .toArray(),
    ]);

  const stats = statsAgg[0] || {
    totalSpent: 0,
    downloadableProducts: 0,
    totalPurchases: 0,
  };
  const months = lastMonths(6);
  const monthlySpending = months.map((m) => {
    const found = monthlyAgg.find((row) => row._id === m.key);
    return {
      month: m.label,
      spent: round2(Number(found?.spent || 0)),
      orders: Number(found?.orders || 0),
    };
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Buyer dashboard retrieved successfully",
    data: {
      stats: {
        totalPurchases: stats.totalPurchases || 0,
        totalAmountSpent: round2(Number(stats.totalSpent || 0)),
        downloadableProducts: stats.downloadableProducts || 0,
        totalReviews,
      },
      recentPurchases: recentOrders.map((order) => ({
        ...order,
        id: String(order._id),
        _id: undefined,
        buyerId: String(order.buyerId),
        items: (order.items || []).map((item: any) => ({
          ...item,
          productId: String(item.productId),
          sellerId: String(item.sellerId),
        })),
      })),
      recentDownloads: recentDownloads.map((row) => ({
        ...row,
        productId: String(row.productId),
        orderId: String(row.orderId),
      })),
      monthlySpending,
    },
  });
});

export const sellerDashboard = catchAsync(async (req, res) => {
  const sellerId = req.user!._id;
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const [statusRows, salesAgg, ratingAgg, monthlyAgg, bestSellers] =
    await Promise.all([
      productsCollection()
        .aggregate([
          { $match: { sellerId } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ])
        .toArray(),
      ordersCollection()
        .aggregate([
          { $match: { paymentStatus: "paid", "items.sellerId": sellerId } },
          { $unwind: "$items" },
          { $match: { "items.sellerId": sellerId } },
          {
            $group: {
              _id: null,
              gross: {
                $sum: {
                  $multiply: ["$items.price", { $ifNull: ["$items.quantity", 1] }],
                },
              },
              units: { $sum: { $ifNull: ["$items.quantity", 1] } },
            },
          },
        ])
        .toArray(),
      productsCollection()
        .aggregate([
          { $match: { sellerId, reviewCount: { $gt: 0 } } },
          {
            $group: {
              _id: null,
              avgRating: { $avg: "$rating" },
              totalReviews: { $sum: "$reviewCount" },
            },
          },
        ])
        .toArray(),
      ordersCollection()
        .aggregate([
          {
            $match: {
              paymentStatus: "paid",
              "items.sellerId": sellerId,
              createdAt: { $gte: sixMonthsAgo },
            },
          },
          { $unwind: "$items" },
          { $match: { "items.sellerId": sellerId } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m",
                  date: { $ifNull: ["$paidAt", "$createdAt"] },
                },
              },
              gross: {
                $sum: {
                  $multiply: ["$items.price", { $ifNull: ["$items.quantity", 1] }],
                },
              },
              units: { $sum: { $ifNull: ["$items.quantity", 1] } },
            },
          },
          { $sort: { _id: 1 } },
        ])
        .toArray(),
      productsCollection()
        .aggregate([
          { $match: { sellerId, status: { $ne: "Archived" } } },
          { $sort: { totalSales: -1, rating: -1 } },
          { $limit: 5 },
          {
            $project: {
              name: 1,
              thumbnail: 1,
              totalSales: 1,
              rating: 1,
              reviewCount: 1,
              effectivePrice: 1,
              status: 1,
              revenue: {
                $round: [
                  {
                    $multiply: [
                      { $ifNull: ["$effectivePrice", 0] },
                      { $ifNull: ["$totalSales", 0] },
                    ],
                  },
                  2,
                ],
              },
            },
          },
        ])
        .toArray(),
    ]);

  const statusCounts: Record<string, number> = {
    Pending: 0,
    Approved: 0,
    Rejected: 0,
    Archived: 0,
  };
  for (const row of statusRows) {
    if (row._id) statusCounts[row._id] = row.count;
  }
  const gross = Number(salesAgg[0]?.gross || 0);
  const totalSales = Number(salesAgg[0]?.units || 0);
  const months = lastMonths(6);
  const monthlyStats = months.map((m) => {
    const found = monthlyAgg.find((row) => row._id === m.key);
    const monthGross = round2(Number(found?.gross || 0));
    return {
      month: m.label,
      gross: monthGross,
      sales: Number(found?.units || 0),
      netEarnings: round2(monthGross * 0.9),
    };
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Seller dashboard retrieved successfully",
    data: {
      stats: {
        totalProducts:
          statusCounts.Pending +
          statusCounts.Approved +
          statusCounts.Rejected +
          statusCounts.Archived,
        approvedProducts: statusCounts.Approved,
        pendingProducts: statusCounts.Pending,
        rejectedProducts: statusCounts.Rejected,
        archivedProducts: statusCounts.Archived,
        totalSales,
        grossSales: round2(gross),
        estimatedEarnings: round2(gross * 0.9),
        platformCommission: round2(gross * 0.1),
        averageRating: round2(Number(ratingAgg[0]?.avgRating || 0)),
        totalReviews: Number(ratingAgg[0]?.totalReviews || 0),
      },
      statusDistribution: Object.entries(statusCounts).map(([status, count]) => ({
        status,
        count,
      })),
      monthlyStats,
      bestSellers: bestSellers.map((p) => ({
        ...p,
        id: String(p._id),
        _id: undefined,
      })),
    },
  });
});

export const adminDashboard = catchAsync(async (_req, res) => {
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const [
    roleRows,
    totalProducts,
    pendingApprovals,
    totalOrders,
    revenueAgg,
    monthlyAgg,
    registrationAgg,
    categoryAgg,
  ] = await Promise.all([
    usersCollection()
      .aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }])
      .toArray(),
    productsCollection().countDocuments({}),
    productsCollection().countDocuments({ status: "Pending" }),
    ordersCollection().countDocuments({}),
    ordersCollection()
      .aggregate([
        { $match: { paymentStatus: "paid" } },
        {
          $group: {
            _id: null,
            revenue: { $sum: "$totalAmount" },
            paidOrders: { $sum: 1 },
          },
        },
      ])
      .toArray(),
    ordersCollection()
      .aggregate([
        { $match: { paymentStatus: "paid", createdAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: { $ifNull: ["$paidAt", "$createdAt"] },
              },
            },
            revenue: { $sum: "$totalAmount" },
            orders: { $sum: 1 },
            units: {
              $sum: {
                $sum: {
                  $map: {
                    input: "$items",
                    as: "item",
                    in: { $ifNull: ["$$item.quantity", 1] },
                  },
                },
              },
            },
          },
        },
        { $sort: { _id: 1 } },
      ])
      .toArray(),
    usersCollection()
      .aggregate([
        { $match: { createdAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m", date: "$createdAt" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ])
      .toArray(),
    productsCollection()
      .aggregate([
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ])
      .toArray(),
  ]);

  const roles: Record<string, number> = { Admin: 0, Seller: 0, Buyer: 0 };
  for (const row of roleRows) {
    if (row._id && row._id in roles) roles[row._id] = row.count;
  }
  const totalUsers = roles.Admin + roles.Seller + roles.Buyer;
  const months = lastMonths(6);
  const monthlyStats = months.map((m) => {
    const found = monthlyAgg.find((row) => row._id === m.key);
    return {
      month: m.label,
      revenue: round2(Number(found?.revenue || 0)),
      orders: Number(found?.orders || 0),
      unitsSold: Number(found?.units || 0),
    };
  });
  const registrations = months.map((m) => {
    const found = registrationAgg.find((row) => row._id === m.key);
    return { month: m.label, users: Number(found?.count || 0) };
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Admin dashboard retrieved successfully",
    data: {
      stats: {
        totalUsers,
        totalSellers: roles.Seller,
        totalBuyers: roles.Buyer,
        totalAdmins: roles.Admin,
        totalProducts,
        pendingApprovals,
        totalOrders,
        paidOrders: Number(revenueAgg[0]?.paidOrders || 0),
        verifiedGrossRevenue: round2(Number(revenueAgg[0]?.revenue || 0)),
      },
      roleDistribution: Object.entries(roles).map(([role, count]) => ({
        role,
        count,
      })),
      monthlyStats,
      registrations,
      categoryDistribution: categoryAgg.map((row) => ({
        category: row._id || "Uncategorized",
        count: row.count,
      })),
    },
  });
});
