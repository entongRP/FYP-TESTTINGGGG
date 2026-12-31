// Workshop web app: page rendering, forms and navigation.
// Data comes from api.js, which uses either the live database or the demo data.
import { createApi } from './api.js';

const $ = (selector, root = document) => root.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');

let api; // live or demo API, set at start-up
let user; // signed-in workshop user
let data; // everything returned by api.load(); null when signed out

// ---------- Safe HTML ----------
// html`` escapes every value, so customer-entered text cannot inject markup.
// Its result is wrapped in Safe, so nested templates are not escaped twice.
class Safe {
  constructor(markup) {
    this.markup = markup;
  }
  // Lets a template be assigned directly to innerHTML.
  toString() {
    return this.markup;
  }
}

const escapeHtml = (value) => {
  if (value instanceof Safe) return value.markup;
  if (Array.isArray(value)) return value.map(escapeHtml).join('');
  return String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
};

const html = (strings, ...values) =>
  new Safe(strings.reduce((out, string, i) => out + escapeHtml(values[i - 1]) + string));

// ---------- Formatting ----------
const TZ = 'Asia/Singapore';

const dateTime = (iso) =>
  new Date(iso).toLocaleString('en-SG', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' });

// 24-hour Singapore time, such as 14:00.
const time = (iso) =>
  new Date(iso).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

// For date-only values (YYYY-MM-DD). Using UTC throughout stops the day from shifting.
const date = (day) => {
  if (!day) return '–';
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-SG', {
    timeZone: 'UTC',
    dateStyle: 'medium',
  });
};

// The Singapore calendar day of a timestamp. The en-CA locale gives YYYY-MM-DD.
const singaporeDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });

// The database compares service dates with its own UTC date, so use UTC here too.
const today = () => new Date().toISOString().slice(0, 10);

const km = (n) => `${Number(n).toLocaleString('en-SG')} km`;
const money = (n, currency = 'SGD') => `${currency} ${Number(n).toFixed(2)}`;

// Display names for the status and type values stored in the database.
const LABELS = {
  // Booking statuses
  pending: 'Pending',
  approved: 'Approved',
  rescheduled: 'Rescheduled',
  in_progress: 'In progress',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  // Part conditions
  good: 'Good',
  monitor: 'Monitor',
  replace_soon: 'Replace soon',
  unknown: 'Unknown',
  // Follow-up statuses
  open: 'Open',
  contacted: 'Contacted',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
  // Follow-up types
  service_due: 'Service due',
  inactive_customer: 'Inactive customer',
  promotion: 'Promotion',
  other: 'Other',
};

// ---------- Data lookups ----------
const byId = (list, id) => list.find((item) => item.id === id);
const vehicleOf = (id) => byId(data.vehicles, id);
const ownerOf = (vehicle) => byId(data.profiles, vehicle?.customer_id);
const typeName = (id) => byId(data.serviceTypes, id)?.name ?? 'Service';
const conditionOf = (vehicleId, partId) =>
  data.conditions.find((c) => c.vehicle_id === vehicleId && c.part_id === partId);

// ---------- Reusable markup ----------
const badge = (status) => html`<span class="badge ${status}">${LABELS[status] ?? status}</span>`;

const vehicleLink = (id) => {
  const vehicle = vehicleOf(id);
  // api.load() leaves out archived vehicles, but old bookings can still refer to them.
  if (!vehicle) return 'Archived vehicle';
  return html`<a href="#/vehicles/${vehicle.id}">${vehicle.vehicle_number}</a>`;
};

// Builds <option> elements from [value, label] pairs.
const options = (pairs, selected) =>
  pairs.map(
    ([value, label]) =>
      html`<option value="${value}" ${value === selected ? 'selected' : ''}>${label}</option>`,
  );

// Turns LABELS keys into the [key, label] pairs that options() expects.
const labelled = (keys) => keys.map((key) => [key, LABELS[key]]);

// Each row is an array of cells. Shows the `empty` message when there are no rows.
const table = (headings, rows, empty) => {
  if (!rows.length) return html`<p class="muted">${empty}</p>`;
  const head = headings.map((heading) => html`<th>${heading}</th>`);
  const body = rows.map((cells) => html`<tr>${cells.map((cell) => html`<td>${cell}</td>`)}</tr>`);
  return html`
    <div class="scroll">
      <table>
        <thead><tr>${head}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
};

// ---------- Messages, saving and dialogs ----------
let toastTimer;

function toast(message, isError = false) {
  const el = $('#toast');
  el.textContent = message;
  el.className = isError ? 'show error' : 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.className = '';
  }, 5000);
}

// Runs a change once (control disabled while saving), then reloads the data and
// redraws the page. Returns true if the change was saved, even if the reload fails.
async function save(control, action, message) {
  control.disabled = true;
  try {
    await action();
  } catch (error) {
    toast(error.message, true);
    control.disabled = false;
    return false;
  }

  toast(message);
  try {
    data = await api.load();
    route();
  } catch (error) {
    toast(`Saved, but the page could not refresh: ${error.message}`, true);
  }
  return true;
}

// Opens a form in the dialog. onSubmit receives the field values and the submit
// button; the dialog closes only if it returns true, so failed input is kept.
function openForm(title, body, submitLabel, onSubmit) {
  dialog.innerHTML = html`
    <form>
      <h2>${title}</h2>
      ${body}
      <div class="actions">
        <button>${submitLabel}</button>
        <button type="button" class="secondary" data-close>Back</button>
      </div>
    </form>`;

  $('[data-close]', dialog).onclick = () => dialog.close();
  $('form', dialog).onsubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const fields = Object.fromEntries(new FormData(form));
    const saved = await onSubmit(fields, event.submitter ?? $('button', form));
    if (saved) dialog.close();
  };
  dialog.showModal();
}

// ---------- Overview page ----------
// The current month in Singapore, starting on Sunday, with today highlighted.
function calendar() {
  const [year, month, currentDay] = singaporeDay(new Date()).split('-').map(Number);
  // UTC dates are used only to work out the layout, so the time zone cannot shift them.
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthName = firstDay.toLocaleDateString('en-SG', { timeZone: 'UTC', month: 'long' });

  // Blank cells before the 1st and after the last day complete the first and last weeks.
  const cells = [
    ...Array(firstDay.getUTCDay()).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);

  const cell = (day) => {
    if (!day) return html`<td></td>`;
    return html`<td><span ${day === currentDay ? html`aria-current="date"` : ''}>${day}</span></td>`;
  };
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(html`<tr>${cells.slice(i, i + 7).map(cell)}</tr>`);
  }
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  return html`
    <section class="calendar">
      <h3><span>${monthName}</span><span aria-hidden="true">${month}</span></h3>
      <table>
        <thead>
          <tr>${weekdays.map((name) => html`<th abbr="${name}">${name[0]}</th>`)}</tr>
        </thead>
        <tbody>${weeks}</tbody>
      </table>
    </section>`;
}

function dashboard() {
  const { metrics } = data;

  const schedule = data.appointments
    .filter((a) => singaporeDay(a.scheduled_date) === singaporeDay(new Date()))
    .filter((a) => !['cancelled', 'rejected'].includes(a.status))
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))
    .map((a) => {
      const vehicle = vehicleOf(a.vehicle_id);
      const model = vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Archived vehicle';
      return html`
        <tr>
          <td>${time(a.scheduled_date)}</td>
          <td colspan="2">
            ${ownerOf(vehicle)?.full_name || 'Customer'}
            <small>Car model: ${model}</small>
          </td>
        </tr>`;
    });
  const emptySchedule = html`<tr><td colspan="3" class="muted">No appointments today.</td></tr>`;

  // The orange dot appears only when there is something to act on.
  const shortcut = (label, count, href) => html`
    <a class="shortcut" href="${href}">
      ${label} <span aria-hidden="true">⟶</span>
      ${count > 0 ? html`<span class="dot"></span><span class="visually-hidden">${count}</span>` : ''}
    </a>`;

  main.innerHTML = html`
    <h2>Hello, ${user.full_name || 'workshop user'}</h2>
    <div class="overview-top">
      ${calendar()}
      <section class="card month-total">
        <h3>Total month's bookings</h3>
        <strong>${metrics.bookings_this_month}</strong>
      </section>
    </div>
    <h3 class="schedule-title">Today's schedule</h3>
    <section class="card schedule">
      <table>
        <thead>
          <tr>
            <th>Time</th>
            <th>Appointment</th>
            <th><a class="button outline" href="#/bookings">View all</a></th>
          </tr>
        </thead>
        <tbody>${schedule.length ? schedule : emptySchedule}</tbody>
      </table>
    </section>
    ${shortcut('Pending appointments', metrics.pending_bookings, '#/bookings?status=pending')}
    ${shortcut('Customers due for service', metrics.vehicles_with_due_reminders, '#/followups')}`;
}

// ---------- Bookings page ----------
const ACTIVE = ['pending', 'approved', 'rescheduled', 'in_progress'];
const COMPLETABLE = ['approved', 'rescheduled', 'in_progress'];

let bookingFilter = 'active'; // kept while moving between pages

// Only offers the status changes the database allows.
function bookingActions(booking) {
  const button = (action, label, style = '') =>
    html`<button class="small ${style}" data-action="${action}" data-id="${booking.id}">${label}</button>`;

  const reschedule = button('rescheduled', 'Reschedule', 'secondary');
  const cancel = button('cancelled', 'Cancel', 'danger');
  // Completing a booking needs the full service form, so this is a link.
  const complete = html`<a class="button small" href="#/service?appointment=${booking.id}">Complete</a>`;

  switch (booking.status) {
    case 'pending':
      return [button('approved', 'Approve'), reschedule, button('rejected', 'Reject', 'danger')];
    case 'approved':
    case 'rescheduled':
      return [button('in_progress', 'Start'), complete, reschedule, cancel];
    case 'in_progress':
      return [complete, cancel];
    default:
      return [];
  }
}

// Approving and starting happen immediately. Other changes ask for a reason first.
function changeBooking(button) {
  const { action, id } = button.dataset;
  const message = `Booking is now ${LABELS[action].toLowerCase()}.`;

  if (['approved', 'in_progress'].includes(action)) {
    save(button, () => api.manageAppointment(id, action), message);
    return;
  }

  const reason = html`
    <label>Reason (the customer may see this)
      <textarea name="reason" maxlength="2000" required></textarea>
    </label>`;
  const newTime = html`
    <label>New date and time (Singapore)
      <input type="datetime-local" name="when" required>
    </label>`;
  const [title, body] = {
    rescheduled: ['Reschedule booking', [newTime, reason]],
    rejected: ['Reject booking', reason],
    cancelled: ['Cancel booking', reason],
  }[action];

  openForm(title, body, title, (fields, submit) => {
    // The input has no time zone, so mark the entered time as Singapore time (+08:00).
    const date = fields.when ? new Date(`${fields.when}:00+08:00`).toISOString() : undefined;
    const change = () => api.manageAppointment(id, action, { reason: fields.reason, date });
    return save(submit, change, message);
  });
}

// Can be opened with ?status=<filter> to show a particular list.
function bookings(params) {
  const status = params?.get('status');
  if (status) {
    bookingFilter = status;
    // Drop the parameter, so redrawing the page keeps any filter chosen later.
    history.replaceState(null, '', '#/bookings');
  }

  const matchesFilter = (a) => {
    if (bookingFilter === 'all') return true;
    if (bookingFilter === 'active') return ACTIVE.includes(a.status);
    return a.status === bookingFilter;
  };
  // Active bookings show the earliest first; every other view shows the latest first.
  const direction = bookingFilter === 'active' ? 1 : -1;

  const rows = data.appointments
    .filter(matchesFilter)
    .sort((a, b) => direction * a.scheduled_date.localeCompare(b.scheduled_date))
    .map((a) => {
      const owner = ownerOf(vehicleOf(a.vehicle_id));
      return [
        dateTime(a.scheduled_date),
        vehicleLink(a.vehicle_id),
        html`${owner?.full_name}<br><small>${owner?.phone}</small>`,
        html`${typeName(a.service_type_id)}<br><small>${a.notes}</small>`,
        html`${badge(a.status)}<br><small>${a.status_reason}</small>`,
        html`<div class="actions">${bookingActions(a)}</div>`,
      ];
    });
  const headings = ['Date and time', 'Vehicle', 'Customer', 'Service', 'Status', 'Actions'];
  const filters = [
    ['active', 'Active'],
    ['all', 'All'],
    ...labelled([...ACTIVE, 'completed', 'rejected', 'cancelled']),
  ];

  main.innerHTML = html`
    <h2>Appointments</h2>
    <label class="inline">Show
      <select id="filter">${options(filters, bookingFilter)}</select>
    </label>
    <section class="card">${table(headings, rows, 'No bookings to show.')}</section>`;

  $('#filter').onchange = (event) => {
    bookingFilter = event.target.value;
    bookings();
  };
  main.querySelectorAll('[data-action]').forEach((button) => {
    button.onclick = () => changeBooking(button);
  });
}

// ---------- Vehicles page ----------
function vehicles() {
  main.innerHTML = html`
    <h2>Vehicles</h2>
    <label class="inline">Search
      <input id="search" type="search" placeholder="Plate, model or customer">
    </label>
    <section class="card" id="list"></section>`;

  // Redraws only the list, so the search box keeps its focus while typing.
  const draw = () => {
    const search = $('#search').value.trim().toLowerCase();
    const searchText = (v) =>
      `${v.vehicle_number} ${v.brand} ${v.model} ${ownerOf(v)?.full_name}`.toLowerCase();

    const rows = data.vehicles
      .filter((v) => searchText(v).includes(search))
      .map((v) => [
        vehicleLink(v.id),
        `${v.brand} ${v.model} (${v.manufacture_year})`,
        ownerOf(v)?.full_name,
        km(v.current_mileage),
        // Records are sorted newest first, so the first match is the latest service.
        date(data.records.find((r) => r.vehicle_id === v.id)?.service_date),
      ]);
    const headings = ['Vehicle', 'Model', 'Customer', 'Mileage', 'Last service'];
    $('#list').innerHTML = table(headings, rows, 'No vehicles found.');
  };

  $('#search').oninput = draw;
  draw();
}

// Lists the parts replaced in a service, such as "Engine oil × 4, Oil filter × 1".
function replacedParts(recordId) {
  const parts = data.recordParts
    .filter((line) => line.service_record_id === recordId)
    .map((line) => {
      // api.load() leaves out inactive parts, but old records can still refer to them.
      const name = byId(data.parts, line.part_id)?.part_name ?? 'Retired part';
      return `${name} × ${Number(line.quantity)}`;
    });
  return parts.join(', ') || '–';
}

// ---------- Service History page ----------
// Every recorded service, newest first, with links to the vehicle pages.
function serviceHistory() {
  const headings = ['Date', 'Vehicle', 'Customer', 'Service', 'Parts replaced', 'Total'];
  const rows = data.records.map((r) => [
    date(r.service_date),
    vehicleLink(r.vehicle_id),
    ownerOf(vehicleOf(r.vehicle_id))?.full_name,
    typeName(r.service_type_id),
    replacedParts(r.id),
    money(r.total_cost, r.currency),
  ]);

  main.innerHTML = html`
    <h2>Service history</h2>
    <p class="actions">
      <a class="button" href="#/service">Record service</a>
      <a class="button secondary" href="#/vehicles">View vehicles</a>
    </p>
    <section class="card">${table(headings, rows, 'No services recorded yet.')}</section>`;
}

// ---------- Vehicle details page ----------
function vehicleDetail(id) {
  const vehicle = vehicleOf(id);
  if (!vehicle) {
    main.innerHTML = html`
      <h2>Vehicle not found</h2>
      <a href="#/vehicles">Back to vehicles</a>`;
    return;
  }
  const owner = ownerOf(vehicle);

  const conditionHeadings = ['Part', 'Estimate', 'Last replaced', 'Notes', ''];
  const conditionRows = data.parts.map((part) => {
    const condition = conditionOf(id, part.id);
    return [
      part.part_name,
      badge(condition?.estimated_condition ?? 'unknown'),
      date(condition?.last_replaced_date),
      condition?.condition_notes,
      html`<button class="small secondary" data-part="${part.id}">Update</button>`,
    ];
  });

  const historyHeadings = ['Date', 'Service', 'Mileage', 'Parts replaced', 'Remarks', 'Total'];
  const historyRows = data.records
    .filter((r) => r.vehicle_id === id)
    .map((r) => {
      const mechanic = byId(data.profiles, r.serviced_by);
      return [
        date(r.service_date),
        html`${typeName(r.service_type_id)}<br><small>${mechanic?.full_name}</small>`,
        km(r.mileage),
        replacedParts(r.id),
        r.remarks,
        money(r.total_cost, r.currency),
      ];
    });

  main.innerHTML = html`
    <a href="#/vehicles">← All vehicles</a>
    <h2>${vehicle.vehicle_number}</h2>
    <section class="card">
      <p>
        ${vehicle.brand} ${vehicle.model} (${vehicle.manufacture_year})
        · ${km(vehicle.current_mileage)}
      </p>
      <p>Customer: ${owner?.full_name} ${owner?.phone ? `· ${owner.phone}` : ''}</p>
      <a class="button" href="#/service?vehicle=${vehicle.id}">Record service</a>
    </section>
    <section class="card">
      <h3>Parts condition</h3>
      ${table(conditionHeadings, conditionRows, 'No parts set up.')}
      <p class="muted">
        Estimates use recorded data and service intervals.
        They don't replace a professional inspection.
      </p>
    </section>
    <section class="card">
      <h3>Service history</h3>
      ${table(historyHeadings, historyRows, 'No services recorded yet.')}
    </section>`;

  main.querySelectorAll('[data-part]').forEach((button) => {
    button.onclick = () => inspectPart(id, byId(data.parts, button.dataset.part));
  });
}

// Opens the form for recording a part's inspected condition.
function inspectPart(vehicleId, part) {
  const condition = conditionOf(vehicleId, part.id);
  const choices = labelled(['good', 'monitor', 'replace_soon', 'unknown']);
  const body = html`
    <label>Condition
      <select name="status">${options(choices, condition?.inspected_condition ?? 'good')}</select>
    </label>
    <label>Notes (the customer may see this)
      <textarea name="notes">${condition?.condition_notes}</textarea>
    </label>`;

  openForm(`${part.part_name} inspection`, body, 'Save condition', (fields, submit) =>
    save(
      submit,
      () => api.savePartCondition(vehicleId, part.id, fields.status, fields.notes),
      'Condition saved.',
    ),
  );
}

// ---------- Record service page ----------
// Opened with ?appointment=<id> to complete a booking, or ?vehicle=<id> for a walk-in.
function service(params) {
  const appointment = byId(data.appointments, params.get('appointment'));
  if (appointment && !COMPLETABLE.includes(appointment.status)) {
    const status = LABELS[appointment.status].toLowerCase();
    main.innerHTML = html`
      <h2>Record service</h2>
      <p>This booking is ${status}, so it can't be completed.</p>
      <a href="#/bookings">Back to appointments</a>`;
    return;
  }

  const intro = appointment
    ? `For the booking on ${dateTime(appointment.scheduled_date)}. Saving marks it as completed.`
    : 'Walk-in service. To complete a booking, use the Complete button on the Appointment page.';
  const vehicleId = appointment?.vehicle_id ?? params.get('vehicle') ?? '';
  const vehicleChoices = data.vehicles.map((v) => [
    v.id,
    `${v.vehicle_number} – ${v.brand} ${v.model}`,
  ]);
  // Keep the booked service type available even if it has since been made inactive.
  const typeChoices = data.serviceTypes
    .filter((t) => t.is_active || t.id === appointment?.service_type_id)
    .map((t) => [t.id, t.name]);
  // A booking already fixes the vehicle and service type.
  const locked = appointment ? 'disabled' : '';

  main.innerHTML = html`
    <h2>Record service</h2>
    <p class="muted">${intro}</p>
    <form class="card" id="service">
      <div class="grid">
        <label>Vehicle
          <select name="vehicle" required ${locked}>
            <option value="">Choose a vehicle</option>
            ${options(vehicleChoices, vehicleId)}
          </select>
        </label>
        <label>Service type
          <select name="type" required ${locked}>
            <option value="">Choose a service</option>
            ${options(typeChoices, appointment?.service_type_id)}
          </select>
        </label>
        <label>Service date
          <input type="date" name="date" value="${today()}" max="${today()}" required>
        </label>
        <label>Mileage (km)
          <input type="number" name="mileage" min="0" step="1" required>
        </label>
      </div>
      <fieldset>
        <legend>Parts replaced</legend>
        <div id="lines"></div>
        <button type="button" class="secondary small" id="add">Add part</button>
      </fieldset>
      <div class="grid">
        <label>Labour and other charges (SGD)
          <input type="number" name="labour" min="0" step="0.01" value="0" required>
        </label>
        <p class="total">Total: <strong id="total"></strong></p>
      </div>
      <label>Remarks (the customer can see this)
        <textarea name="remarks"></textarea>
      </label>
      <button>Save service</button>
    </form>`;

  const form = $('#service');
  const fields = form.elements;
  const lines = $('#lines'); // one child element per replaced part

  // Add up whole cents to avoid floating-point rounding errors.
  const cents = (input) => Math.round(Number(input.value || 0) * 100);
  const total = () => {
    const costs = [...lines.querySelectorAll('[name=cost]')];
    return costs.reduce((sum, input) => sum + cents(input), cents(fields.labour)) / 100;
  };
  const showTotal = () => {
    $('#total').textContent = money(total());
  };

  // The mileage cannot be lower than the vehicle's current reading.
  const setMinimumMileage = () => {
    const current = vehicleOf(fields.vehicle.value)?.current_mileage;
    fields.mileage.min = current ?? 0;
    fields.mileage.placeholder = current === undefined ? '' : `At least ${current}`;
  };

  const addPartLine = () => {
    const partChoices = data.parts.map((p) => [p.id, p.part_name]);
    const line = document.createElement('div');
    line.className = 'line';
    line.innerHTML = html`
      <label>Part
        <select name="part" required>
          <option value="">Choose a part</option>
          ${options(partChoices)}
        </select>
      </label>
      <label>Quantity
        <input type="number" name="quantity" min="0.01" step="0.01" value="1" required>
      </label>
      <label>Line total (SGD)
        <input type="number" name="cost" min="0" step="0.01" required>
      </label>
      <button type="button" class="danger small">Remove</button>`;
    $('button', line).onclick = () => {
      line.remove();
      showTotal();
    };
    lines.append(line);
  };

  $('#add').onclick = addPartLine;
  fields.vehicle.onchange = setMinimumMileage;
  form.oninput = showTotal;
  setMinimumMileage();
  showTotal();

  form.onsubmit = async (event) => {
    event.preventDefault();
    const parts = [...lines.children].map((line) => ({
      part_id: $('[name=part]', line).value,
      quantity: Number($('[name=quantity]', line).value),
      cost: Number($('[name=cost]', line).value),
    }));
    if (new Set(parts.map((p) => p.part_id)).size < parts.length) {
      toast('Each part can only be listed once. Combine the quantities.', true);
      return;
    }

    const job = {
      vehicleId: fields.vehicle.value,
      appointmentId: appointment?.id ?? null,
      serviceTypeId: fields.type.value,
      date: fields.date.value,
      mileage: Number(fields.mileage.value),
      total: total(),
      remarks: fields.remarks.value,
      parts,
    };
    const submit = $('button:not([type=button])', form);
    const saved = await save(submit, () => api.completeService(job), 'Service recorded.');
    if (saved) location.hash = `#/vehicles/${job.vehicleId}`;
  };
}

// ---------- AI Management page ----------
// Placeholder: the workshop site has no AI features yet.
function aiManagement() {
  main.innerHTML = html`
    <h2>AI management</h2>
    <section class="card"><p>This page isn't available yet.</p></section>`;
}

// ---------- Customer Metrics page ----------
// Opens the new follow-up form, optionally with a vehicle already chosen.
function addFollowup(vehicleId) {
  const vehicleChoices = data.vehicles.map((v) => [v.id, v.vehicle_number]);
  const typeChoices = labelled(['service_due', 'inactive_customer', 'promotion', 'other']);
  // The field names match the database columns, so the values are saved as they are.
  const body = html`
    <label>Vehicle
      <select name="vehicle_id" required>
        <option value="">Choose a vehicle</option>
        ${options(vehicleChoices, vehicleId)}
      </select>
    </label>
    <label>Type
      <select name="followup_type">${options(typeChoices)}</select>
    </label>
    <label>Follow up on
      <input type="date" name="followup_date" value="${singaporeDay(new Date())}" required>
    </label>
    <label>Notes (workshop only)
      <textarea name="notes"></textarea>
    </label>`;

  openForm('New follow-up', body, 'Save follow-up', (fields, submit) =>
    save(submit, () => api.addFollowup(fields), 'Follow-up saved.'),
  );
}

function followups() {
  const overdueHeadings = ['Vehicle', 'Customer', 'Phone', 'Overdue reminders', ''];
  const overdueRows = data.atRisk.map((r) => {
    const owner = ownerOf(vehicleOf(r.vehicle_id));
    return [
      vehicleLink(r.vehicle_id),
      owner?.full_name,
      owner?.phone,
      r.overdue_reminders,
      html`<button class="small" data-add="${r.vehicle_id}">Add follow-up</button>`,
    ];
  });

  // Follow-ups that still need work come first, then the earliest date.
  const isOpen = (f) => ['open', 'contacted'].includes(f.status);
  const statusChoices = labelled(['open', 'contacted', 'resolved', 'dismissed']);
  const followupHeadings = ['Date', 'Vehicle', 'Customer', 'Type', 'Notes', 'Status'];
  const followupRows = [...data.followups]
    .sort((a, b) => isOpen(b) - isOpen(a) || a.followup_date.localeCompare(b.followup_date))
    .map((f) => [
      date(f.followup_date),
      vehicleLink(f.vehicle_id),
      ownerOf(vehicleOf(f.vehicle_id))?.full_name,
      LABELS[f.followup_type],
      f.notes,
      html`
        <select data-followup="${f.id}" aria-label="Status">
          ${options(statusChoices, f.status)}
        </select>`,
    ]);

  const commonServices = data.metrics.common_service_categories.map((c) => [c.name, c.services]);

  main.innerHTML = html`
    <h2>Customer metrics</h2>
    <section class="card">
      <h3>Overdue vehicles</h3>
      ${table(overdueHeadings, overdueRows, 'No overdue vehicles.')}
      <button class="secondary" id="generate">Check for due maintenance</button>
      <p class="muted">
        This also sends in-app reminders to customers whose maintenance is due.
      </p>
    </section>
    <section class="card">
      <h3>Follow-up list</h3>
      ${table(followupHeadings, followupRows, 'No follow-ups yet.')}
      <button id="new">New follow-up</button>
    </section>
    <section class="card">
      <h3>Most common services</h3>
      ${table(['Service', 'Jobs'], commonServices, 'No services recorded yet.')}
    </section>`;

  $('#new').onclick = () => addFollowup();
  $('#generate').onclick = (event) =>
    save(event.target, api.generateReminders, 'Maintenance check finished.');
  main.querySelectorAll('[data-add]').forEach((button) => {
    button.onclick = () => addFollowup(button.dataset.add);
  });
  main.querySelectorAll('[data-followup]').forEach((select) => {
    select.onchange = async () => {
      const change = () => api.setFollowupStatus(select.dataset.followup, select.value);
      const saved = await save(select, change, 'Follow-up updated.');
      if (!saved) route(); // redraw to show the status that is still stored
    };
  });
}

// ---------- Sign-in page ----------
function signIn(message = '') {
  $('#nav').hidden = true;
  $('#profile').hidden = true;
  main.innerHTML = html`
    <form class="card signin">
      <h2>Workshop sign in</h2>
      <p class="error-text" role="alert">${message}</p>
      <label>Email
        <input type="email" name="email" autocomplete="username" required>
      </label>
      <label>Password
        <input type="password" name="password" autocomplete="current-password" required>
      </label>
      <button>Sign in</button>
    </form>`;

  $('form', main).onsubmit = async (event) => {
    event.preventDefault();
    const fields = new FormData(event.target);
    $('button', event.target).disabled = true;
    try {
      user = await api.signIn(fields.get('email'), fields.get('password'));
      await start();
    } catch (error) {
      signIn(error.message); // show the form again with the error
    }
  };
}

// ---------- Navigation and start-up ----------
// Draws the page named in the URL hash, such as #/vehicles/<id> or #/service?vehicle=<id>.
// Unknown pages fall back to the overview.
function route() {
  if (!data) return;
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const [page, id] = path.split('/');
  const params = new URLSearchParams(query);
  const pages = {
    dashboard,
    bookings: () => bookings(params),
    history: serviceHistory,
    vehicles: () => (id ? vehicleDetail(id) : vehicles()),
    service: () => service(params),
    ai: aiManagement,
    followups,
  };
  const current = Object.hasOwn(pages, page) ? page : 'dashboard';

  // Highlight the current page in the navigation. The vehicle and record service
  // pages are opened from Service History, so they highlight that link.
  const section = ['vehicles', 'service'].includes(current) ? 'history' : current;
  document.querySelectorAll('#nav a').forEach((link) => {
    if (link.hash === `#/${section}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  pages[current]();
}

// Loads the data and shows the first page once a user is signed in.
async function start() {
  data = await api.load();
  $('#profile-name').textContent = user.full_name || 'Workshop user';
  $('#profile-role').textContent = user.role;
  $('#nav').hidden = false;
  $('#profile').hidden = false;
  route();
}

async function signOut() {
  await api.signOut();
  data = null;
  user = null;
  signIn();
}

// Opens the account dialog. Demo mode has no accounts, so there is nothing to sign out of.
function openAccount() {
  dialog.innerHTML = html`
    <h2>Account</h2>
    <p>${user.full_name || 'Workshop user'}<br><small>${user.role}</small></p>
    <div class="actions">
      ${api.demo ? '' : html`<button type="button" data-signout>Sign out</button>`}
      <button type="button" class="secondary" data-close>Close</button>
    </div>`;

  $('[data-close]', dialog).onclick = () => dialog.close();
  if (!api.demo) {
    $('[data-signout]', dialog).onclick = () => {
      dialog.close();
      signOut();
    };
  }
  dialog.showModal();
}

window.addEventListener('hashchange', () => {
  if (!data) return;
  if (dialog.open) dialog.close();
  route();
});

$('#settings').onclick = openAccount;

try {
  api = await createApi();
  $('#demo').hidden = !api.demo;
  user = await api.currentUser();
  if (user) await start();
  else signIn();
} catch (error) {
  // With a working API, the user can try signing in again. Without one, nothing can load.
  if (api) signIn(error.message);
  else main.innerHTML = html`<p class="error-text">Could not start: ${error.message}</p>`;
}
