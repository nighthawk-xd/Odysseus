const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const OptionalServiceConfig = sequelize.define('OptionalServiceConfig', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  price: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    get() {
      const raw = this.getDataValue('price');
      return raw ? parseFloat(raw) : 0;
    }
  },
  billingType: {
    type: DataTypes.STRING,
    allowNull: false, // 'flat' | 'per_night'
    validate: {
      isIn: [['flat', 'per_night']],
    }
  }
}, {
  tableName: 'optional_service_configs',
  timestamps: false,
});

module.exports = OptionalServiceConfig;
