/*Create Issue Routes

Routes to implement:
 GET /issues  
- GET /issues/:id  
- POST /issues  
- PUT /issues/:id  
- DELETE /issues/:id  
 */

const express = require("express");
const router = express.Router();
const issueValidation = require("../middleware/issueValidation");
const { validateSession } = require("../middleware/validate")
const requireRole =require("../middleware/requireRole")
const {
  getAllissues,
  getIssueById,
  createIssue,
  updateIssue,
  deleteIssue,
} = require("../controllers/issues.controller");



//- GET /issues
router.get("/issues", getAllissues);

//- POST /issues
router.post("/issues",validateSession,requireRole("editor", "admin"),  createIssue);

//- PUT /issues/:id
router.put("/issues/:id",validateSession,requireRole("editor", "admin"),  updateIssue);

//- DELETE /issues/:id
router.delete("/issues/:id",validateSession,requireRole("editor", "admin"),  deleteIssue);

//- GET /issues/:id
router.get("/issues/:id", getIssueById);

module.exports = router;
