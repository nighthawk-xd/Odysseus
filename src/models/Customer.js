const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Customer = sequelize.define('Customer', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  firstName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  lastName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true,
    },
  },
  loyaltyTier: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'None',
    validate: {
      isIn: [['None', 'Bronze', 'Silver', 'Gold', 'Platinum']],
    },
  },
}, {
  tableName: 'customers',
  timestamps: true,
});

module.exports = Customer;
