const { Issue, normalizeIssueText } = require("../models/issue_model");

const getAllissues = async (req, res) => {
  const where = {};
  if (typeof req.query.category === "string") {
    where.category = normalizeIssueText(req.query.category);
  }
  if (typeof req.query.status === "string") {
    where.status = req.query.status;
  }
  const getAll = await Issue.findAll({ where });
  res.json({ message: "All issues", getAll });
};

const getIssueById = async (req, res) => {
  const issue = await Issue.findByPk(Number(req.params.id));
  if (!issue) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }

  res.json({ message: `Issue ${issue.id} found`, issue });
};

const createIssue = async (req, res) => {
  const { title, description, category } = req.body;
  const newIssue = await Issue.create({
    title,
    description,
    category: category ?? null,
    createdBy: req.user.id,
    status: "open",
    votes: 0,
  });

  res.status(201).json({ Message: "Issue creation successfull", newIssue });
};

const updateIssue = async (req, res) => {
  const foundIssue = await Issue.findByPk(Number(req.params.id));
  if (!foundIssue) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }
  if (foundIssue.createdBy !== req.user.id) {
    res.status(403).json({ message: "Forbidden" });
    return;
  }

  const { title, description, category } = req.body;
  const [updated, issues] = await Issue.update(
    { title, description, category },
    { where: { id: foundIssue.id, createdBy: req.user.id }, returning: true },
  );
  if (!updated) {
    res.status(409).json({ message: "Issue changed during this request" });
    return;
  }
  res.json({ message: `Issue ${foundIssue.id} updated successfully`, foundIssue: issues[0] });
};

const voteForIssue = async (req, res) => {
  const options = {
    by: 1,
    where: { id: Number(req.params.id) },
    returning: true,
  };
  const [rows] = await Issue.increment("votes", options);
  // Sequelize v6 returns PostgreSQL's updated rows and affected count as an inner tuple.
  const [issues] = rows;
  const issue = issues[0];
  if (!issue) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }

  res.json({ message: "Vote recorded", issue });
};

const updateIssueStatus = async (req, res) => {
  const [updated, [issue]] = await Issue.update(
    { status: req.body.status },
    { where: { id: Number(req.params.id) }, returning: true },
  );
  if (!updated) {
    res.status(404).json({ message: "Issue not found" });
    return;
  }

  res.json({ message: "Issue status updated", issue });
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
  res.json({ message: `Issue ${deleteCount.id} deleted successfully`, deleteCount });
};

module.exports = {
  getAllissues,
  getIssueById,
  createIssue,
  updateIssue,
  voteForIssue,
  updateIssueStatus,
  deleteIssue,
};
