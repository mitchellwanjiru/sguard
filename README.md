# SimbaGuard 🛡️
**Real-time SIM swap detection & instant victim alert**

## Quick start (5 minutes)

### 1. Install & configure
```bash
npm install
cp .env.example .env
# Edit .env with your Africa's Talking credentials
```

### 2. Add your credentials to .env
```
AT_API_KEY=your_actual_api_key
AT_USERNAME=sandbox          # use 'sandbox' for testing
AT_SENDER_ID=SIMBA           # optional, for SMS sender name
PORT=3000
BASE_URL=https://your-ngrok-url.ngrok.io
```

### 3. Start the server
```bash
node index.js
```
Open http://localhost:3000 for the dashboard.

### 4. Expose to internet (for AT callbacks)
```bash
npx ngrok http 3000
```
Copy the ngrok HTTPS URL.

### 5. Configure Africa's Talking dashboard
1. Go to https://account.africastalking.com
2. **USSD** → Create channel → set callback to `https://YOUR_NGROK/ussd`
3. **Voice** → Settings → set callback to `https://YOUR_NGROK/voice/callback`

### 6. Test the full flow
1. Open the AT USSD simulator
2. Dial your USSD code → register a guardian number
3. In the dashboard, enter that phone number and click "Trigger swap detection"
4. Watch: SMS fires, voice call initiates, event appears in the log

---

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/ussd` | AT USSD callback (set in AT dashboard) |
| POST | `/voice/callback` | AT voice call delivery callback |
| POST | `/voice/response` | AT DTMF response (victim pressed 1 or 2) |
| POST | `/detect` | Trigger a swap alert `{ "phone": "+254..." }` |
| POST | `/resolve` | Resolve an event `{ "eventId": "...", "action": "fraud" }` |
| GET | `/api/stats` | Dashboard stats |
| GET | `/api/events` | Recent events |
| GET | `/api/users` | Registered users |

## USSD menu
```
*YOUR_CODE# (e.g. *384*46208#)
├── 1. Register / update guardian
├── 2. My protection status
├── 3. Report fraud now
│   ├── 1. I am being swapped RIGHT NOW
│   ├── 2. I was already swapped
│   └── 3. Social engineering attempt
└── 4. Emergency block
```

## File structure
```
simba-guard/
├── index.js          # Express server + all routes
├── src/
│   ├── at.js         # Africa's Talking SMS + Voice wrapper
│   ├── ussd.js       # USSD session handler
│   ├── alerts.js     # Swap detection + alert engine
│   └── db.js         # In-memory store (swap to SQLite for production)
├── public/
│   └── index.html    # Live dashboard
└── .env.example      # Credentials template
```
