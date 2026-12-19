import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getRequiredEnv } from "../config/env.js";

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function createToken(user) {
  return jwt.sign(
    {},
    getRequiredEnv("JWT_SECRET", { minLength: 32 }),
    { subject: user.id, expiresIn: "1d" },
  );
}

export async function register(req, res) {
  const { name, email, password } = req.validatedBody;
  const existingUser = await User.findOne({ email });

  if (existingUser) {
    return res.status(409).json({
      status: "error",
      message: "An account with this email already exists",
    });
  }

  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const user = await User.create({ name, email, passwordHash });
    return res.status(201).json({
      status: "success",
      data: {
        user: publicUser(user),
        token: createToken(user),
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        status: "error",
        message: "An account with this email already exists",
      });
    }

    throw error;
  }
}

export async function login(req, res) {
  const { email, password } = req.validatedBody;
  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({
      status: "error",
      message: "Invalid email or password",
    });
  }

  return res.status(200).json({
    status: "success",
    data: {
      user: publicUser(user),
      token: createToken(user),
    },
  });
}

export function getCurrentUser(req, res) {
  return res.status(200).json({
    status: "success",
    data: { user: publicUser(req.user) },
  });
}
