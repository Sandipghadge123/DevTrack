import mongoose from "mongoose";
import { getRequiredEnv } from "./env.js";

export async function connectDatabase(uri = getRequiredEnv("MONGODB_URI")) {
  await mongoose.connect(uri);
  console.log("Connected to MongoDB");
}
