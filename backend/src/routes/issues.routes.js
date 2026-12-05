const { Router } = require("express");
const {
  createIssue, deleteIssue, getAllissues, getIssueById, getIssueCategories, updateIssue, updateIssueStatus, voteForIssue,
} = require("../controllers/issues.controller");
const requireRole = require("../middleware/requireRole");
const { optionallyValidateSession, validateSession } = require("../middleware/validate");
const {
  rejectQuery, validateId, validateIssueCreate, validateIssueEdit, validateIssueFilters, validateNoFields, validateStatus,
} = require("../middleware/validation");

const router = Router();
const editorOrAdmin = requireRole("editor", "admin");

router.get("/issue-categories", rejectQuery, validateNoFields, getIssueCategories);
router.get("/issues", validateIssueFilters, optionallyValidateSession, getAllissues);
router.get("/issues/:id", validateId, rejectQuery, optionallyValidateSession, getIssueById);
router.post("/issues/:id/vote", validateId, rejectQuery, validateNoFields, voteForIssue);
router.post("/issues", validateSession, editorOrAdmin, rejectQuery, validateIssueCreate, createIssue);
router.put("/issues/:id", validateSession, editorOrAdmin, validateId, rejectQuery, validateIssueEdit, updateIssue);
router.patch("/issues/:id/status", validateSession, requireRole("admin"), validateId, rejectQuery, validateStatus, updateIssueStatus);
router.delete("/issues/:id", validateSession, editorOrAdmin, validateId, rejectQuery, validateNoFields, deleteIssue);

module.exports = router;
