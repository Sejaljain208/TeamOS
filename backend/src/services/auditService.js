import AuditLog from "../models/AuditLog.js";

// The single way to write an audit entry anywhere in the project.
export const logAction = ({
  workspace,
  actorKind = "human",
  actorUser = null,
  onBehalfOf = null,
  action,
  entityType,
  entityId,
  message,
  meta = {},
}) =>
  AuditLog.create({
    workspace,
    actor: { kind: actorKind, user: actorUser },
    onBehalfOf,
    action,
    entityType,
    entityId,
    message,
    meta,
  });
