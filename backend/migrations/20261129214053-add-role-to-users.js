'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const options = { transaction };
      const users = await queryInterface.describeTable('users', options);
      if (users.role) return;

      await queryInterface.addColumn('users', 'role', {
        type: Sequelize.ENUM('viewer', 'editor', 'admin'),
        allowNull: false,
        defaultValue: 'viewer',
      }, options);
    });
  },
};
