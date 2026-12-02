'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.addColumn("users", "role" ,{
      type:Sequelize.ENUM(
        "viewer",
        "editor",
        "admin"
      ),
      allowNull:false,
      defaultValue:"viewer"
    })
  },

  // async down (queryInterface, Sequelize) {
  //   /**
  //    * Add reverting commands here.
  //    *
  //    * Example:
  //    * await queryInterface.dropTable('users');
  //    */
  // }
};
