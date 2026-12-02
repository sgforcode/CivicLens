'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const options = { transaction };
      await queryInterface.sequelize.query('LOCK TABLE issues IN ACCESS EXCLUSIVE MODE', options);
      await queryInterface.bulkUpdate('issues', { votes: 0 }, { votes: null }, options);
      await queryInterface.changeColumn('issues', 'votes', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      }, options);
    });
  },
};
