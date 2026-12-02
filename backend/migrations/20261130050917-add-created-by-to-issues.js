'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
   await queryInterface.addColumn("issues", "createdBy",{
    type: Sequelize.INTEGER,
    allowNull:true,
    references:{
      model:"users",
      key:"id"
    },
    onUpdate:"CASCADE",
    onDelete:"SET NULL"

  })

  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn("issues","createdBy")
  }
};
