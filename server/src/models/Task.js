import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: "",
    },
    status: {
      type: String,
      enum: ["todo", "in-progress", "done"],
      default: "todo",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
    estimatedMinutes: {
      type: Number,
      min: 0,
      max: 100000,
      default: null,
    },
    recurrence: {
      enabled: { type: Boolean, default: false },
      frequency: { type: String, enum: ["daily", "weekly", "monthly"], default: null },
    },
    recurrenceSeries: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      default: undefined,
    },
    recurrenceNumber: {
      type: Number,
      min: 0,
      default: 0,
    },
    startDate: {
      type: Date,
      default: null,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    dependencies: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Task" }],
      default: [],
    },
    checklist: {
      type: [
        new mongoose.Schema(
          {
            title: { type: String, required: true, trim: true, maxlength: 160 },
            completed: { type: Boolean, default: false },
          },
          { timestamps: true },
        ),
      ],
      default: [],
    },
    completedAt: {
      type: Date,
      default: null,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

taskSchema.virtual("checklistProgress").get(function checklistProgress() {
  const items = this.checklist || [];
  return items.length
    ? Math.round((items.filter((item) => item.completed).length / items.length) * 100)
    : 0;
});

taskSchema.index({ owner: 1, project: 1, createdAt: -1 });
taskSchema.index(
  { owner: 1, recurrenceSeries: 1, recurrenceNumber: 1 },
  { unique: true, partialFilterExpression: { recurrenceSeries: { $exists: true } } },
);

const Task = mongoose.model("Task", taskSchema);

export default Task;
