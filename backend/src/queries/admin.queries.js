const { Op, col, fn } = require("sequelize");
const { db } = require("../../db");
const { User } = require("../models/auth_model");
const { Issue } = require("../models/issue_model");
const { saveIssueChanges } = require("./issueChanges.queries");
const {
  categoryFilter, groupedTotals, issueCategories, issueOrders, issueTotals, pageOptions, readSnapshot, searchPattern,
} = require("./issueLists.queries");

Issue.belongsTo(User, { as: "reporter", foreignKey: "createdBy" });

const issueAttributes = [
  "id", "title", "description", "category", "status", "votes", "createdBy", "createdAt", "updatedAt",
];
const reporterInclude = { association: "reporter", attributes: ["fullname"] };
const userAttributes = ["id", "fullname", "email", "role", "createdAt"];
const userOrders = {
  name_asc: [["fullname", "ASC"], ["id", "ASC"]],
  name_desc: [["fullname", "DESC"], ["id", "DESC"]],
  newest: [["createdAt", "DESC"], ["id", "DESC"]],
  oldest: [["createdAt", "ASC"], ["id", "ASC"]],
};

function projectIssue(model) {
  const { reporter, ...issue } = model.get({ plain: true });
  return { ...issue, reporterName: reporter?.fullname ?? null };
}

function getAdminIssues(query) {
  const scope = {};
  if (query.category) scope.category = categoryFilter(query.category);
  if (query.search) {
    const pattern = searchPattern(query.search);
    scope[Op.or] = [{ title: pattern }, { description: pattern }, { "$reporter.fullname$": pattern }];
  }
  const where = query.status ? { ...scope, status: query.status } : scope;
  const { page, limit, offset } = pageOptions(query, 5);
  return db.transaction(readSnapshot, async transaction => {
    const { count, rows } = await Issue.findAndCountAll({
      attributes: issueAttributes,
      include: [reporterInclude],
      where,
      order: issueOrders[query.sort ?? "newest"],
      limit,
      offset,
      transaction,
    });
    const summary = query.includeTotals === "false" ? {} : {
      totals: await issueTotals({ where: scope, include: [{ ...reporterInclude, attributes: [] }], transaction }),
    };
    const categories = await issueCategories(transaction);
    return { issues: rows.map(projectIssue), total: count, page, limit, ...summary, categories };
  });
}

async function getAdminIssue(id, transaction) {
  const issue = await Issue.findByPk(id, {
    attributes: issueAttributes,
    include: [reporterInclude],
    transaction,
  });
  return issue ? projectIssue(issue) : null;
}

function editAdminIssue(id, changes, expectedUpdatedAt) {
  return db.transaction(async transaction => {
    const current = await Issue.findByPk(id, {
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!current) return { missing: true };
    const currentTimestamp = current.updatedAt.getTime();
    if (expectedUpdatedAt && currentTimestamp !== new Date(expectedUpdatedAt).getTime()) {
      return { conflict: true };
    }
    const result = await saveIssueChanges(current, changes, transaction);
    if (result.invalidCategory) return result;
    return { issue: await getAdminIssue(id, transaction) };
  });
}

function getAdminUsers(query) {
  const scope = {};
  if (query.search) {
    const pattern = searchPattern(query.search);
    scope[Op.or] = [{ fullname: pattern }, { email: pattern }];
  }
  const where = query.role ? { ...scope, role: query.role } : scope;
  const { page, limit, offset } = pageOptions(query, 20);
  return db.transaction(readSnapshot, async transaction => {
    const { count, rows } = await User.findAndCountAll({
      attributes: userAttributes,
      where,
      order: userOrders[query.sort ?? "name_asc"],
      limit,
      offset,
      raw: true,
      transaction,
    });
    const reportCounts = await Issue.findAll({
      attributes: ["createdBy", [fn("COUNT", col("id")), "reportCount"]],
      where: { createdBy: rows.map(user => user.id) },
      group: ["createdBy"],
      raw: true,
      transaction,
    });
    const counts = new Map(reportCounts.map(row => [row.createdBy, Number(row.reportCount)]));
    const users = rows.map(user => ({ ...user, reportCount: counts.get(user.id) ?? 0 }));
    const summary = query.includeTotals === "false" ? {} : {
      totals: await groupedTotals(User, "role", { all: 0, viewer: 0, editor: 0, admin: 0 }, { where: scope, transaction }),
    };
    return { users, total: count, page, limit, ...summary };
  });
}

module.exports = { getAdminIssues, getAdminIssue, editAdminIssue, getAdminUsers };
