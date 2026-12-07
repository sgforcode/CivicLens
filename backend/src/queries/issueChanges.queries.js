const { db, Sequelize } = require("../../db");
const { IssueActivity } = require("../models/issue_activity_model");
const { Issue, isStandardCategory } = require("../models/issue_model");

const detailFields = ["title", "description", "category"];

async function createIssueWithActivity(values) {
  return db.transaction(async transaction => {
    const issue = await Issue.create(values, { transaction });
    await IssueActivity.create({
      issueId: issue.id, type: "created", createdAt: issue.createdAt,
    }, { transaction });
    return issue;
  });
}

async function saveIssueChanges(issue, changes, transaction) {
  const { category, ...remainingChanges } = changes;
  if (category !== undefined && category !== issue.category && !isStandardCategory(category)) {
    return { invalidCategory: true };
  }
  const previousStatus = issue.status;
  issue.set(remainingChanges);
  if (category !== undefined && category !== issue.category) issue.set("category", category);
  const detailsChanged = detailFields.some(field => issue.changed(field));
  const statusChanged = issue.changed("status");
  if (!detailsChanged && !statusChanged) return { issue };

  // Keep the version monotonic for consecutive saves within one millisecond.
  const updatedAt = new Date(Math.max(Date.now(), issue.updatedAt.getTime() + 1));
  const changesToSave = Object.fromEntries(issue.changed().map(field => [field, issue.get(field)]));
  const [, [savedIssue]] = await Issue.update({ ...changesToSave, updatedAt }, {
    where: { id: issue.id }, silent: true, returning: true, transaction,
  });
  const events = [];
  if (detailsChanged) events.push({ issueId: issue.id, type: "details_updated", createdAt: updatedAt });
  if (statusChanged) {
    events.push({
      issueId: issue.id, type: "status_changed", createdAt: updatedAt, fromStatus: previousStatus, toStatus: issue.status,
    });
  }
  await IssueActivity.bulkCreate(events, { transaction });
  return { issue: savedIssue };
}

function editIssueWithActivity(id, changes, owner) {
  return db.transaction(async transaction => {
    const issue = await Issue.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
    if (!issue) return { missing: true };
    if (owner && issue.createdBy !== owner.id) return { forbidden: true };
    return saveIssueChanges(issue, changes, transaction);
  });
}

async function incrementIssueVotes(id) {
  return db.transaction(async transaction => {
    // Use the same row lock as moderation so checking status and voting are serialized.
    const issue = await Issue.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
    if (!issue) return { missing: true };
    if (issue.status === "closed") return { closed: true };

    const [, [updated]] = await Issue.update({
      votes: Sequelize.literal('"votes" + 1'),
      updatedAt: Sequelize.literal(
        "GREATEST(date_trunc('milliseconds', \"updatedAt\") + INTERVAL '1 millisecond', date_trunc('milliseconds', clock_timestamp()))",
      ),
    }, { where: { id }, silent: true, returning: true, transaction });
    return { issue: updated };
  });
}

module.exports = { createIssueWithActivity, editIssueWithActivity, incrementIssueVotes, saveIssueChanges };
