import mongoose from "mongoose";

const subtaskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
    status: { type: String, enum: ["todo", "in-progress", "done"], default: "todo" },
    completedAt: { type: Date, default: null },
    parentTask: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

subtaskSchema.index({ owner: 1, parentTask: 1, createdAt: 1 });

const Subtask = mongoose.model("Subtask", subtaskSchema);

export default Subtask;
