import { Router } from "express";
import {
  adminGetUser,
  adminListUsers,
  adminUpdateUserRole,
  adminUpdateUserStatus,
  getMe,
  getPublicSeller,
  getWishlist,
  toggleWishlist,
  updateMe,
} from "./user.controller";
import { verifyAdmin, verifyToken } from "../../middlewares/auth";

export const UserRoutes = Router();
UserRoutes.get("/me", verifyToken, getMe);
UserRoutes.patch("/me", verifyToken, updateMe);
UserRoutes.get("/me/wishlist", verifyToken, getWishlist);
UserRoutes.post("/me/wishlist/:productId", verifyToken, toggleWishlist);
UserRoutes.get("/sellers/:id", getPublicSeller);

export const AdminUserRoutes = Router();
AdminUserRoutes.get("/", ...verifyAdmin, adminListUsers);
AdminUserRoutes.get("/:id", ...verifyAdmin, adminGetUser);
AdminUserRoutes.patch("/:id/role", ...verifyAdmin, adminUpdateUserRole);
AdminUserRoutes.patch("/:id/status", ...verifyAdmin, adminUpdateUserStatus);
