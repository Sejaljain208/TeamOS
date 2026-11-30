import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    title: { type: String, required: [true, "Task title is required"], trim: true },
    description: { type: String, default: "", trim: true },
    // "done" is reached only through review, never directly
    status: { type: String, enum: ["todo", "in_progress", "in_review", "done"], default: "todo" },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    dueDate: { type: Date, default: null },
    // This task cannot start until these tasks are finished (the edges of the dependency graph)
    dependsOn: [{ type: mongoose.Schema.Types.ObjectId, ref: "Task" }],
    // "Definition of Done": the assignee ticks each item, the reviewer verifies them
    acceptanceCriteria: [
      {
        text: { type: String, required: true, trim: true },
        checked: { type: Boolean, default: false },
      },
    ],
    reviewComment: { type: String, default: "" },
    githubPr: { type: String, default: "", trim: true },
    // Vector embedding for workspace-isolated semantic search (hidden from default queries)
    embedding: { type: [Number], default: [], select: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.embedding;
        return ret;
      },
    },
  }
);

export default mongoose.model("Task", taskSchema);
