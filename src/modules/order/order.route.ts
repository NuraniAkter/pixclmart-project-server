import { Router } from "express";
import {
  adminGetOrder,
  adminListOrders,
  downloadProduct,
  getMyOrders,
  getOrderById,
  sellerEarnings,
  sellerSales,
} from "./order.controller";
import { verifyAdmin, verifySeller, verifyToken } from "../../middlewares/auth";

export const OrderRoutes = Router();
OrderRoutes.get("/my", verifyToken, getMyOrders);
OrderRoutes.get("/:id", verifyToken, getOrderById);
OrderRoutes.get("/download/:productId", verifyToken, downloadProduct);

export const SellerOrderRoutes = Router();
SellerOrderRoutes.get("/sales", ...verifySeller, sellerSales);
SellerOrderRoutes.get("/earnings", ...verifySeller, sellerEarnings);

export const AdminOrderRoutes = Router();
AdminOrderRoutes.get("/", ...verifyAdmin, adminListOrders);
AdminOrderRoutes.get("/:id", ...verifyAdmin, adminGetOrder);
