import { HttpError } from "../utils/HttpError.js";

// Runs when no route matched (placed at the very bottom of app.js).
export const notFound = (req, res, next) => {
  next(new HttpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

// Every error ends up here and becomes a JSON response.
// Express recognises this as an error handler because it has 4 parameters.
export const errorHandler = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message || "Server error";

  if (err.name === "CastError") {
    status = 400;
    message = "Invalid id format";
  } else if (err.name === "ValidationError") {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(", ");
  } else if (err.code === 11000) {
    status = 409;
    message = "This value already exists";
  }

  if (status === 500) console.error(err);
  res.status(status).json({ message });
};
