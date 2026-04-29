// db.js — in-memory store (swap to SQLite/Postgres for production)

const users = new Map();       // phone -> { phone, guardianPhone, registeredAt }
const swapEvents = new Map();  // eventId -> { id, phone, status, detectedAt, resolvedAt, action }

module.exports = { users, swapEvents };
