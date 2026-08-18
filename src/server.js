const express = require('express');
const path = require('path');
const dotenv = require('dotenv');
const sequelize = require('./config/db');
const routes = require('./routes');
const uiRoutes = require('./routes/uiRoutes');
const { Cruise } = require('./models');
const seed = require('./seed/seed');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Static files (CSS) — must be served before page routes
app.use(express.static(path.join(__dirname, '../public')));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// View engine setup (EJS)
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// UI Routes (booking flow) - root
app.use('/', uiRoutes);

// API Routes
app.use('/api', routes);

// Health Check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date() });
});

// Start Database and Server
async function startServer() {
  try {
    // Connect and synchronize DB
    const isTest = process.env.NODE_ENV === 'test';
    
    // Sync models
    await sequelize.authenticate();
    console.log('Database connection established successfully.');

    await sequelize.sync();
    
    // Auto-seed if db has no cruises (convenience for development)
    if (!isTest) {
      const count = await Cruise.count();
      if (count === 0) {
        console.log('Cruises table empty. Running auto-seeding...');
        await seed();
      }
    }

    if (!isTest) {
      app.listen(PORT, () => {
        console.log(`Server is running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
      });
    }
  } catch (error) {
    console.error('Unable to connect to the database or start the server:', error);
    process.exit(1);
  }
}

startServer();

module.exports = app;
