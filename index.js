// index.js — SimbaGuard server
require('dotenv').config({ override: true });
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

const { handleUSSD } = require('./src/ussd');
const { triggerSwapAlert, resolveSwapEvent } = require('./src/alerts');
const { buildVoiceAlert } = require('./src/at');
const { users, swapEvents } = require('./src/db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ─────────────────────────────────────────
// USSD endpoint (AT posts here on every session step)
// ─────────────────────────────────────────
app.post('/ussd', (req, res) => {
  const { sessionId, phoneNumber, networkCode, serviceCode, text } = req.body;

  console.log(`[USSD] Session: ${sessionId} | Phone: ${phoneNumber} | Input: "${text}"`);

  const response = handleUSSD({ sessionId, phoneNumber, networkCode, serviceCode, text });

  res.set('Content-Type', 'text/plain');
  res.send(response);
});

// ─────────────────────────────────────────
// Voice callback — AT posts here on call delivery
// ─────────────────────────────────────────
app.post('/voice/callback', (req, res) => {
  const { sessionId, callerNumber, destinationNumber } = req.body;
  const eventId = req.query.eventId;

  console.log(`[VOICE] Call connected — Event: ${eventId}`);

  res.set('Content-Type', 'application/xml');
  res.send(buildVoiceAlert(eventId));
});

// Voice response — victim pressed 1 (fraud) or 2 (legit)
app.post('/voice/response', (req, res) => {
  const { dtmfDigits, sessionId } = req.body;
  const eventId = req.query.eventId;

  console.log(`[VOICE] Response — Event: ${eventId} | Digit: ${dtmfDigits}`);

  const action = dtmfDigits === '1' ? 'fraud' : 'legitimate';
  resolveSwapEvent(eventId, action);

  const message = action === 'fraud'
    ? 'Fraud report received. We have flagged this swap. Please contact Safaricom and your bank immediately. Stay safe.'
    : 'Thank you for confirming. Your SIM swap has been marked as legitimate. Stay safe.';

  res.set('Content-Type', 'application/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="woman">${message}</Say>
</Response>`);
});

// ─────────────────────────────────────────
// Swap detection trigger endpoint
// POST /detect  { "phone": "+254712345678" }
// In production this would be called by a telco webhook or Insights API signal
// For the hackathon, this is your demo trigger button
// ─────────────────────────────────────────
app.post('/detect', async (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: 'phone is required' });

  try {
    const result = await triggerSwapAlert(phone, 'api_trigger');
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[DETECT] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Resolve an event (for testing)
app.post('/resolve', (req, res) => {
  const { eventId, action } = req.body;
  if (!eventId || !action) return res.status(400).json({ error: 'eventId and action required' });

  const event = resolveSwapEvent(eventId, action);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  res.json({ success: true, event });
});

// ─────────────────────────────────────────
// Dashboard API
// ─────────────────────────────────────────
app.get('/api/stats', (req, res) => {
  const events = Array.from(swapEvents.values());
  const registered = users.size;
  const total = events.length;
  const fraud = events.filter(e => e.status === 'fraud_confirmed').length;
  const active = events.filter(e => e.status === 'detected' || e.status === 'alerted').length;
  const legitimate = events.filter(e => e.status === 'legitimate').length;

  res.json({ registered, total, fraud, active, legitimate });
});

app.get('/api/events', (req, res) => {
  const events = Array.from(swapEvents.values())
    .sort((a, b) => new Date(b.detectedAt) - new Date(a.detectedAt))
    .slice(0, 50);
  res.json(events);
});

app.get('/api/users', (req, res) => {
  res.json(Array.from(users.values()));
});

// ─────────────────────────────────────────
// Seed some demo data for dashboard demo
// ─────────────────────────────────────────
function seedDemoData() {
  // Demo registered users
  const demoUsers = [
    { phone: '+254712000001', guardianPhone: '+254722000001', registeredAt: new Date(Date.now() - 86400000 * 3).toISOString() },
    { phone: '+254712000002', guardianPhone: '+254733000002', registeredAt: new Date(Date.now() - 86400000 * 2).toISOString() },
    { phone: '+254712000003', guardianPhone: '+254711000003', registeredAt: new Date(Date.now() - 86400000 * 1).toISOString() },
    { phone: '+254712000004', guardianPhone: '+254722000004', registeredAt: new Date(Date.now() - 3600000 * 5).toISOString() },
  ];
  demoUsers.forEach(u => users.set(u.phone, u));

  // Demo events
  const demoEvents = [
    { id: 'EVT-DEMO001', phone: '+254712000001', status: 'fraud_confirmed', type: 'SIM swap', detectedAt: new Date(Date.now() - 3600000 * 6).toISOString(), resolvedAt: new Date(Date.now() - 3600000 * 5.8).toISOString(), action: 'fraud', source: 'insights_api' },
    { id: 'EVT-DEMO002', phone: '+254712000002', status: 'legitimate', type: 'SIM swap', detectedAt: new Date(Date.now() - 3600000 * 4).toISOString(), resolvedAt: new Date(Date.now() - 3600000 * 3.9).toISOString(), action: 'legitimate', source: 'api_trigger' },
    { id: 'EVT-DEMO003', phone: '+254712000003', status: 'alerted', type: 'SIM swap', detectedAt: new Date(Date.now() - 3600000 * 2).toISOString(), resolvedAt: null, action: null, source: 'insights_api' },
    { id: 'EVT-DEMO004', phone: '+254712000001', status: 'fraud_confirmed', type: 'SIM swap', detectedAt: new Date(Date.now() - 3600000 * 1).toISOString(), resolvedAt: new Date(Date.now() - 3600000 * 0.9).toISOString(), action: 'fraud', source: 'ussd' },
    { id: 'EVT-DEMO005', phone: '+254712000004', status: 'alerted', type: 'Emergency block', detectedAt: new Date(Date.now() - 1800000).toISOString(), resolvedAt: null, action: null, source: 'ussd' },
  ];
  demoEvents.forEach(e => swapEvents.set(e.id, e));

  console.log('[DEMO] Seeded demo data — 4 users, 5 events');
}

seedDemoData();

app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════╗
║        SimbaGuard is running         ║
╠══════════════════════════════════════╣
║  Dashboard : http://localhost:${PORT}   ║
║  USSD URL  : POST /ussd             ║
║  Detect    : POST /detect           ║
║  Voice CB  : POST /voice/callback   ║
╚══════════════════════════════════════╝

Next steps:
1. Copy .env.example to .env and add your AT credentials
2. Run: npx ngrok http ${PORT}
3. Set your ngrok URL in AT dashboard for USSD + Voice callbacks
  `);
});
