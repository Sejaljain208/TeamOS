import { HttpError } from "../utils/HttpError.js";

// Used AFTER protect. Checks that the user belongs to a workspace.
// Sets req.workspaceId, which every query uses (tenant isolation).
export const requireWorkspace = (req, res, next) => {
  if (!req.user.workspace) {
    return next(new HttpError(403, "Create or join a workspace first"));
  }
  req.workspaceId = req.user.workspace;
  next();
};

// authorize("admin", "reviewer") = only let these roles continue.
// This function returns a middleware (a function that returns a function).
export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, `Role '${req.user.role}' is not allowed to do this`));
    }
    next();
  };
