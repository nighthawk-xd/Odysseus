const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Quote = sequelize.define('Quote', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  customerId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  cruiseId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  adultsCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  children: {
    type: DataTypes.TEXT,
    allowNull: false,
    get() {
      const val = this.getDataValue('children');
      return val ? JSON.parse(val) : [];
    },
    set(val) {
      this.setDataValue('children', JSON.stringify(val));
    }
  },
  optionalServices: {
    type: DataTypes.TEXT,
    allowNull: false,
    get() {
      const val = this.getDataValue('optionalServices');
      return val ? JSON.parse(val) : {};
    },
    set(val) {
      this.setDataValue('optionalServices', JSON.stringify(val));
    }
  },
  promoCode: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  bookingDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  frozenPriceBreakdown: {
    type: DataTypes.TEXT,
    allowNull: false,
    get() {
      const val = this.getDataValue('frozenPriceBreakdown');
      return val ? JSON.parse(val) : {};
    },
    set(val) {
      this.setDataValue('frozenPriceBreakdown', JSON.stringify(val));
    }
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: false,
  }
}, {
  tableName: 'quotes',
  timestamps: true,
});

module.exports = Quote;
