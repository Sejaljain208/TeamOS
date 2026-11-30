import Task from "../models/Task.js";
import { embedText } from "./embeddingService.js";

// When a proposal is approved, the real work happens here.
// To support a new approval type, just add another case.
export const applyApproval = async (approval) => {
  switch (approval.type) {
    case "reschedule_tasks": {
      const changes = approval.payload?.changes || [];
      const ops = changes
        .filter((change) => change.taskId && change.newDueDate)
        .map((change) => ({
          updateOne: {
            filter: { _id: change.taskId, workspace: approval.workspace },
            update: { $set: { dueDate: new Date(change.newDueDate) } },
          },
        }));

      if (ops.length === 0) return { updated: 0 };
      const result = await Task.bulkWrite(ops);
      return { updated: result.modifiedCount };
    }

    case "create_tasks": {
      const projectId = approval.payload?.projectId;
      const items = approval.payload?.tasks || [];
      if (!projectId || items.length === 0) return { created: 0, taskIds: [] };

      const createdIds = [];
      for (const item of items) {
        if (!item?.title?.trim()) continue;
        let embedding = [];
        try {
          embedding = await embedText(`${item.title} ${item.description || ""}`);
        } catch {
          embedding = [];
        }

        const criteria = Array.isArray(item.acceptanceCriteria)
          ? item.acceptanceCriteria
              .map((c) => String(typeof c === "string" ? c : c?.text || "").trim())
              .filter(Boolean)
              .map((text) => ({ text, checked: false }))
          : [];

        const task = await Task.create({
          workspace: approval.workspace,
          project: projectId,
          title: item.title.trim(),
          description: String(item.description || "").trim(),
          assignee: item.assignee || null,
          dueDate: item.dueDate ? new Date(item.dueDate) : null,
          acceptanceCriteria: criteria,
          embedding,
        });
        createdIds.push(task._id);
      }

      return { created: createdIds.length, taskIds: createdIds };
    }

    default:
      throw new Error(`Unknown approval type: ${approval.type}`);
  }
};

export const revertApprovalChanges = async (approval) => {
  if (approval.type !== "reschedule_tasks") return;
  const changes = approval.payload?.changes || [];
  const ops = changes
    .filter((change) => change.taskId && change.newDueDate)
    .map((change) => ({
      updateOne: {
        filter: { _id: change.taskId, workspace: approval.workspace },
        update: { $set: { dueDate: change.oldDueDate ? new Date(change.oldDueDate) : null } },
      },
    }));

  if (ops.length > 0) {
    await Task.bulkWrite(ops);
  }
};
