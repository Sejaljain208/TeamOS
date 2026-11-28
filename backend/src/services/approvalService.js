import Task from "../models/Task.js";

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
