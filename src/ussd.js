// ussd.js — handles all USSD session logic
const { users, swapEvents } = require('./db');

/*
  USSD menu tree:
  CON = continue session (show menu)
  END = close session (final message)

  Level 0 (initial):
    1. Register / update guardian
    2. Check my protection status
    3. Report SIM swap fraud
    4. Block a swap (emergency)

  Level 1.1: Enter guardian phone number
  Level 1.2: Confirm guardian number
*/

function handleUSSD({ sessionId, phoneNumber, networkCode, serviceCode, text }) {
  const input = text.trim();
  const parts = input.split('*');
  const level = parts.filter(Boolean).length;
  const last = parts[parts.length - 1];

  const user = users.get(phoneNumber);

  // ── Root menu ──
  if (input === '') {
    return `CON Welcome to SimbaGuard
Your SIM swap protection service.

1. Register / update guardian
2. My protection status
3. Report fraud now
4. Emergency: block my SIM swap`;
  }

  // ── Option 1: Register guardian ──
  if (parts[0] === '1') {
    if (level === 1) {
      return `CON Enter your guardian's phone number
(someone you trust, e.g. +254712345678):`;
    }
    if (level === 2) {
      const guardian = last.replace(/\s/g, '');
      return `CON Confirm guardian number: ${guardian}

1. Yes, save it
2. No, re-enter`;
    }
    if (level === 3) {
      if (last === '1') {
        const guardian = parts[1].replace(/\s/g, '');
        const normalizedPhone = normalizePhone(phoneNumber);
        const normalizedGuardian = normalizePhone(guardian);

        users.set(phoneNumber, {
          phone: normalizedPhone,
          guardianPhone: normalizedGuardian,
          registeredAt: new Date().toISOString(),
        });

        console.log(`[USSD] Registered: ${normalizedPhone} → guardian: ${normalizedGuardian}`);

        return `END You are now protected by SimbaGuard!

Guardian: ${normalizedGuardian}
If a SIM swap is detected on your number, we will immediately:
- Call your phone
- SMS you and your guardian
- Let you block the swap

Stay safe.`;
      } else {
        return `CON Enter your guardian's phone number again:`;
      }
    }
  }

  // ── Option 2: Check protection status ──
  if (parts[0] === '2') {
    if (user) {
      return `END SimbaGuard Status: ACTIVE

Your number: ${phoneNumber}
Guardian: ${user.guardianPhone}
Since: ${new Date(user.registeredAt).toDateString()}

You are protected. We will alert you the moment a SIM swap is detected.`;
    } else {
      return `END You are NOT registered with SimbaGuard.

Dial back and choose option 1 to register your guardian number and activate protection.`;
    }
  }

  // ── Option 3: Report fraud ──
  if (parts[0] === '3') {
    if (level === 1) {
      return `CON Report SIM swap fraud:

1. I am being swapped RIGHT NOW
2. I was swapped (already happened)
3. Someone is trying to social engineer me`;
    }
    if (level === 2) {
      const reports = { '1': 'Active swap', '2': 'Completed swap', '3': 'Social engineering' };
      const type = reports[last] || 'Unknown';

      // Log the report
      const eventId = `EVT-${Date.now()}`;
      swapEvents.set(eventId, {
        id: eventId,
        phone: phoneNumber,
        status: 'reported',
        type,
        detectedAt: new Date().toISOString(),
        resolvedAt: null,
        action: 'user_reported',
        source: 'ussd',
      });

      console.log(`[USSD] Fraud reported: ${phoneNumber} — ${type}`);

      return `END Fraud report received.

Type: ${type}
Reference: ${eventId}

We have logged this incident. Please also:
- Call Safaricom: 0722 000 000
- Call your bank immediately
- Visit the nearest Safaricom shop

Reference your code: ${eventId}`;
    }
  }

  // ── Option 4: Emergency block ──
  if (parts[0] === '4') {
    if (level === 1) {
      return `CON EMERGENCY SIM SWAP BLOCK

Are you sure you want to flag your number as under attack? This will:
- Alert your guardian immediately
- Log an incident report
- Notify our monitoring system

1. YES - I am under attack
2. No, go back`;
    }
    if (level === 2 && last === '1') {
      const eventId = `EVT-EMRG-${Date.now()}`;
      swapEvents.set(eventId, {
        id: eventId,
        phone: phoneNumber,
        status: 'emergency',
        type: 'Emergency block',
        detectedAt: new Date().toISOString(),
        resolvedAt: null,
        action: 'emergency_ussd',
        source: 'ussd',
      });

      // If registered, alert guardian via SMS (handled by alert route)
      return `END EMERGENCY LOGGED

Ref: ${eventId}

Your guardian has been alerted via SMS.
Please call Safaricom immediately: 100
And your bank's fraud line.

SimbaGuard has logged this incident.`;
    }
    if (level === 2 && last === '2') {
      return `END No action taken. Stay safe!`;
    }
  }

  return `END Invalid option. Please dial again.`;
}

function normalizePhone(phone) {
  // Convert 07xx -> +2547xx
  if (phone.startsWith('07')) return '+254' + phone.slice(1);
  if (phone.startsWith('7')) return '+254' + phone;
  return phone;
}

module.exports = { handleUSSD };
