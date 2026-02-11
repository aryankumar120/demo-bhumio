# Eventually Consistent Form

Single-page vanilla JS app that simulates a flaky backend: the form submits an email + amount, shows an immediate pending state, retries temporary failures automatically, and never produces duplicate records.

## Running locally

- Clone this first.

1) From this folder start a tiny static server (any port works):

```bash
python3 -m http.server 4173
```

2) Open `http://localhost:4173/index.html` in your browser.

_No build tools or external installs are required._

## How it works
### State transitions
- **Idle → Pending**: A submission is created instantly, UI flips to pending, form is locked to prevent duplicate clicks.
- **Pending → Success**: Mock API returns 200 (fast or delayed). Record turns green, lock remains so the same payload can’t be submitted again.
- **Pending → Retrying**: API returns 503. UI shows retrying, schedules the next attempt, and keeps the same record (no duplicates).
- **Retrying → Pending**: The next attempt starts after a short delay.
- **Retrying → Failed**: After retry budget is exhausted or a non-503 error arrives, the record is marked failed and the form unlocks (user may resubmit the same payload if desired).

### Retry logic
- Up to **3 total attempts** (initial + 2 retries) when the API returns 503.
- **Linear backoff**: delay = 1.2s × current attempt number (attempt 1 = 1.2s, 2 = 2.4s, 3 executes immediately because it’s the last allowed request).
- On delayed-success paths the pending state simply lasts 5–10 seconds before resolving.

### Duplicate prevention
- Each submission key = `email.toLowerCase()` + `amount.toFixed(2)`.
- Keys are stored as soon as the form is submitted, blocking repeat clicks and duplicate records during retries.
- On **success**, the key stays reserved permanently, so the same payload can’t be submitted twice.
- On **terminal failure**, the key is released so the user can try again, but retries themselves reuse the original record so nothing is duplicated in the UI.

### Mock API behavior
- **45%**: immediate success (≈0.4–1s).
- **30%**: temporary failure (503) triggers the retry loop.
- **25%**: delayed success (resolves after 5–10s) to exercise long pending states.

### UI cues
- Status pill (top-right) mirrors the current lifecycle (idle/pending/retrying/success/failure).
- Record cards show attempt counts, delayed-success badges, and a timestamped history of events.
- Helper text under the button reminds users that duplicates are blocked while processing.

## Product
<img width="1470" height="833" alt="Screenshot 2026-02-11 at 11 29 44 AM" src="https://github.com/user-attachments/assets/a6381368-de6a-4873-9e74-75291e659f9e" />


## Files
- `index.html` — markup and layout.
- `styles.css` — purposeful styling with gradients, badges, and responsive layout.
- `app.js` — state machine, mock API, retry/backoff, duplicate prevention, and rendering.

