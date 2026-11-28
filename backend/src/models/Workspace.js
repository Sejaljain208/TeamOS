import mongoose from "mongoose";

// A workspace is a company's private space. All data belongs to one workspace.
const workspaceSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Workspace name is required"], trim: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export default mongoose.model("Workspace", workspaceSchema);
