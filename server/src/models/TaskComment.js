import mongoose from "mongoose";

const taskCommentSchema = new mongoose.Schema(
  {
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    task: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

taskCommentSchema.index({ owner: 1, task: 1, createdAt: 1 });

const TaskComment = mongoose.model("TaskComment", taskCommentSchema);

export default TaskComment;
