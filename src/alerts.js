// alerts.js — swap detection and multi-channel alert firing
const { v4: uuidv4 } = require('uuid');
const { users, swapEvents } = require('./db');
const { sendSwapAlert, makeVoiceCall } = require('./at');

// Called when a SIM swap signal is detected for a phone number
async function triggerSwapAlert(phone, source = 'api') {
  const normalizedPhone = normalizePhone(phone);
  const eventId = `EVT-${uuidv4().slice(0, 8).toUpperCase()}`;

  // Create event record
  const event = {
    id: eventId,
    phone: normalizedPhone,
    status: 'detected',
    detectedAt: new Date().toISOString(),
    resolvedAt: null,
    action: null,
    source,
  };
  swapEvents.set(eventId, event);

  console.log(`\n[ALERT] Swap detected for ${normalizedPhone} — Event: ${eventId}`);

  const user = users.get(normalizedPhone);
  const guardianPhone = user?.guardianPhone || null;

  // Fire all channels in parallel
  const results = await Promise.allSettled([
    sendSwapAlert(normalizedPhone, guardianPhone, eventId),
    makeVoiceCall(normalizedPhone, eventId),
  ]);

  results.forEach((r, i) => {
    const channel = ['SMS', 'VOICE'][i];
    if (r.status === 'rejected') {
      console.warn(`[ALERT] ${channel} failed: ${r.reason?.message}`);
    } else {
      console.log(`[ALERT] ${channel} delivered`);
    }
  });

  // Update event status
  event.status = 'alerted';
  swapEvents.set(eventId, event);

  return { eventId, phone: normalizedPhone, guardianNotified: !!guardianPhone };
}

// Called when victim responds (via voice keypress or USSD)
function resolveSwapEvent(eventId, action) {
  const event = swapEvents.get(eventId);
  if (!event) return null;

  event.status = action === 'fraud' ? 'fraud_confirmed' : 'legitimate';
  event.action = action;
  event.resolvedAt = new Date().toISOString();
  swapEvents.set(eventId, event);

  console.log(`[ALERT] Event ${eventId} resolved as: ${action}`);
  return event;
}

function normalizePhone(phone) {
  if (phone.startsWith('07')) return '+254' + phone.slice(1);
  if (phone.startsWith('7')) return '+254' + phone;
  return phone;
}

module.exports = { triggerSwapAlert, resolveSwapEvent };
