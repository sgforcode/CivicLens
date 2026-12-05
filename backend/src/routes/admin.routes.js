const { Router } = require("express");
const { issueDetails, listIssues, listUsers, updateIssue } = require("../controllers/admin.controller");
const requireRole = require("../middleware/requireRole");
const { validateSession } = require("../middleware/validate");
const {
  rejectQuery, validateAdminIssueEdit, validateAdminIssueList, validateAdminUserList, validateId, validateNoFields,
} = require("../middleware/validation");

const router = Router();

router.use("/admin", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
}, validateSession, requireRole("admin"));

router.get("/admin/issues", validateAdminIssueList, validateNoFields, listIssues);
router.get("/admin/issues/:id", validateId, rejectQuery, validateNoFields, issueDetails);
router.put("/admin/issues/:id", validateId, rejectQuery, validateAdminIssueEdit, updateIssue);
router.get("/admin/users", validateAdminUserList, validateNoFields, listUsers);

module.exports = router;
