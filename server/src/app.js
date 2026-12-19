
import express from "express";
import cors from "cors";
import "./config/env.js";
import authRoutes from "./routes/authRoutes.js";
import projectRoutes from "./routes/projectRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import attachmentRoutes from "./routes/attachmentRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import taskTemplateRoutes from "./routes/taskTemplateRoutes.js";
import workspaceRoutes from "./routes/workspaceRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import errorHandler from "./middleware/errorHandler.js";
import notFound from "./middleware/notFound.js";

const app = express();

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
}));

app.use(express.json());

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "success",
    message: "DevTrack API is running",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/tasks", attachmentRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/task-templates", taskTemplateRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/ai", aiRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
