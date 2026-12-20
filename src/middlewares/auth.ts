import crypto from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import AppError from "../errors/AppError";
import env from "../config/env";
import { usersCollection } from "../config/db";
import type { AuthUser } from "../types/express";
import { toObjectId } from "../utils/serialize";

interface Jwk {
  kid?: string;
  kty: string;
  alg?: string;
  crv?: string;
  x?: string;
  y?: string;
  n?: string;
  e?: string;
}

let cachedJwks: { keys: Jwk[]; fetchedAt: number } | null = null;

async function getJwks(force = false): Promise<Jwk[]> {
  if (!force && cachedJwks && Date.now() - cachedJwks.fetchedAt < 5 * 60 * 1000) {
    return cachedJwks.keys;
  }
  const res = await fetch(`${env.BETTER_AUTH_URL}/api/auth/jwks`);
  if (!res.ok) throw new Error("Unable to fetch Better Auth JWKS");
  const data = (await res.json()) as { keys?: Jwk[] };
  if (!Array.isArray(data.keys) || !data.keys.length) {
    throw new Error("JWKS did not contain any keys");
  }
  cachedJwks = { keys: data.keys, fetchedAt: Date.now() };
  return data.keys;
}

interface JwtPayload {
  sub?: string;
  exp?: number;
  nbf?: number;
  iat?: number;
  iss?: string;
  aud?: string | string[];
  [key: string]: unknown;
}

/**
 * Verifies a Better Auth JWT (issued by the Next.js jwt plugin) against the
 * Better Auth JWKS endpoint. Supports EdDSA (default), ES256, ES512 and RS256.
 */
async function verifyJwtSignature(token: string): Promise<JwtPayload> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed JWT");
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8")) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(
    Buffer.from(payloadB64, "base64url").toString("utf8")
  ) as JwtPayload;
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && now >= payload.exp) throw new Error("Token expired");
  if (payload.nbf && now < payload.nbf) throw new Error("Token not active yet");
  if (payload.iss && payload.iss !== env.BETTER_AUTH_URL) {
    throw new Error("Invalid token issuer");
  }
  if (payload.aud) {
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audiences.includes(env.BETTER_AUTH_URL)) {
      throw new Error("Invalid token audience");
    }
  }
  let keys = await getJwks();
  let jwk = keys.find((key) => !header.kid || key.kid === header.kid);
  if (!jwk) {
    keys = await getJwks(true);
    jwk = keys.find((key) => !header.kid || key.kid === header.kid);
  }
  if (!jwk) throw new Error("No matching signing key found");
  const publicKey = crypto.createPublicKey({ key: jwk as any, format: "jwk" });
  const data = Buffer.from(`${headerB64}.${payloadB64}`);
  const signature = Buffer.from(signatureB64, "base64url");
  const alg = header.alg || jwk.alg;
  let valid = false;
  if (alg === "EdDSA") {
    valid = crypto.verify(null, data, publicKey, signature);
  } else if (alg === "ES256") {
    valid = crypto.verify(
      "sha256",
      data,
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      signature
    );
  } else if (alg === "ES512") {
    valid = crypto.verify(
      "sha512",
      data,
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      signature
    );
  } else if (alg === "RS256" || alg === "PS256") {
    valid = crypto.verify("sha256", data, publicKey, signature);
  }
  if (!valid) throw new Error("Invalid token signature");
  return payload;
}

function formatAuthUser(user: Record<string, any>): AuthUser {
  return {
    id: String(user._id),
    _id: user._id,
    name: user.name || "",
    email: user.email || "",
    image: user.image || null,
    role: (user.role as AuthUser["role"]) || "Buyer",
    status: (user.status as AuthUser["status"]) || "active",
    phone: user.phone || "",
    bio: user.bio || "",
    wishlist: Array.isArray(user.wishlist) ? user.wishlist : [],
    createdAt: user.createdAt,
  };
}

async function loadUserById(userId: string): Promise<AuthUser | null> {
  const objectId = toObjectId(userId);
  if (!objectId) return null;
  const user = await usersCollection().findOne({ _id: objectId });
  return user ? formatAuthUser(user) : null;
}

async function userFromToken(token: string): Promise<AuthUser | null> {
  const payload = await verifyJwtSignature(token);
  const userId = payload.sub;
  if (!userId) return null;
  return loadUserById(String(userId));
}

async function userFromCookie(cookieHeader: string): Promise<AuthUser | null> {
  try {
    const res = await fetch(`${env.BETTER_AUTH_URL}/api/auth/get-session`, {
      headers: { cookie: cookieHeader },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: { id?: string } } | null;
    const userId = data?.user?.id;
    if (!userId) return null;
    return loadUserById(userId);
  } catch {
    return null;
  }
}

export const verifyToken: RequestHandler = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    let user: AuthUser | null = null;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (!token) throw new AppError(401, "Authentication token missing");
      try {
        user = await userFromToken(token);
      } catch {
        throw new AppError(401, "Invalid or expired authentication token");
      }
    } else if (req.headers.cookie) {
      user = await userFromCookie(req.headers.cookie);
    }

    if (!user) {
      throw new AppError(401, "Authentication required");
    }
    if (user.status === "blocked") {
      throw new AppError(
        403,
        "Your account has been blocked. Please contact support."
      );
    }
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(roles: AuthUser["role"][]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError(401, "Authentication required"));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(403, `Access denied. Required role: ${roles.join(" or ")}`)
      );
    }
    next();
  };
}

export const verifyAdmin: RequestHandler[] = [
  verifyToken,
  requireRole(["Admin"]),
];

export const verifySeller: RequestHandler[] = [
  verifyToken,
  requireRole(["Seller"]),
];

export const verifyBuyer: RequestHandler[] = [
  verifyToken,
  requireRole(["Buyer"]),
];
