class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function notFound(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(error, req, res, next) {
  if (error.name === "ZodError") {
    return res.status(400).json({
      message: "Validation failed",
      errors: error.errors.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      }))
    });
  }

  const status = error.status || 500;
  const message = status === 500 ? "Internal server error" : error.message;
  if (status === 500) {
    console.error(error);
  }
  return res.status(status).json({ message, details: error.details });
}

module.exports = {
  ApiError,
  asyncHandler,
  errorHandler,
  notFound
};
