import { Router } from "express";
import {
  adminDashboard,
  buyerDashboard,
  sellerDashboard,
} from "./dashboard.controller";
import { verifyAdmin, verifyBuyer, verifySeller } from "../../middlewares/auth";

export const DashboardRoutes = Router();
DashboardRoutes.get("/buyer", ...verifyBuyer, buyerDashboard);
DashboardRoutes.get("/seller", ...verifySeller, sellerDashboard);
DashboardRoutes.get("/admin", ...verifyAdmin, adminDashboard);
