const { db, DataTypes } = require("../../db");

const User = db.define("user", {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  fullname: { type: DataTypes.STRING(100), allowNull: false },
  email: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  password: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM('viewer', 'editor', 'admin'), allowNull: false, defaultValue: 'viewer' },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
}, { tableName: "users" });

module.exports = { User };
