const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const GlobalSetting = sequelize.define('GlobalSetting', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  key: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  value: {
    type: DataTypes.STRING,
    allowNull: false,
  }
}, {
  tableName: 'global_settings',
  timestamps: false,
});

module.exports = GlobalSetting;
