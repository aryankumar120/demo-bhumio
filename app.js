const form = document.getElementById("submissionForm");
const emailInput = document.getElementById("email");
const amountInput = document.getElementById("amount");
const submitButton = document.getElementById("submitButton");
const recordList = document.getElementById("recordList");
const statusBar = document.getElementById("statusBar");
const helperText = document.getElementById("helperText");
const toast = document.getElementById("toast");

const MAX_RETRIES = 3;
const RETRY_BASE_MS = 1200;

const state = {
  records: [],
  keyIndex: new Map(),
  busy: false,
};

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function makeKey(payload) {
  return `${payload.email.trim().toLowerCase()}|${Number(payload.amount).toFixed(2)}`;
}

function formatMoney(value) {
  return Number(value || 0).toFixed(2);
}

function timestamp(label) {
  return `${timeFormatter.format(new Date())} — ${label}`;
}

function setBusy(isBusy) {
  state.busy = isBusy;
  submitButton.disabled = isBusy;
  form.classList.toggle("is-busy", isBusy);
  helperText.textContent = isBusy
    ? "Processing… duplicate clicks are blocked."
    : "We prevent duplicate submissions automatically.";
}

const statusClasses = {
  idle: "status-pill status-pill--idle",
  pending: "status-pill status-pill--pending",
  retrying: "status-pill status-pill--retrying",
  success: "status-pill status-pill--success",
  failure: "status-pill status-pill--failure",
};

function setStatus(stateKey, label) {
  statusBar.textContent = label;
  statusBar.className = statusClasses[stateKey] || statusClasses.idle;
  if (stateKey === "success" || stateKey === "failure") {
    setTimeout(() => {
      if (!state.busy) {
        statusBar.textContent = "Idle";
        statusBar.className = statusClasses.idle;
      }
    }, 1500);
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("toast--show");
  setTimeout(() => toast.classList.remove("toast--show"), 2400);
}

function renderRecords() {
  if (!state.records.length) {
    recordList.innerHTML = '<p class="muted">No submissions yet. Fire one off to see retries.</p>';
    return;
  }

  const cards = state.records
    .map((record) => {
      const statusClass = {
        pending: "status-pill status-pill--pending",
        retrying: "status-pill status-pill--retrying",
        success: "status-pill status-pill--success",
        failed: "status-pill status-pill--failure",
      }[record.status];

      const statusLabel = {
        pending: "Pending",
        retrying: `Retrying (attempt ${record.attempts})`,
        success: "Success",
        failed: "Failed",
      }[record.status];

      const badges = [
        `<span class="badge badge--attempts">Attempts ${record.attempts}</span>`,
      ];
      if (record.delayed) badges.push('<span class="badge badge--delayed">Delayed success</span>');
      if (record.error) badges.push(`<span class="badge badge--error">${record.error}</span>`);

      const history = record.history
        .map((line) => `<li>• ${line}</li>`)
        .join("");

      return `
        <article class="record-card">
          <div>
            <p class="record-card__title">${record.email}</p>
            <p class="record-card__meta">$${formatMoney(record.amount)} • created ${timeFormatter.format(
        new Date(record.createdAt)
      )}</p>
          </div>
          <div class="${statusClass}">${statusLabel}</div>
          <div class="badge-row">${badges.join(" ")}</div>
          <ul class="record-card__history">${history}</ul>
        </article>
      `;
    })
    .join("");

  recordList.innerHTML = cards;
}

function mockApiCall(payload) {
  const draw = Math.random();
  if (draw < 0.45) {
    return new Promise((resolve) =>
      setTimeout(() => resolve({ status: 200, delayed: false }), 400 + Math.random() * 600)
    );
  }

  if (draw < 0.75) {
    return new Promise((_, reject) =>
      setTimeout(() => reject({ code: 503, message: "Temporary failure (503)" }), 400 + Math.random() * 600)
    );
  }

  // delayed success 5–10 seconds
  return new Promise((resolve) =>
    setTimeout(() => resolve({ status: 200, delayed: true }), 5000 + Math.random() * 5000)
  );
}

async function sendWithRetry(record) {
  setStatus("pending", "Pending…");
  try {
    const result = await mockApiCall(record.payload);
    record.status = "success";
    record.delayed = result.delayed;
    record.history.push(
      timestamp(result.delayed ? "Delayed success returned" : "Success returned")
    );
    setStatus("success", "Success");
    setBusy(false);
  } catch (err) {
    if (err.code === 503 && record.attempts < MAX_RETRIES) {
      const wait = RETRY_BASE_MS * record.attempts;
      record.status = "retrying";
      record.history.push(timestamp(`${err.message}. Retrying in ${wait / 1000}s`));
      renderRecords();
      setStatus("retrying", `Retrying (${record.attempts}/${MAX_RETRIES})`);
      record.attempts += 1;
      setTimeout(() => {
        record.history.push(timestamp(`Attempt ${record.attempts} restarted`));
        record.status = "pending";
        renderRecords();
        sendWithRetry(record);
      }, wait);
      return;
    }

    record.status = "failed";
    record.error = err.message || "Stopped after retries";
    record.history.push(timestamp(record.error));
    setStatus("failure", "Failed after retries");
    state.keyIndex.delete(record.key); 
    setBusy(false);
  }

  renderRecords();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const payload = {
    email: emailInput.value.trim(),
    amount: Number(amountInput.value),
  };

  if (!payload.email || Number.isNaN(payload.amount)) {
    showToast("Please provide a valid email and amount.");
    return;
  }

  const key = makeKey(payload);
  const existing = state.keyIndex.get(key);
  if (existing) {
    showToast("That submission is already processing or finished.");
    setStatus("pending", "Duplicate blocked");
    return;
  }

  const record = {
    id: crypto.randomUUID ? crypto.randomUUID() : `rec-${Date.now()}-${Math.random()}`,
    key,
    payload,
    email: payload.email,
    amount: payload.amount,
    status: "pending",
    attempts: 1,
    delayed: false,
    history: [timestamp("Submitted (attempt 1)")],
    createdAt: Date.now(),
  };

  state.records.unshift(record);
  state.keyIndex.set(key, record.id);
  setBusy(true);
  renderRecords();
  sendWithRetry(record);
});

renderRecords();
setStatus("idle", "Idle");
