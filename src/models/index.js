const sequelize = require('../config/db');
const Cruise = require('./Cruise');
const Customer = require('./Customer');
const Order = require('./Order');
const PromoCode = require('./PromoCode');
const PromoRedemption = require('./PromoRedemption');
const AgeBand = require('./AgeBand');
const GroupDiscountTier = require('./GroupDiscountTier');
const OptionalServiceConfig = require('./OptionalServiceConfig');
const GlobalSetting = require('./GlobalSetting');
const Quote = require('./Quote');

// Define Relationships

// Customer <-> Order
Customer.hasMany(Order, { foreignKey: 'customerId', as: 'orders' });
Order.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer' });

// Cruise <-> Order
Cruise.hasMany(Order, { foreignKey: 'cruiseId', as: 'orders' });
Order.belongsTo(Cruise, { foreignKey: 'cruiseId', as: 'cruise' });

// PromoCode <-> PromoRedemption
PromoCode.hasMany(PromoRedemption, { foreignKey: 'promoCodeId', as: 'redemptions' });
PromoRedemption.belongsTo(PromoCode, { foreignKey: 'promoCodeId', as: 'promoCode' });

// Customer <-> PromoRedemption
Customer.hasMany(PromoRedemption, { foreignKey: 'customerId', as: 'redemptions' });
PromoRedemption.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer' });

// Order <-> PromoRedemption
Order.hasOne(PromoRedemption, { foreignKey: 'orderId', as: 'redemption' });
PromoRedemption.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });

// Customer <-> Quote
Customer.hasMany(Quote, { foreignKey: 'customerId', as: 'quotes' });
Quote.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer' });

// Cruise <-> Quote
Cruise.hasMany(Quote, { foreignKey: 'cruiseId', as: 'quotes' });
Quote.belongsTo(Cruise, { foreignKey: 'cruiseId', as: 'cruise' });

module.exports = {
  sequelize,
  Cruise,
  Customer,
  Order,
  PromoCode,
  PromoRedemption,
  AgeBand,
  GroupDiscountTier,
  OptionalServiceConfig,
  GlobalSetting,
  Quote,
};
