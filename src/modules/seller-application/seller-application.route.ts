import { Router } from "express";
import {
  adminListApplications,
  adminReviewApplication,
  applySeller,
  getMyApplication,
} from "./seller-application.controller";
import { verifyAdmin, verifyToken } from "../../middlewares/auth";

export const SellerApplicationRoutes = Router();
SellerApplicationRoutes.post("/", verifyToken, applySeller);
SellerApplicationRoutes.get("/my", verifyToken, getMyApplication);

export const AdminSellerApplicationRoutes = Router();
AdminSellerApplicationRoutes.get("/", ...verifyAdmin, adminListApplications);
AdminSellerApplicationRoutes.patch("/:id", ...verifyAdmin, adminReviewApplication);
