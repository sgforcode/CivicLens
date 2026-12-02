const { Sequelize, DataTypes } = require("sequelize");

const environments = require("./config/config");
const environment = process.env.NODE_ENV || 'development';
if (!Object.hasOwn(environments, environment)) {
  throw new Error('Unsupported database environment');
}
const db = new Sequelize(environments[environment]);

module.exports = { db, Sequelize, DataTypes };
