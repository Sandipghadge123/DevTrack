
import app from "./app.js";
import { getRequiredEnv, PORT } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import mongoose from "mongoose";
import { createServer } from "node:http";
import {
  initializeRealtime,
  closeRealtime,
} from "./realtime/socket.js";
let server;
let shuttingDown = false;

async function startServer() {
  try {
    console.log("Starting DevTrack API...");

    // Validate required environment variables
    getRequiredEnv("JWT_SECRET", { minLength: 32 });
    getRequiredEnv("MONGODB_URI");

    // Connect to MongoDB before starting HTTP server
    console.log("Connecting to MongoDB...");
    await connectDatabase();

    console.log("MongoDB connected successfully.");


// Create HTTP server for Express and Socket.IO
server = createServer(app);

// Initialize real-time communication
initializeRealtime(server);

// Start HTTP server
server.listen(PORT, () => {
  console.log("--------------------------------");
  console.log("DevTrack API is running");
  console.log(`Port: ${PORT}`);
  console.log(`Health: http://localhost:${PORT}/api/health`);
  console.log("--------------------------------");
});


    server.on("error", (error) => {
      console.error("HTTP server error:", error.message);
      process.exitCode = 1;
    });
  } catch (error) {
    console.error("DevTrack startup failed.");
    console.error("Error type:", error.name);
    console.error("Reason:", error.message);
    process.exitCode = 1;
  }
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`${signal} received. Shutting down DevTrack...`);

  try {

if (server) {
  // Close Socket.IO connections gracefully
  await closeRealtime();

  // Close HTTP server if it is still running
  if (server.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error && error.code !== "ERR_SERVER_NOT_RUNNING") {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
}


    await mongoose.disconnect();

    console.log("DevTrack shutdown completed.");
    process.exit(0);
  } catch (error) {
    console.error("Shutdown failed:", error.message);
    process.exit(1);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
  process.exitCode = 1;
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", error);
  process.exit(1);
});

startServer();
