const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const PromoCode = sequelize.define('PromoCode', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  code: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    set(val) {
      this.setDataValue('code', val.toUpperCase());
    }
  },
  discountType: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      isIn: [['percentage', 'flat']],
    },
  },
  discountValue: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    get() {
      const rawValue = this.getDataValue('discountValue');
      return rawValue ? parseFloat(rawValue) : 0;
    }
  },
  expirationDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  maxUses: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 100,
  },
  usesCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  minSpend: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
    get() {
      const rawValue = this.getDataValue('minSpend');
      return rawValue ? parseFloat(rawValue) : 0;
    }
  },
  maxUsesPerCustomer: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1,
  },
}, {
  tableName: 'promo_codes',
  timestamps: true,
});

module.exports = PromoCode;
