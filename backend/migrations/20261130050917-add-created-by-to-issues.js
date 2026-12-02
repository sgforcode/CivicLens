'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const options = { transaction };
      const issues = await queryInterface.describeTable('issues', options);
      if (issues.createdBy) return;

      await queryInterface.addColumn('issues', 'createdBy', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      }, options);
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('issues', 'createdBy');
  },
};
