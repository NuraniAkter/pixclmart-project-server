import { Router } from "express";
import {
  adminDeleteProduct,
  adminGetProduct,
  adminListProducts,
  adminUpdateProductStatus,
  createProduct,
  deleteSellerProduct,
  featuredProducts,
  getProduct,
  getProductPublicReviews,
  getSellerProductById,
  listProducts,
  listSellerProducts,
  recentProducts,
  trendingProducts,
  updateSellerProduct,
} from "./product.controller";
import { verifyAdmin, verifySeller } from "../../middlewares/auth";

export const ProductPublicRoutes = Router();
ProductPublicRoutes.get("/", listProducts);
ProductPublicRoutes.get("/featured", featuredProducts);
ProductPublicRoutes.get("/trending", trendingProducts);
ProductPublicRoutes.get("/recent", recentProducts);
ProductPublicRoutes.get("/:id", getProduct);
ProductPublicRoutes.get("/:id/reviews", getProductPublicReviews);

export const SellerProductRoutes = Router();
SellerProductRoutes.get("/", ...verifySeller, listSellerProducts);
SellerProductRoutes.post("/", ...verifySeller, createProduct);
SellerProductRoutes.get("/:id", ...verifySeller, getSellerProductById);
SellerProductRoutes.patch("/:id", ...verifySeller, updateSellerProduct);
SellerProductRoutes.put("/:id", ...verifySeller, updateSellerProduct);
SellerProductRoutes.delete("/:id", ...verifySeller, deleteSellerProduct);

export const AdminProductRoutes = Router();
AdminProductRoutes.get("/", ...verifyAdmin, adminListProducts);
AdminProductRoutes.get("/:id", ...verifyAdmin, adminGetProduct);
AdminProductRoutes.patch("/:id/status", ...verifyAdmin, adminUpdateProductStatus);
AdminProductRoutes.delete("/:id", ...verifyAdmin, adminDeleteProduct);
