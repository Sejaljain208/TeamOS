import crypto from "crypto";
import mongoose from "mongoose";

// An email that an admin invited but that has not registered yet.
// As soon as that person registers, they join the workspace automatically.
const inviteSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    // Secret code sent to the invitee. Registering with this email alone is NOT enough to join:
    // the code proves the person really received the invitation.
    token: { type: String, default: () => crypto.randomBytes(12).toString("hex") },
    role: { type: String, enum: ["reviewer", "member"], default: "member" },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["pending", "accepted"], default: "pending" },
  },
  { timestamps: true }
);

// Only one invite per email in a workspace
inviteSchema.index({ workspace: 1, email: 1 }, { unique: true });

export default mongoose.model("Invite", inviteSchema);
