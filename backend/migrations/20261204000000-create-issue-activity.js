"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.createTable("issue_activity", {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        issueId: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: "issues", key: "id" },
          onDelete: "CASCADE",
          onUpdate: "CASCADE",
        },
        type: { type: Sequelize.STRING, allowNull: false },
        fromStatus: { type: Sequelize.STRING },
        toStatus: { type: Sequelize.STRING },
        createdAt: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });
      await queryInterface.addIndex("issue_activity", ["issueId", "createdAt", "id"], { transaction });
      await queryInterface.sequelize.query(
        'INSERT INTO issue_activity ("issueId", type, "createdAt") SELECT id, \'created\', "createdAt" FROM issues',
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("issue_activity");
  },
};
