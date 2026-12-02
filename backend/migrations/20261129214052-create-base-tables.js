'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const options = { transaction };
      const id = { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true };
      const timestamp = { type: Sequelize.DATE, allowNull: false };

      await queryInterface.createTable('users', {
        id,
        fullname: { type: Sequelize.STRING(100), allowNull: false },
        email: { type: Sequelize.STRING(100), allowNull: false, unique: true },
        password: { type: Sequelize.STRING, allowNull: false },
        createdAt: timestamp,
        updatedAt: timestamp,
      }, options);

      await queryInterface.createTable('issues', {
        id,
        title: { type: Sequelize.STRING(50), allowNull: false },
        description: { type: Sequelize.STRING(100), allowNull: false },
        category: { type: Sequelize.STRING, allowNull: true },
        status: { type: Sequelize.STRING, allowNull: false, defaultValue: 'open' },
        votes: { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 },
        createdAt: timestamp,
        updatedAt: timestamp,
      }, options);
    });
  },
};
