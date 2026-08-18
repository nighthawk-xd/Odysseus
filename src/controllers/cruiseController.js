const { Cruise } = require('../models');

async function getAllCruises(req, res) {
  try {
    const cruises = await Cruise.findAll();
    return res.json(cruises);
  } catch (error) {
    console.error('Error fetching cruises:', error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

module.exports = {
  getAllCruises,
};
