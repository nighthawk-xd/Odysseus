const express = require('express');
const dotenv = require('dotenv');
const sequelize = require('./config/db');
const routes = require('./routes');
const { Cruise } = require('./models');
const seed = require('./seed/seed');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Main Router
app.use('/api', routes);

// Interactive Landing Page & API Console
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Cruise Booking System API Portal</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;700;800&family=Fira+Code:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-gradient: linear-gradient(135deg, #0b0f19 0%, #111827 50%, #1e1b4b 100%);
      --card-bg: rgba(17, 24, 39, 0.7);
      --border-color: rgba(255, 255, 255, 0.08);
      --text-main: #f3f4f6;
      --text-muted: #9ca3af;
      --accent-blue: #3b82f6;
      --accent-teal: #10b981;
      --accent-purple: #8b5cf6;
      --accent-orange: #f59e0b;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Outfit', sans-serif;
      background: var(--bg-gradient);
      color: var(--text-main);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 2rem;
      overflow-x: hidden;
    }

    header {
      text-align: center;
      margin-bottom: 3rem;
      max-width: 800px;
    }

    .ship-icon {
      font-size: 3.5rem;
      margin-bottom: 1rem;
      animation: float 4s ease-in-out infinite;
      display: inline-block;
    }

    @keyframes float {
      0% { transform: translateY(0px) rotate(0deg); }
      50% { transform: translateY(-8px) rotate(2deg); }
      100% { transform: translateY(0px) rotate(0deg); }
    }

    h1 {
      font-size: 3rem;
      font-weight: 800;
      letter-spacing: -0.05em;
      background: linear-gradient(to right, #60a5fa, #c084fc, #a78bfa);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 0.5rem;
    }

    p.subtitle {
      font-size: 1.15rem;
      color: var(--text-muted);
      font-weight: 300;
    }

    main {
      width: 100%;
      max-width: 900px;
      display: flex;
      flex-direction: column;
      gap: 2rem;
    }

    .card {
      background: var(--card-bg);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid var(--border-color);
      border-radius: 16px;
      padding: 1.5rem;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
      transition: all 0.3s ease;
    }

    .card:hover {
      transform: translateY(-2px);
      border-color: rgba(255, 255, 255, 0.15);
      box-shadow: 0 15px 35px rgba(59, 130, 246, 0.1);
    }

    h2 {
      font-size: 1.5rem;
      font-weight: 600;
      margin-bottom: 1rem;
      border-bottom: 1px solid var(--border-color);
      padding-bottom: 0.5rem;
      color: #93c5fd;
    }

    .endpoint-list {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .endpoint {
      border: 1px solid var(--border-color);
      border-radius: 12px;
      overflow: hidden;
      background: rgba(255, 255, 255, 0.02);
    }

    .endpoint-header {
      padding: 1rem;
      display: flex;
      align-items: center;
      gap: 1rem;
      cursor: pointer;
      user-select: none;
      background: rgba(255, 255, 255, 0.01);
    }

    .endpoint-header:hover {
      background: rgba(255, 255, 255, 0.04);
    }

    .badge {
      font-family: 'Fira Code', monospace;
      font-size: 0.85rem;
      font-weight: 700;
      padding: 0.3rem 0.6rem;
      border-radius: 6px;
      text-transform: uppercase;
    }

    .badge.get {
      background: rgba(16, 185, 129, 0.15);
      color: var(--accent-teal);
      border: 1px solid rgba(16, 185, 129, 0.3);
    }

    .badge.post {
      background: rgba(59, 130, 246, 0.15);
      color: var(--accent-blue);
      border: 1px solid rgba(59, 130, 246, 0.3);
    }

    .path {
      font-family: 'Fira Code', monospace;
      font-size: 1rem;
      font-weight: 500;
      color: #e2e8f0;
      flex-grow: 1;
    }

    .description {
      color: var(--text-muted);
      font-size: 0.95rem;
    }

    .endpoint-body {
      padding: 1.25rem;
      border-top: 1px solid var(--border-color);
      background: rgba(0, 0, 0, 0.2);
    }

    .section-title {
      font-size: 0.85rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      margin-bottom: 0.5rem;
    }

    pre {
      font-family: 'Fira Code', monospace;
      font-size: 0.9rem;
      background: #070a13;
      padding: 1rem;
      border-radius: 8px;
      overflow-x: auto;
      border: 1px solid rgba(255, 255, 255, 0.05);
      color: #a7f3d0;
      margin-bottom: 1rem;
    }

    .btn-link {
      display: inline-block;
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--accent-blue);
      text-decoration: none;
      background: rgba(59, 130, 246, 0.08);
      padding: 0.4rem 1rem;
      border-radius: 6px;
      border: 1px solid rgba(59, 130, 246, 0.2);
      transition: all 0.2s;
    }

    .btn-link:hover {
      background: rgba(59, 130, 246, 0.16);
      color: #60a5fa;
      border-color: rgba(59, 130, 246, 0.4);
    }

    footer {
      margin-top: 4rem;
      color: var(--text-muted);
      font-size: 0.85rem;
      text-align: center;
      padding-bottom: 2rem;
    }
  </style>
</head>
<body>
  <header>
    <div class="ship-icon">🚢</div>
    <h1>Cruise Booking Engine Portal</h1>
    <p class="subtitle">API Documentation Console & Dynamic Pricing System</p>
  </header>

  <main>
    <section class="card">
      <h2>Endpoints Overview</h2>
      <div class="endpoint-list">
        
        <!-- GET /api/cruises -->
        <div class="endpoint">
          <div class="endpoint-header" onclick="toggleDetails('get-cruises')">
            <span class="badge get">GET</span>
            <span class="path">/api/cruises</span>
            <span class="description">Lists all seeded and custom cruises</span>
          </div>
          <div class="endpoint-body" id="get-cruises">
            <div class="section-title">Action</div>
            <p style="margin-bottom: 1rem; font-size: 0.95rem;">Returns a complete array of available cruise trips, their destinations, durations, and base prices.</p>
            <a href="/api/cruises" target="_blank" class="btn-link">Send GET Request ↗</a>
          </div>
        </div>

        <!-- GET /api/customers -->
        <div class="endpoint">
          <div class="endpoint-header" onclick="toggleDetails('get-customers')">
            <span class="badge get">GET</span>
            <span class="path">/api/customers</span>
            <span class="description">Lists registered customers & tiers</span>
          </div>
          <div class="endpoint-body" id="get-customers">
            <div class="section-title">Action</div>
            <p style="margin-bottom: 1rem; font-size: 0.95rem;">Returns customers used for booking tests, showing loyalty tiers ('Platinum', 'Gold', 'Silver', 'Bronze', 'None').</p>
            <a href="/api/customers" target="_blank" class="btn-link">Send GET Request ↗</a>
          </div>
        </div>

        <!-- POST /api/bookings/quote -->
        <div class="endpoint">
          <div class="endpoint-header" onclick="toggleDetails('post-quote')">
            <span class="badge post">POST</span>
            <span class="path">/api/bookings/quote</span>
            <span class="description">Simulates dynamic price breakdown (Dry Run)</span>
          </div>
          <div class="endpoint-body" id="post-quote" style="display: none;">
            <div class="section-title">JSON Request Body Schema</div>
            <pre>{
  "customerId": 1,
  "cruiseId": 1,
  "adultsCount": 2,
  "children": [
    { "age": 4 },
    { "age": 10 }
  ],
  "optionalServices": {
    "insurance": true,
    "excursion": false,
    "wifi": true
  },
  "promoCode": "SUMMER10",  // Optional
  "bookingDate": "2026-09-01" // Optional
}</pre>
            <div class="section-title">Action</div>
            <p style="font-size: 0.95rem;">Returns a full price calculation breakdown (including per-passenger age-adjusted fares, group discount, optional services, and promo deductions) without writing database rows.</p>
          </div>
        </div>

        <!-- POST /api/bookings -->
        <div class="endpoint">
          <div class="endpoint-header" onclick="toggleDetails('post-booking')">
            <span class="badge post">POST</span>
            <span class="path">/api/bookings</span>
            <span class="description">Places a confirmed order (Transaction)</span>
          </div>
          <div class="endpoint-body" id="post-booking" style="display: none;">
            <div class="section-title">JSON Request Body Schema</div>
            <pre>{
  "quoteId": 1, // Optional: if provided, locks the price to prevent changes (Req 9)
  
  // Or provide parameters directly (will calculate and commit on-the-fly):
  "customerId": 1,
  "cruiseId": 1,
  "adultsCount": 2,
  "children": [
    { "age": 4 },
    { "age": 10 }
  ],
  "optionalServices": {
    "insurance": true,
    "excursion": false,
    "wifi": true
  },
  "promoCode": "SUMMER10",
  "bookingDate": "2026-09-01"
}</pre>
            <div class="section-title">Action</div>
            <p style="font-size: 0.95rem;">Creates the order inside a database transaction, checks and redeems the promo code, increments usesCount on the promo code, logs a PromoRedemption record, and freezes the calculated price breakdown inside the order.</p>
          </div>
        </div>

        <!-- GET /api/bookings/:id -->
        <div class="endpoint">
          <div class="endpoint-header" onclick="toggleDetails('get-booking-id')">
            <span class="badge get">GET</span>
            <span class="path">/api/bookings/:id</span>
            <span class="description">Retrieves booking with frozen price breakdown</span>
          </div>
          <div class="endpoint-body" id="get-booking-id" style="display: none;">
            <div class="section-title">Action</div>
            <p style="font-size: 0.95rem;">Fetches a placed booking order by its ID, complete with populated customer/cruise names, and the final frozen breakdown saved at booking time.</p>
          </div>
        </div>

        <!-- GET /health -->
        <div class="endpoint">
          <div class="endpoint-header" onclick="toggleDetails('get-health')">
            <span class="badge get">GET</span>
            <span class="path">/health</span>
            <span class="description">Health & Database Connection status</span>
          </div>
          <div class="endpoint-body" id="get-health" style="display: none;">
            <a href="/health" target="_blank" class="btn-link">Check Health status ↗</a>
          </div>
        </div>

      </div>
    </section>
  </main>

  <footer>
    <p>Cruise Booking & Dynamic Pricing System Engine &copy; 2026</p>
  </footer>

  <script>
    function toggleDetails(id) {
      const el = document.getElementById(id);
      if (el.style.display === 'none' || !el.style.display) {
        el.style.display = 'block';
      } else {
        el.style.display = 'none';
      }
    }
  </script>
</body>
</html>
  `);
});

// Base Health Check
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
