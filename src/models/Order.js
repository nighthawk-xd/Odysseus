const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Order = sequelize.define('Order', {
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
    defaultValue: 1,
  },
  children: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: '[]',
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
    defaultValue: '{}',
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
  totalPrice: {
    type: DataTypes.DECIMAL(10, 2),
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
  status: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'confirmed',
    validate: {
      isIn: [['pending', 'confirmed', 'cancelled']],
    },
  },
}, {
  tableName: 'orders',
  timestamps: true,
});

module.exports = Order;
