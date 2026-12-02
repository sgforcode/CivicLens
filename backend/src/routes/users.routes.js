const { Router } = require("express");
const { deleteUser } = require("../controllers/users.controller");
const requireRole = require("../middleware/requireRole");
const { validateSession } = require("../middleware/validate");
const { rejectQuery, validateId, validateNoFields } = require("../middleware/validation");

const router = Router();

router.delete("/users/:id", validateSession, requireRole("admin"), validateId, rejectQuery, validateNoFields, deleteUser);

module.exports = router;
