import { Router } from "express";
import {
  adminListPayments,
  createCheckoutSession,
  verifyPayment,
} from "./payment.controller";
import { verifyAdmin, verifyBuyer, verifyToken } from "../../middlewares/auth";

export const PaymentRoutes = Router();
PaymentRoutes.post("/checkout", ...verifyBuyer, createCheckoutSession);
PaymentRoutes.post("/verify", verifyToken, verifyPayment);

export const AdminPaymentRoutes = Router();
AdminPaymentRoutes.get("/", ...verifyAdmin, adminListPayments);
