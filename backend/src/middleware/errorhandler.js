const { ForeignKeyConstraintError, UniqueConstraintError, ValidationError } = require("sequelize");

const errorHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof UniqueConstraintError) {
    res.status(409).json({ message: "A record with that value already exists" });
    return;
  }
  if (error instanceof ForeignKeyConstraintError) {
    res.status(409).json({ message: "A related record is no longer available" });
    return;
  }
  if (error instanceof ValidationError) {
    res.status(400).json({ message: "Invalid request data" });
    return;
  }
  if (error && typeof error === "object" && "status" in error) {
    if (error.status === 413) {
      res.status(413).json({ message: "Request body is too large" });
      return;
    }
    if (error.status === 415) {
      res.status(415).json({ message: "Unsupported request encoding" });
      return;
    }
    if (error.status === 400) {
      res.status(400).json({ message: "Malformed request" });
      return;
    }
  }

  console.error("Request failed", error instanceof Error ? error.name : "UnknownError");
  res.status(500).json({ message: "Internal server error" });
};

module.exports = errorHandler;
