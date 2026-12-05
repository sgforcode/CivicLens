const { getAdminIssues, getAdminIssue, editAdminIssue, getAdminUsers } = require("../queries/admin.queries");

async function listIssues(req, res) {
  res.json(await getAdminIssues(req.query));
}

async function issueDetails(req, res) {
  const issue = await getAdminIssue(Number(req.params.id));
  if (!issue) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }
  res.json({ issue });
}

async function updateIssue(req, res) {
  const { expectedUpdatedAt, ...changes } = req.body;
  const result = await editAdminIssue(Number(req.params.id), changes, expectedUpdatedAt);
  if (result.missing) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }
  if (result.conflict) {
    res.status(409).json({ message: "Issue changed since it was loaded" });
    return;
  }
  if (result.invalidCategory) {
    res.status(400).json({ message: "Invalid or unsupported field: category" });
    return;
  }
  res.json({ issue: result.issue });
}

async function listUsers(req, res) {
  res.json(await getAdminUsers(req.query));
}

module.exports = { issueDetails, listIssues, listUsers, updateIssue };
