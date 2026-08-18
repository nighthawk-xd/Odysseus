const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Cruise = sequelize.define('Cruise', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  cruiseLine: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  ship: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  destination: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  nights: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  basePrice: { // Represents the Adult Fare
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    get() {
      const rawValue = this.getDataValue('basePrice');
      return rawValue ? parseFloat(rawValue) : 0;
    }
  },
  departureDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  capacityLeft: {
    type: DataTypes.INTEGER,
    allowNull: false,
  }
}, {
  tableName: 'cruises',
  timestamps: true,
});

module.exports = Cruise;
