import { Router } from "express";
import { recommendProducts } from "./ai.controller";

export const AIRoutes = Router();
AIRoutes.post("/recommend", recommendProducts);
