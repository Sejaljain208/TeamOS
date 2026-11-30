import mongoose from "mongoose";

// An approval = "a suggestion that a human must approve or reject".
// The AI (or the system) only creates the proposal. The real change happens only after an admin approves it.
const approvalSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    type: { type: String, enum: ["reschedule_tasks", "create_tasks"], required: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    title: { type: String, required: true },
    summary: { type: String, default: "" },
    // Full details of what will change (the shape depends on the type)
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    proposedBy: {
      kind: { type: String, enum: ["human", "ai", "system"], default: "system" },
      user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: { type: Date, default: null },
    decisionNote: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.model("Approval", approvalSchema);
