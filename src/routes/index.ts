import { Router } from "express";
import { ProductPublicRoutes, SellerProductRoutes, AdminProductRoutes } from "../modules/product/product.route";
import { UserRoutes, AdminUserRoutes } from "../modules/user/user.route";
import {
  SellerApplicationRoutes,
  AdminSellerApplicationRoutes,
} from "../modules/seller-application/seller-application.route";
import { UploadRoutes } from "../modules/upload/upload.route";
import { ReviewRoutes, SellerReviewRoutes, AdminReviewRoutes } from "../modules/review/review.route";
import { PaymentRoutes, AdminPaymentRoutes } from "../modules/payment/payment.route";
import { OrderRoutes, SellerOrderRoutes, AdminOrderRoutes } from "../modules/order/order.route";
import { DashboardRoutes } from "../modules/dashboard/dashboard.route";
import { HomeRoutes, CategoryRoutes } from "../modules/home/home.route";
import { AIRoutes } from "../modules/ai/ai.route";

const router = Router();

router.use("/home", HomeRoutes);
router.use("/categories", CategoryRoutes);
router.use("/ai", AIRoutes);
router.use("/products", ProductPublicRoutes);
router.use("/users", UserRoutes);
router.use("/seller-applications", SellerApplicationRoutes);
router.use("/reviews", ReviewRoutes);
router.use("/orders", OrderRoutes);
router.use("/payment", PaymentRoutes);
router.use("/uploads", UploadRoutes);

router.use("/seller/products", SellerProductRoutes);
router.use("/seller", SellerOrderRoutes);
router.use("/seller/reviews", SellerReviewRoutes);

router.use("/admin/users", AdminUserRoutes);
router.use("/admin/seller-applications", AdminSellerApplicationRoutes);
router.use("/admin/products", AdminProductRoutes);
router.use("/admin/orders", AdminOrderRoutes);
router.use("/admin/payments", AdminPaymentRoutes);
router.use("/admin/reviews", AdminReviewRoutes);

router.use("/dashboard", DashboardRoutes);

export default router;
