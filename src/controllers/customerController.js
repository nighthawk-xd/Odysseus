const { Customer } = require('../models');

async function getAllCustomers(req, res) {
  try {
    const customers = await Customer.findAll();
    return res.json(customers);
  } catch (error) {
    console.error('Error fetching customers:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

module.exports = {
  getAllCustomers,
};
