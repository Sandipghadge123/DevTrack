
import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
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
      maxlength: 5000,
      default: "",
    },
    status: {
      type: String,
      enum: ["planning", "active", "completed", "on-hold"],
      default: "planning",
    },
    startDate: {
      type: Date,
      default: null,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    milestones: {
      type: [
        new mongoose.Schema(
          {
            name: {
              type: String,
              required: true,
              trim: true,
              maxlength: 120,
            },
            date: { type: Date, required: true },
            completed: { type: Boolean, default: false },
          },
          { _id: true },
        ),
      ],
      default: [],
    },
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      default: null,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  { timestamps: true },
);

projectSchema.index({ owner: 1, name: 1 });
projectSchema.index({ owner: 1, status: 1 });
projectSchema.index({ workspace: 1, createdAt: -1 });

const Project = mongoose.model("Project", projectSchema);

export default Project;
