const { db, DataTypes } = require("../../db");

const statuses = ["open", "in_progress", "closed"];
const standardCategories = Object.freeze(["lighting", "park", "public property", "roads", "traffic signals", "uncategorized", "other"]);

function normalizeIssueText(value) {
  return value.trim().toLowerCase();
}

function isStandardCategory(value) {
  return value === null || standardCategories.includes(normalizeIssueText(value));
}

const Issue = db.define("issue", {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  title: {
    type: DataTypes.STRING(50),
    allowNull: false,
    validate: { notEmpty: true },
    set(value) { this.setDataValue('title', value.trim()); },
  },
  description: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: { notEmpty: true },
    set(value) { this.setDataValue('description', value.trim()); },
  },
  category: {
    type: DataTypes.STRING,
    allowNull: true,
    set(value) { this.setDataValue('category', value === null ? null : normalizeIssueText(value)); },
  },
  status: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'open',
    validate: { isIn: [[...statuses]] },
  },
  votes: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    validate: { min: 0 },
  },
  createdBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
  },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, { tableName: "issues" });

module.exports = { Issue, statuses, normalizeIssueText, standardCategories, isStandardCategory };
