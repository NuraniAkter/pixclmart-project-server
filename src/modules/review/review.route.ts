import { Router } from "express";
import {
  adminDeleteReview,
  adminListReviews,
  createReview,
  deleteReview,
  getMyReviews,
  getReviewEligibility,
  sellerListReviews,
  updateReview,
} from "./review.controller";
import { verifyAdmin, verifySeller, verifyToken } from "../../middlewares/auth";

export const ReviewRoutes = Router();
ReviewRoutes.post("/", verifyToken, createReview);
ReviewRoutes.get("/my", verifyToken, getMyReviews);
ReviewRoutes.get("/eligibility/:productId", verifyToken, getReviewEligibility);
ReviewRoutes.patch("/:id", verifyToken, updateReview);
ReviewRoutes.delete("/:id", verifyToken, deleteReview);

export const SellerReviewRoutes = Router();
SellerReviewRoutes.get("/", ...verifySeller, sellerListReviews);

export const AdminReviewRoutes = Router();
AdminReviewRoutes.get("/", ...verifyAdmin, adminListReviews);
AdminReviewRoutes.delete("/:id", ...verifyAdmin, adminDeleteReview);
