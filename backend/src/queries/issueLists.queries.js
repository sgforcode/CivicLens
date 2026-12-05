const { Op, Transaction, col, fn } = require("sequelize");
const { Issue, normalizeIssueText, standardCategories } = require("../models/issue_model");

const issueOrders = {
  newest: [["createdAt", "DESC"], ["id", "DESC"]],
  oldest: [["createdAt", "ASC"], ["id", "ASC"]],
  most_voted: [["votes", "DESC"], ["createdAt", "DESC"], ["id", "DESC"]],
};
const readSnapshot = { isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ };

function searchPattern(search) {
  return { [Op.iLike]: "%" + search.trim().replace(/[\\%_]/g, "\\$&") + "%" };
}

function categoryFilter(category) {
  const normalized = normalizeIssueText(category);
  const values = { [Op.in]: [...new Set([category, normalized])] };
  return normalized === "uncategorized" ? { [Op.or]: [null, values] } : values;
}

function pageOptions(query, defaultLimit) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? defaultLimit);
  return { page, limit, offset: (page - 1) * limit };
}

async function groupedTotals(model, group, totals, options) {
  const rows = await model.findAll({
    ...options,
    attributes: [group, [fn("COUNT", col(model.name + ".id")), "count"]],
    group: [col(model.name + "." + group)],
    raw: true,
  });
  for (const row of rows) {
    const count = Number(row.count);
    if (row[group] !== "all" && Object.hasOwn(totals, row[group])) totals[row[group]] = count;
    totals.all += count;
  }
  return totals;
}

function issueTotals(options) {
  return groupedTotals(Issue, "status", { all: 0, open: 0, in_progress: 0, closed: 0 }, options);
}

async function issueCategories(transaction) {
  const rows = await Issue.findAll({
    attributes: ["category"],
    where: { category: { [Op.ne]: null } },
    group: ["category"],
    raw: true,
    transaction,
  });
  return [...new Set([...standardCategories, ...rows.map(row => row.category)])].sort();
}

module.exports = {
  categoryFilter, groupedTotals, issueCategories, issueOrders, issueTotals, pageOptions, readSnapshot, searchPattern,
};
