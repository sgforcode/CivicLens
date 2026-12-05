const { Op } = require("sequelize");
const { db } = require("../../db");
const { IssueActivity } = require("../models/issue_activity_model");
const { Issue } = require("../models/issue_model");
const {
  categoryFilter, issueCategories, issueOrders, issueTotals, pageOptions, readSnapshot, searchPattern,
} = require("./issueLists.queries");

function projectPublicIssue(issue, user) {
  const { id, title, description, category, status, votes, createdAt, updatedAt } = issue;
  const common = { id, title, description, category, status, votes, createdAt, updatedAt };
  return user ? { ...common, isOwner: issue.createdBy === user.id } : common;
}

async function listPublicIssues(query, user) {
  const scope = {};
  if (query.scope === "mine") scope.createdBy = user.id;
  if (query.category) scope.category = categoryFilter(query.category);
  if (query.search) {
    const pattern = searchPattern(query.search);
    scope[Op.or] = [{ title: pattern }, { description: pattern }];
  }
  const where = query.status ? { ...scope, status: query.status } : scope;
  const paginated = query.page !== undefined || query.limit !== undefined;
  const { page, limit, offset } = pageOptions(query, 5);
  return db.transaction(readSnapshot, async transaction => {
    const { count, rows } = await Issue.findAndCountAll({
      where,
      order: issueOrders[query.sort ?? "newest"],
      ...(paginated && { limit, offset }),
      transaction,
    });
    const summary = query.includeTotals === "false" ? {} : {
      totals: await issueTotals({ where: scope, transaction }),
    };
    const categories = await issueCategories(transaction);
    return {
      getAll: rows.map(issue => projectPublicIssue(issue, user)),
      total: count, page, limit: paginated ? limit : null, ...summary, categories,
    };
  });
}

function getPublicIssue(id, user) {
  return db.transaction(readSnapshot, async transaction => {
    const issue = await Issue.findByPk(id, { transaction });
    if (!issue) return null;
    const activity = await IssueActivity.findAll({
      attributes: ["id", "type", "createdAt", "fromStatus", "toStatus"],
      where: { issueId: id },
      order: [["createdAt", "DESC"], ["id", "DESC"]],
      raw: true,
      transaction,
    });
    return { issue: projectPublicIssue(issue, user), activity };
  });
}

module.exports = { getPublicIssue, listPublicIssues, projectPublicIssue };
