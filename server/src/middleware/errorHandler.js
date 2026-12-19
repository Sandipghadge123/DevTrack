export default function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({
      status: "error",
      message: "Request body contains invalid JSON",
    });
  }

  console.error(`API request failed (${error.name || "Error"})`);
  return res.status(500).json({
    status: "error",
    message: "Internal server error",
  });
}
