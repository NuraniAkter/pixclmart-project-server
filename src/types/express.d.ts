import type { ObjectId } from "mongodb";

export interface AuthUser {
  id: string;
  _id: ObjectId;
  name: string;
  email: string;
  image?: string | null;
  role: "Admin" | "Seller" | "Buyer";
  status: "active" | "blocked";
  phone?: string;
  bio?: string;
  wishlist?: string[];
  createdAt?: Date;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
