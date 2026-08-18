const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const GroupDiscountTier = sequelize.define('GroupDiscountTier', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  minPassengers: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  maxPassengers: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  discountPercentage: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
    get() {
      const raw = this.getDataValue('discountPercentage');
      return raw ? parseFloat(raw) : 0;
    }
  }
}, {
  tableName: 'group_discount_tiers',
  timestamps: false,
});

module.exports = GroupDiscountTier;
