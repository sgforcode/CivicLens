const { Issue, standardCategories } = require("../models/issue_model");
const { createIssueWithActivity, editIssueWithActivity, incrementIssueVotes } = require("../queries/issueChanges.queries");
const { getPublicIssue, listPublicIssues, projectPublicIssue } = require("../queries/publicIssues.queries");

const getAllissues = async (req, res) => {
  const results = await listPublicIssues(req.query, req.user);
  res.json({ message: "All issues", ...results });
};

const getIssueCategories = (_req, res) => res.json({ categories: standardCategories });

const getIssueById = async (req, res) => {
  const id = Number(req.params.id);
  const result = await getPublicIssue(id, req.user);
  if (!result) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }

  res.json({ message: `Issue ${id} found`, ...result });
};

const createIssue = async (req, res) => {
  const { title, description, category } = req.body;
  const newIssue = await createIssueWithActivity({
    title,
    description,
    category: category ?? null,
    createdBy: req.user.id,
    status: "open",
    votes: 0,
  });

  res.status(201).json({ Message: "Issue creation successfull", newIssue: projectPublicIssue(newIssue, req.user) });
};

const updateIssue = async (req, res) => {
  const id = Number(req.params.id);
  const result = await editIssueWithActivity(id, req.body, req.user);
  if (result.missing) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }
  if (result.forbidden) {
    res.status(403).json({ message: "Forbidden" });
    return;
  }

  if (result.invalidCategory) {
    res.status(400).json({ message: "Invalid or unsupported field: category" });
    return;
  }
  res.json({
    message: `Issue ${id} updated successfully`,
    foundIssue: projectPublicIssue(result.issue, req.user),
  });
};

const voteForIssue = async (req, res) => {
  const { issue, missing, closed } = await incrementIssueVotes(Number(req.params.id));
  if (missing) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }
  if (closed) {
    res.status(409).json({ message: "Voting is closed for resolved issues." });
    return;
  }

  res.json({ message: "Vote recorded", issue: projectPublicIssue(issue) });
};

const updateIssueStatus = async (req, res) => {
  const result = await editIssueWithActivity(Number(req.params.id), req.body);
  if (result.missing) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }

  res.json({ message: "Issue status updated", issue: projectPublicIssue(result.issue) });
};

const deleteIssue = async (req, res) => {
  const deleteCount = await Issue.findByPk(Number(req.params.id));
  if (!deleteCount) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }

  const user = req.user;
  if (user.role !== "admin" && deleteCount.createdBy !== user.id) {
    res.status(403).json({ message: "Forbidden" });
    return;
  }

  const where = user.role === "admin"
    ? { id: deleteCount.id }
    : { id: deleteCount.id, createdBy: user.id };
  const deleted = await Issue.destroy({ where });
  if (!deleted) {
    res.status(409).json({ message: "Issue changed during this request" });
    return;
  }
  res.json({
    message: `Issue ${deleteCount.id} deleted successfully`,
    deleteCount: projectPublicIssue(deleteCount, req.user),
  });
};

module.exports = {
  getAllissues,
  getIssueById,
  getIssueCategories,
  createIssue,
  updateIssue,
  voteForIssue,
  updateIssueStatus,
  deleteIssue,
};
