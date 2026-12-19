import mongoose from "mongoose";

const taskActivitySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, maxlength: 80 },
    summary: { type: String, required: true, maxlength: 240 },
    details: { type: mongoose.Schema.Types.Mixed, default: null },
    task: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

taskActivitySchema.index({ owner: 1, task: 1, createdAt: 1 });

const TaskActivity = mongoose.model("TaskActivity", taskActivitySchema);

export default TaskActivity;
