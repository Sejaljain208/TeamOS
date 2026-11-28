// Wraps an async controller. If anything inside fails (a throw or a
// rejected promise), the error is passed straight to the errorHandler middleware.
// This way no controller needs its own try/catch.
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
