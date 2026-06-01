const state = {
  customers: [],
  entries: [],
  totals: { debit: 0, credit: 0, balance: 0 },
  selectedCustomerId: "",
  search: ""
};

const els = {
  totalDebit: document.querySelector("#totalDebit"),
  totalCredit: document.querySelector("#totalCredit"),
  netBalance: document.querySelector("#netBalance"),
  customerCount: document.querySelector("#customerCount"),
  customerList: document.querySelector("#customerList"),
  searchInput: document.querySelector("#searchInput"),
  entryCustomer: document.querySelector("#entryCustomer"),
  entryDate: document.querySelector("#entryDate"),
  entryType: document.querySelector("#entryType"),
  entryAmount: document.querySelector("#entryAmount"),
  entryDescription: document.querySelector("#entryDescription"),
  entryForm: document.querySelector("#entryForm"),
  customerForm: document.querySelector("#customerForm"),
  customerName: document.querySelector("#customerName"),
  customerPhone: document.querySelector("#customerPhone"),
  customerAddress: document.querySelector("#customerAddress"),
  entryTable: document.querySelector("#entryTable"),
  activeCustomerLabel: document.querySelector("#activeCustomerLabel"),
  clearFilterButton: document.querySelector("#clearFilterButton"),
  refreshButton: document.querySelector("#refreshButton"),
  exportButton: document.querySelector("#exportButton"),
  toast: document.querySelector("#toast")
};

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

function formatMoney(value) {
  return money.format(value || 0);
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => els.toast.classList.remove("show"), 2200);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }
  return payload;
}

async function loadState() {
  const data = await api("/api/state");
  state.customers = data.customers;
  state.entries = data.entries;
  state.totals = data.totals;
  if (state.selectedCustomerId && !state.customers.some((customer) => customer.id === state.selectedCustomerId)) {
    state.selectedCustomerId = "";
  }
  render();
}

function render() {
  renderTotals();
  renderCustomers();
  renderCustomerSelect();
  renderEntries();
}

function renderTotals() {
  els.totalDebit.textContent = formatMoney(state.totals.debit);
  els.totalCredit.textContent = formatMoney(state.totals.credit);
  els.netBalance.textContent = formatMoney(state.totals.balance);
}

function renderCustomers() {
  const query = state.search.toLowerCase();
  const customers = state.customers.filter((customer) => {
    return `${customer.name} ${customer.phone} ${customer.address}`.toLowerCase().includes(query);
  });

  els.customerCount.textContent = String(state.customers.length);
  els.customerList.innerHTML = "";

  if (!customers.length) {
    els.customerList.innerHTML = '<div class="empty">No customers found</div>';
    return;
  }

  customers.forEach((customer) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `customer-row ${customer.id === state.selectedCustomerId ? "active" : ""}`;
    button.innerHTML = `
      <strong>${escapeHtml(customer.name)}</strong>
      <span>${escapeHtml(customer.phone || "No phone")} ${customer.address ? "· " + escapeHtml(customer.address) : ""}</span>
      <div class="balance ${customer.totals.balance > 0 ? "positive" : customer.totals.balance < 0 ? "negative" : "settled"}">
        ${customer.totals.balance === 0 ? "Settled" : formatMoney(customer.totals.balance)}
      </div>
    `;
    button.addEventListener("click", () => {
      state.selectedCustomerId = customer.id;
      els.entryCustomer.value = customer.id;
      render();
    });
    els.customerList.appendChild(button);
  });
}

function renderCustomerSelect() {
  els.entryCustomer.innerHTML = state.customers
    .map((customer) => `<option value="${customer.id}">${escapeHtml(customer.name)}</option>`)
    .join("");

  if (state.selectedCustomerId) {
    els.entryCustomer.value = state.selectedCustomerId;
  }
}

function renderEntries() {
  const selected = state.customers.find((customer) => customer.id === state.selectedCustomerId);
  const entries = state.selectedCustomerId
    ? state.entries.filter((entry) => entry.customerId === state.selectedCustomerId)
    : state.entries;

  els.activeCustomerLabel.textContent = selected ? selected.name : "All customers";
  els.entryTable.innerHTML = "";

  if (!entries.length) {
    els.entryTable.innerHTML = '<tr><td colspan="6" class="empty">No ledger entries yet</td></tr>';
    return;
  }

  entries.forEach((entry) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${escapeHtml(entry.date)}</td>
      <td>${escapeHtml(entry.customerName)}</td>
      <td>${escapeHtml(entry.description || "-")}</td>
      <td class="amount positive">${entry.type === "debit" ? formatMoney(entry.amount) : ""}</td>
      <td class="amount settled">${entry.type === "credit" ? formatMoney(entry.amount) : ""}</td>
      <td><button class="delete-button" type="button" title="Delete entry" aria-label="Delete entry">×</button></td>
    `;
    row.querySelector("button").addEventListener("click", () => deleteEntry(entry.id));
    els.entryTable.appendChild(row);
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function saveEntry(event) {
  event.preventDefault();
  try {
    await api("/api/entries", {
      method: "POST",
      body: JSON.stringify({
        customerId: els.entryCustomer.value,
        date: els.entryDate.value,
        type: els.entryType.value,
        amount: els.entryAmount.value,
        description: els.entryDescription.value
      })
    });
    els.entryAmount.value = "";
    els.entryDescription.value = "";
    await loadState();
    showToast("Entry saved");
  } catch (error) {
    showToast(error.message);
  }
}

async function saveCustomer(event) {
  event.preventDefault();
  try {
    const customer = await api("/api/customers", {
      method: "POST",
      body: JSON.stringify({
        name: els.customerName.value,
        phone: els.customerPhone.value,
        address: els.customerAddress.value
      })
    });
    els.customerForm.reset();
    state.selectedCustomerId = customer.id;
    await loadState();
    showToast("Customer added");
  } catch (error) {
    showToast(error.message);
  }
}

async function deleteEntry(entryId) {
  try {
    await api(`/api/entries/${entryId}`, { method: "DELETE" });
    await loadState();
    showToast("Entry deleted");
  } catch (error) {
    showToast(error.message);
  }
}

function exportCsv() {
  const rows = [["Date", "Customer", "Details", "Debit", "Credit"]];
  state.entries.forEach((entry) => {
    rows.push([
      entry.date,
      entry.customerName,
      entry.description || "",
      entry.type === "debit" ? entry.amount : "",
      entry.type === "credit" ? entry.amount : ""
    ]);
  });

  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `shop-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function wireEvents() {
  els.entryDate.value = new Date().toISOString().slice(0, 10);
  els.entryForm.addEventListener("submit", saveEntry);
  els.customerForm.addEventListener("submit", saveCustomer);
  els.searchInput.addEventListener("input", (event) => {
    state.search = event.target.value;
    renderCustomers();
  });
  els.entryCustomer.addEventListener("change", (event) => {
    state.selectedCustomerId = event.target.value;
    render();
  });
  els.clearFilterButton.addEventListener("click", () => {
    state.selectedCustomerId = "";
    render();
  });
  els.refreshButton.addEventListener("click", () => {
    loadState().then(() => showToast("Ledger refreshed")).catch((error) => showToast(error.message));
  });
  els.exportButton.addEventListener("click", exportCsv);

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((item) => item.classList.remove("active"));
      document.querySelectorAll(".form").forEach((item) => item.classList.remove("active"));
      tab.classList.add("active");
      document.querySelector(`#${tab.dataset.tab}Form`).classList.add("active");
    });
  });
}

wireEvents();
loadState().catch((error) => showToast(error.message));
