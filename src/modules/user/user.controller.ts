import { ObjectId } from "mongodb";
import {
  ordersCollection,
  productsCollection,
  reviewsCollection,
  usersCollection,
} from "../../config/db";
import { ROLES } from "../../constants/categories";
import AppError from "../../errors/AppError";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { serializeDoc, toObjectId } from "../../utils/serialize";

function publicUser(user: Record<string, any>) {
  return {
    id: String(user._id),
    name: user.name || "",
    email: user.email || "",
    image: user.image || null,
    role: user.role || "Buyer",
    status: user.status || "active",
    phone: user.phone || "",
    bio: user.bio || "",
    wishlist: Array.isArray(user.wishlist) ? user.wishlist : [],
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
  };
}

export const getMe = catchAsync(async (req, res) => {
  const user = await usersCollection().findOne({ _id: req.user!._id });
  if (!user) throw new AppError(404, "User not found");
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Profile retrieved successfully",
    data: publicUser(user),
  });
});

export const updateMe = catchAsync(async (req, res) => {
  const allowed: Record<string, any> = {};
  const { name, image, phone, bio } = req.body || {};
  if (name !== undefined) {
    const clean = String(name).trim();
    if (clean.length < 2) throw new AppError(400, "Name must be at least 2 characters");
    allowed.name = clean;
  }
  if (image !== undefined) allowed.image = String(image).trim();
  if (phone !== undefined) allowed.phone = String(phone).trim();
  if (bio !== undefined) allowed.bio = String(bio).trim().slice(0, 1000);
  allowed.updatedAt = new Date();

  await usersCollection().updateOne({ _id: req.user!._id }, { $set: allowed });
  const user = await usersCollection().findOne({ _id: req.user!._id });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Profile updated successfully",
    data: publicUser(user!),
  });
});

export const toggleWishlist = catchAsync(async (req, res) => {
  const productId = String(req.params.productId);
  const productObjectId = toObjectId(productId);
  if (!productObjectId) throw new AppError(400, "Invalid product id");
  const product = await productsCollection().findOne({
    _id: productObjectId,
    status: "Approved",
  });
  if (!product) throw new AppError(404, "Product not found");
  const user = await usersCollection().findOne({ _id: req.user!._id });
  const wishlist: string[] = Array.isArray(user?.wishlist) ? user!.wishlist : [];
  const exists = wishlist.includes(productId);
  const next = exists
    ? wishlist.filter((id) => id !== productId)
    : [...wishlist, productId];
  await usersCollection().updateOne(
    { _id: req.user!._id },
    { $set: { wishlist: next, updatedAt: new Date() } }
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: exists ? "Removed from wishlist" : "Added to wishlist",
    data: { wishlist: next, inWishlist: !exists },
  });
});

export const getWishlist = catchAsync(async (req, res) => {
  const user = await usersCollection().findOne({ _id: req.user!._id });
  const ids = (Array.isArray(user?.wishlist) ? user!.wishlist : [])
    .map((id: string) => toObjectId(String(id)))
    .filter((id): id is ObjectId => Boolean(id));
  if (!ids.length) {
    return sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Wishlist retrieved successfully",
      data: [],
    });
  }
  const products = await productsCollection()
    .find({ _id: { $in: ids }, status: "Approved" })
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Wishlist retrieved successfully",
    data: products.map((p) => {
      const { fileKey: _fileKey, ...rest } = p as Record<string, any>;
      return { ...rest, id: String(p._id), _id: undefined };
    }),
  });
});

export const getPublicSeller = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid seller id");
  const seller = await usersCollection().findOne({ _id: id });
  if (!seller) throw new AppError(404, "Seller not found");
  const products = await productsCollection()
    .find({ sellerId: id, status: "Approved" })
    .sort({ totalSales: -1 })
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Seller profile retrieved successfully",
    data: {
      seller: {
        id: String(seller._id),
        name: seller.name || "",
        image: seller.image || null,
        bio: seller.bio || "",
        role: seller.role || "Seller",
        createdAt: seller.createdAt || null,
        verified: Boolean(seller.verifiedSeller),
      },
      products: products.map((p) => {
        const { fileKey: _fileKey, ...rest } = p as Record<string, any>;
        return { ...rest, id: String(p._id), _id: undefined };
      }),
    },
  });
});

// ---------- Admin users ----------

export const adminListUsers = catchAsync(async (req, res) => {
  const filter: Record<string, any> = {};
  const role = String(req.query.role || "");
  if (role && role !== "all") filter.role = role;
  const status = String(req.query.status || "");
  if (status && status !== "all") filter.status = status;
  const search = String(req.query.search || req.query.q || "").trim();
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: regex }, { email: regex }];
  }
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "10"), 10) || 10));
  const total = await usersCollection().countDocuments(filter);
  const users = await usersCollection()
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Users retrieved successfully",
    data: users.map((u) => publicUser(u)),
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

export const adminGetUser = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid user id");
  const user = await usersCollection().findOne({ _id: id });
  if (!user) throw new AppError(404, "User not found");
  const [orders, reviews, products] = await Promise.all([
    ordersCollection()
      .find({ buyerId: id, paymentStatus: "paid" })
      .toArray(),
    reviewsCollection().countDocuments({ buyerId: id }),
    productsCollection().countDocuments({ sellerId: id }),
  ]);
  const totalSpent = orders.reduce(
    (sum, order) => sum + Number(order.totalAmount || 0),
    0
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "User retrieved successfully",
    data: {
      ...publicUser(user),
      stats: {
        totalOrders: orders.length,
        totalSpent,
        totalReviews: reviews,
        totalProducts: products,
      },
    },
  });
});

export const adminUpdateUserRole = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid user id");
  const role = String(req.body?.role || "");
  if (!ROLES.includes(role as (typeof ROLES)[number])) {
    throw new AppError(400, "Role must be Admin, Seller, or Buyer");
  }
  const user = await usersCollection().findOne({ _id: id });
  if (!user) throw new AppError(404, "User not found");
  if (String(user._id) === String(req.user!._id) && user.role !== role) {
    throw new AppError(400, "You cannot change your own role");
  }
  if (user.role === "Admin" && role !== "Admin") {
    const activeAdmins = await usersCollection().countDocuments({
      role: "Admin",
      status: { $ne: "blocked" },
    });
    if (activeAdmins <= 1) {
      throw new AppError(400, "Cannot demote the only active Admin account");
    }
  }
  await usersCollection().updateOne(
    { _id: id },
    { $set: { role, updatedAt: new Date() } }
  );
  const fresh = await usersCollection().findOne({ _id: id });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `User role changed to ${role}`,
    data: publicUser(fresh!),
  });
});

export const adminUpdateUserStatus = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid user id");
  const status = String(req.body?.status || "");
  if (!["active", "blocked"].includes(status)) {
    throw new AppError(400, "Status must be active or blocked");
  }
  const user = await usersCollection().findOne({ _id: id });
  if (!user) throw new AppError(404, "User not found");
  if (status === "blocked") {
    if (String(user._id) === String(req.user!._id)) {
      throw new AppError(400, "You cannot block your own account");
    }
    if (user.role === "Admin") {
      const activeAdmins = await usersCollection().countDocuments({
        role: "Admin",
        status: { $ne: "blocked" },
      });
      if (activeAdmins <= 1) {
        throw new AppError(400, "Cannot block the only active Admin account");
      }
    }
  }
  await usersCollection().updateOne(
    { _id: id },
    { $set: { status, updatedAt: new Date() } }
  );
  // Invalidate active sessions for blocked users
  if (status === "blocked") {
    await usersCollection().db
      .collection("session")
      .deleteMany({ userId: id })
      .catch(() => undefined);
  }
  const fresh = await usersCollection().findOne({ _id: id });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `User ${status === "blocked" ? "blocked" : "unblocked"} successfully`,
    data: publicUser(fresh!),
  });
});
