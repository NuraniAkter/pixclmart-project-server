import { ObjectId } from "mongodb";
import { applicationsCollection, usersCollection } from "../../config/db";
import AppError from "../../errors/AppError";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { serializeDoc, toObjectId } from "../../utils/serialize";

export const applySeller = catchAsync(async (req, res) => {
  if (req.user!.role !== "Buyer") {
    throw new AppError(400, "Only Buyers can apply to become a Seller");
  }
  const storeName = String(req.body?.storeName || "").trim();
  const storeDescription = String(req.body?.storeDescription || "").trim();
  const phone = String(req.body?.phone || "").trim();
  const website = String(req.body?.website || "").trim();
  if (storeName.length < 3) {
    throw new AppError(400, "Store name must be at least 3 characters");
  }
  if (storeDescription.length < 20) {
    throw new AppError(400, "Store description must be at least 20 characters");
  }
  const existing = await applicationsCollection().findOne({
    userId: req.user!._id,
  });
  if (existing?.status === "Pending") {
    throw new AppError(400, "You already have a pending seller application");
  }
  const now = new Date();
  if (existing) {
    await applicationsCollection().updateOne(
      { _id: existing._id },
      {
        $set: {
          storeName,
          storeDescription,
          phone,
          website,
          status: "Pending",
          adminNote: null,
          updatedAt: now,
          createdAt: now,
          userName: req.user!.name,
          userEmail: req.user!.email,
          userImage: req.user!.image || null,
        },
      }
    );
    const fresh = await applicationsCollection().findOne({ _id: existing._id });
    return sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Seller application re-submitted successfully",
      data: serializeDoc(fresh!),
    });
  }
  const doc = {
    userId: req.user!._id,
    userName: req.user!.name,
    userEmail: req.user!.email,
    userImage: req.user!.image || null,
    storeName,
    storeDescription,
    phone,
    website,
    status: "Pending",
    adminNote: null,
    createdAt: now,
    updatedAt: now,
  };
  const result = await applicationsCollection().insertOne(doc);
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Seller application submitted successfully",
    data: { ...doc, id: String(result.insertedId) },
  });
});

export const getMyApplication = catchAsync(async (req, res) => {
  const app = await applicationsCollection().findOne(
    { userId: req.user!._id },
    { sort: { updatedAt: -1 } }
  );
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Seller application retrieved successfully",
    data: app ? serializeDoc(app) : null,
  });
});

export const adminListApplications = catchAsync(async (req, res) => {
  const filter: Record<string, any> = {};
  const status = String(req.query.status || "");
  if (status && status !== "all") filter.status = status;
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "10"), 10) || 10));
  const total = await applicationsCollection().countDocuments(filter);
  const apps = await applicationsCollection()
    .find(filter)
    .sort({ status: 1, createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Seller applications retrieved successfully",
    data: apps.map((a) => ({
      ...serializeDoc(a),
      userId: String(a.userId),
    })),
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

export const adminReviewApplication = catchAsync(async (req, res) => {
  const id = toObjectId(String(req.params.id));
  if (!id) throw new AppError(400, "Invalid application id");
  const status = String(req.body?.status || "");
  const adminNote = String(req.body?.adminNote || "").trim();
  if (!["Approved", "Rejected"].includes(status)) {
    throw new AppError(400, "Status must be Approved or Rejected");
  }
  if (status === "Rejected" && adminNote.length < 3) {
    throw new AppError(400, "Rejection reason is required");
  }
  const app = await applicationsCollection().findOne({ _id: id });
  if (!app) throw new AppError(404, "Application not found");
  if (app.status !== "Pending") {
    throw new AppError(400, "This application has already been reviewed");
  }
  const now = new Date();
  await applicationsCollection().updateOne(
    { _id: id },
    {
      $set: {
        status,
        adminNote: adminNote || null,
        reviewedAt: now,
        reviewedBy: req.user!.name,
        updatedAt: now,
      },
    }
  );
  if (status === "Approved") {
    await usersCollection().updateOne(
      { _id: app.userId as ObjectId },
      { $set: { role: "Seller", updatedAt: now } }
    );
  }
  const fresh = await applicationsCollection().findOne({ _id: id });
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `Application ${status.toLowerCase()} successfully`,
    data: { ...serializeDoc(fresh!), userId: String(app.userId) },
  });
});
