const { db, DataTypes } = require("../../db");

const IssueActivity = db.define("issueActivity", {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  issueId: { type: DataTypes.INTEGER, allowNull: false },
  type: { type: DataTypes.STRING, allowNull: false },
  fromStatus: DataTypes.STRING,
  toStatus: DataTypes.STRING,
  createdAt: { type: DataTypes.DATE, allowNull: false },
}, { tableName: "issue_activity", updatedAt: false });

module.exports = { IssueActivity };
