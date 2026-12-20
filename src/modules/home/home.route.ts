import { Router } from "express";
import { getHomeData } from "./home.controller";
import { CATEGORIES, FILE_TYPES } from "../../constants/categories";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { productsCollection } from "../../config/db";

export const HomeRoutes = Router();
HomeRoutes.get("/", getHomeData);

export const CategoryRoutes = Router();
CategoryRoutes.get(
  "/",
  catchAsync(async (_req, res) => {
    const counts = await productsCollection()
      .aggregate([
        { $match: { status: "Approved" } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
      ])
      .toArray();
    const data = CATEGORIES.map((name) => ({
      name,
      count: Number(counts.find((c) => c._id === name)?.count || 0),
    }));
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Categories retrieved successfully",
      data,
      meta: { fileTypes: FILE_TYPES },
    });
  })
);
