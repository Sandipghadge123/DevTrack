import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getRequiredEnv } from "../config/env.js";

export async function requireAuth(req, res, next) {
  const authorization = req.get("authorization");
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({
      status: "error",
      message: "Authentication required",
    });
  }

  let payload;
  try {
    payload = jwt.verify(match[1], getRequiredEnv("JWT_SECRET", { minLength: 32 }));
  } catch {
    return res.status(401).json({
      status: "error",
      message: "Invalid or expired token",
    });
  }

  if (!payload || typeof payload === "string" || typeof payload.sub !== "string") {
    return res.status(401).json({
      status: "error",
      message: "Invalid or expired token",
    });
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    return res.status(401).json({
      status: "error",
      message: "Invalid or expired token",
    });
  }

  req.user = user;
  return next();
}
