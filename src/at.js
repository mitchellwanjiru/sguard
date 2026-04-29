// at.js — Africa's Talking API wrapper
const AfricasTalking = require('africastalking');

// Debug: show what credentials are being used (mask the key for safety)
const apiKey = process.env.AT_API_KEY;
const username = process.env.AT_USERNAME;
console.log(`[AT] Initializing — username: "${username}", apiKey: "${apiKey ? apiKey.slice(0, 10) + '...' : 'MISSING'}"`);

const at = AfricasTalking({
  apiKey,
  username,
});

const sms = at.SMS;
const voice = at.VOICE;

// Send SMS alert to victim and their guardian
async function sendSwapAlert(victimPhone, guardianPhone, eventId) {
  const victimMsg =
    `SIMBA ALERT: A SIM swap was detected on your number. ` +
    `If this was NOT you, dial *384*46208# immediately to block it. ` +
    `Ref: ${eventId}`;

  const guardianMsg =
    `SIMBA ALERT: A SIM swap was detected on ${victimPhone}. ` +
    `Please contact them immediately. Ref: ${eventId}`;

  const targets = [victimPhone];
  if (guardianPhone) targets.push(guardianPhone);

  try {
    const result = await sms.send({
      to: targets,
      message: victimMsg,
      from: process.env.AT_SENDER_ID || undefined,
    });

    // Send guardian a different message if they exist
    if (guardianPhone) {
      await sms.send({
        to: [guardianPhone],
        message: guardianMsg,
        from: process.env.AT_SENDER_ID || undefined,
      });
    }

    console.log(`[SMS] Alert sent to ${targets.join(', ')}`);
    return result;
  } catch (err) {
    console.error('[SMS] Failed:', err.message);
    throw err;
  }
}

// Outbound voice call with TTS alert
function buildVoiceAlert(eventId) {
  // Returns AT Voice XML (Actions)
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="woman" playBeep="true">
    SIMBA GUARD ALERT. A SIM swap has been requested for your number.
    If this was NOT you, press 1 now to report fraud and protect your M-Pesa account.
    If you requested this swap yourself, press 2 to confirm it is safe.
  </Say>
  <GetDigits timeout="10" finishOnKey="#" callbackUrl="${process.env.BASE_URL || 'http://localhost:3000'}/voice/response?eventId=${eventId}">
    <Say voice="woman">Press 1 to report fraud. Press 2 if this was you.</Say>
  </GetDigits>
  <Say voice="woman">We did not receive your input. Please dial star 384 star 911 hash to block the swap manually. Stay safe.</Say>
</Response>`;
}

async function makeVoiceCall(victimPhone, eventId) {
  try {
    const result = await voice.call({
      callFrom: process.env.AT_CALLER_ID || '+254711082500', // sandbox caller
      callTo: [victimPhone],
    });
    console.log(`[VOICE] Call initiated to ${victimPhone}`, result);
    return result;
  } catch (err) {
    console.error('[VOICE] Failed:', err.message);
    // Don't throw — SMS is the fallback, voice is bonus
  }
}

module.exports = { sendSwapAlert, makeVoiceCall, buildVoiceAlert };
