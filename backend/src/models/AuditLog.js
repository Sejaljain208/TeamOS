import mongoose from "mongoose";

// One line for every important action. Human and AI/system actions can be told apart.
const auditLogSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    actor: {
      kind: { type: String, enum: ["human", "ai", "system"], default: "human" },
      user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    },
    // If an AI acted on someone's request, who it acted on behalf of
    onBehalfOf: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    action: { type: String, required: true },
    entityType: { type: String },
    entityId: { type: mongoose.Schema.Types.ObjectId },
    message: { type: String, required: true },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.model("AuditLog", auditLogSchema);
