const { db, DataTypes } = require("../../db");

const Issue = db.define(
  "issue",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: {
        notEmpty: true,
      },
      set(value) {
        this.setDataValue(
          "title",
          value == null ? value : String(value).trim().toLowerCase(),
        );
      },
    },
    description: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: {
        notEmpty: true,
      },
      set(value) {
        this.setDataValue(
          "description",
          value == null ? value : String(value).trim().toLowerCase(),
        );
      },
    },
    category: {
      type: DataTypes.STRING,
      allowNull: true,
      set(value) {
        this.setDataValue(
          "category",
          value == null ? value : String(value).trim().toLowerCase(),
        );
      },
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: "open",
      validate: {
        isIn: [["open", "in_progress", "closed"]],
      },
      set(value) {
        this.setDataValue(
          "status",
          value == null ? value : String(value).trim().toLowerCase(),
        );
      },
    },
    votes: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      validate: {
        min: 0,
      },
    },

    createdBy:{
        type: DataTypes.INTEGER,
        allowNull:true,
        references:{
          model:"users",
          key:"id"
        },
        onUpdate:"CASCADE",
        onDelete:"SET NULL"
    }
  },
  {
    timestamps: true,
  },
);

module.exports = { Issue };
