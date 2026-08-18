const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const AgeBand = sequelize.define('AgeBand', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  minAge: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  maxAge: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  discountMultiplier: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
    get() {
      const raw = this.getDataValue('discountMultiplier');
      return raw ? parseFloat(raw) : 0;
    }
  }
}, {
  tableName: 'age_bands',
  timestamps: false,
});

module.exports = AgeBand;
