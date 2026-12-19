import mongoose from "mongoose";

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

workspaceSchema.index({ owner: 1, createdAt: -1 });
workspaceSchema.index({ owner: 1, name: 1 });

const Workspace = mongoose.model("Workspace", workspaceSchema);

export default Workspace;
