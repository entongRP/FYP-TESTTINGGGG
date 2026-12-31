import { customer } from './data.js';
import * as api from './api.js';

let signedIn = false;
async function persist(action, destination) {
  try {
    await action();
    await api.load();
    if (destination) go(destination);
    else render();
    return true;
  } catch (error) {
    alert(error.message || 'Could not save changes.');
    return false;
  }
}

const main = document.querySelector('#main');
const toolbar = document.querySelector('#toolbar');
const tabs = document.querySelector('#tabs');
const ns = 'http://www.w3.org/2000/svg';
const paths = {
  home: 'M3 10 12 3l9 7v11h-7v-7h-4v7H3z',
  car: 'M4 11l2-6h12l2 6M3 12h18v6H3zM6 18v2m12-2v2M6 14h2m8 0h2',
  service: 'M14 4a6 6 0 0 0-7 8L3 18l3 3 6-6a6 6 0 0 0 8-8l-4 4-3-3z',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-9 16-9 16 0',
  calendar: 'M4 6h16v15H4zM8 3v6m8-6v6M4 11h16',
  chat: 'M3 4h18v13H9l-6 4z',
  logo: 'M4 9a9 9 0 0 1 15-4l2 3m0-5v5h-5M20 15a9 9 0 0 1-15 4l-2-3m0 5v-5h5M9 9l6 6m-6-6 1-3 3 1-2 2'
};

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function icon(name) {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name] || paths.service);
  svg.append(path);
  return svg;
}
function go(path) { location.hash = '#/' + path; }
function btn(text, callback, cls = '') {
  const node = el('button', text, 'btn ' + cls);
  node.type = 'button';
  node.onclick = callback;
  return node;
}
function routeBtn(text, path, cls = '') { return btn(text, () => go(path), cls); }
function heading(title, subtitle) {
  const node = el('div', undefined, 'heading');
  node.append(el('h1', title));
  if (subtitle) node.append(el('p', subtitle, 'muted'));
  main.append(node);
}
function section(title, right) {
  const node = el('section', undefined, 'section stack');
  const row = el('div', undefined, 'row');
  row.append(el('h2', title));
  if (right) row.append(right);
  node.append(row);
  main.append(node);
  return node;
}
function card(parent, cls = '') {
  const node = el('div', undefined, 'card ' + cls);
  parent.append(node);
  return node;
}
function badge(text, color = '') { return el('span', text, 'badge ' + color); }
function actions(parent, ...buttons) {
  const node = el('div', undefined, 'actions');
  node.append(...buttons);
  parent.append(node);
}
function img(cls) {
  const image = el('img', undefined, cls);
  image.src = 'car.svg';
  image.alt = 'Illustration of a sports car';
  return image;
}
function vehicle(id) { return customer.vehicles.find(v => String(v.id) === String(id)); }
function field(parent, label, value = '', type = 'text', options) {
  const wrap = el('label', label);
  const input = el(options ? 'select' : 'input');
  if (options) options.forEach(([id, name]) => {
    const opt = el('option', name);
    opt.value = id;
    input.append(opt);
  });
  else input.type = type;
  input.value = value;
  input.required = true;
  if (type === 'number') input.min = '0';
  wrap.append(input);
  parent.append(wrap);
  return input;
}
function formBox(title, build) {
  heading(title);
  const form = el('form', undefined, 'card stack');
  main.append(form);
  const save = build(form);
  form.append(el('button', 'Save', 'btn primary wide'));
  form.onsubmit = e => { e.preventDefault(); save(); };
}
function home() {
  heading('My Vehicles');
  main.append(routeBtn('＋  Add vehicle', 'add', 'wide'));
  const list = el('div', undefined, 'stack section');
  main.append(list);
  customer.vehicles.forEach(v => {
    const c = card(list, 'vehicle-card');
    const info = el('div', undefined, 'vehicle-info');
    info.append(img('thumb'));
    const details = el('div', undefined, 'details');
    details.append(el('h3', v.name), el('p', 'Plate: ' + v.plate, 'muted'), el('p', 'Warranty: ' + v.warranty, 'muted'));
    info.append(details);
    if (v.primary) info.append(badge('PRIMARY', ''));
    c.append(info);
    actions(c, routeBtn('View', 'vehicle/' + v.id, 'small'), routeBtn('Edit', 'edit/' + v.id, 'small'),
      ...(!v.primary ? [btn('Set as primary', () => {
        if (!api.demo) return persist(() => api.primary(v.id));
        customer.vehicles.forEach(x => { x.primary = x.id === v.id; }); render();
      }, 'small')] : []));
  });
  if (!customer.vehicles.length) list.append(el('p', 'Add your first vehicle.', 'muted'));
}
function editVehicle(id) {
  const v = vehicle(id);
  if (id && !v) return home();
  formBox(v ? 'Edit Vehicle' : 'Add Vehicle', form => {
    const name = api.demo ? field(form, 'Make and model', v?.name || '') : null;
    const brand = !api.demo ? field(form, 'Brand', v?.brand || '') : null;
    const model = !api.demo ? field(form, 'Model', v?.model || '') : null;
    const plate = field(form, 'Plate number', v?.plate || '');
    if (!api.demo && v) plate.readOnly = true;
    const year = field(form, 'Year', v?.year || 2026, 'number');
    const warranty = api.demo ? field(form, 'Warranty', v?.warranty || 'Not specified') : null;
    const mileage = field(form, 'Mileage (km)', v?.mileage || 0, 'number');
    return () => {
      const values = { name: name?.value, brand: brand?.value, model: model?.value,
        plate: plate.value, year: Number(year.value), mileage: Number(mileage.value) };
      if (!api.demo) return persist(() => api.saveVehicle(v?.id, values), 'home');
      values.warranty = warranty.value;
      if (v) Object.assign(v, values);
      else customer.vehicles.push({ ...values, id: Math.max(0, ...customer.vehicles.map(x => x.id)) + 1, primary: !customer.vehicles.length });
      go('home');
    };
  });
}
function vehiclePage(id) {
  const v = vehicle(id);
  if (!v) return home();
  heading(v.name);
  main.append(img('hero-img'));
  const c = card(main);
  c.append(el('h2', 'Mileage to Service'), el('p', v.mileage.toLocaleString('en-SG') + ' km', 'muted'));
  const progress = el('progress', undefined, 'progress');
  progress.max = 50000;
  progress.value = Math.min(v.mileage, 50000);
  c.append(progress);
  actions(c, routeBtn('Update mileage', 'edit/' + v.id, 'primary wide'));
  const parts = section('Vehicle Parts');
  const grid = el('div', undefined, 'parts');
  parts.append(grid);
  [['Tyres', '67%'], ['Brakes', '94%']].forEach(([name, value]) => {
    const part = card(grid);
    part.append(el('h3', name), el('p', value));
  });
  actions(main, routeBtn('Book service', 'booking/' + v.id, 'primary'), routeBtn('Service booklet', 'booklet'));
}
function dateKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
let month = new Date(2026, 6, 1);
let selected = '';
function record(parent, title, sub, status, color) {
  const row = el('div', undefined, 'record');
  const symbol = el('div', undefined, 'record-icon');
  symbol.append(icon('service'));
  const detail = el('div', undefined, 'details');
  detail.append(el('h3', title), el('p', sub, 'muted'));
  row.append(symbol, detail);
  if (status) row.append(badge(status, color));
  parent.append(row);
}
function booklet() {
  heading('Service Booklet', 'View upcoming and past services.');
  const s = section('Service calendar', routeBtn('Reminders', 'reminders', 'primary small'));
  const c = card(s);
  const row = el('div', undefined, 'row');
  const change = n => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); selected = ''; render(); };
  row.append(btn('‹', () => change(-1), 'small'), el('h3', month.toLocaleDateString('en-SG', { month: 'long', year: 'numeric' })), btn('›', () => change(1), 'small'));
  c.append(row);
  const grid = el('div', undefined, 'calendar');
  ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(d => grid.append(el('span', d, 'weekday')));
  for (let i = 0; i < month.getDay(); i++) grid.append(el('span'));
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const dates = [...customer.services, ...customer.bookings, ...customer.reminders.filter(r => !r.complete)].map(x => x.date?.slice(0, 10));
  for (let d = 1; d <= count; d++) {
    const key = dateKey(new Date(month.getFullYear(), month.getMonth(), d));
    grid.append(btn(String(d), () => { selected = key; render(); }, 'day ' + (key === selected ? 'selected' : dates.includes(key) ? 'marked' : '')));
  }
  c.append(grid, el('p', '● Scheduled service    ● Upcoming reminder', 'notice'));
  const records = section(selected ? 'Services on ' + selected : 'Service records', routeBtn('Book service', 'booking', 'primary small'));
  [...customer.services, ...customer.bookings].filter(x => !selected || x.date.slice(0, 10) === selected).forEach(x =>
    record(records, x.type, x.date + ' · ' + (x.workshop || 'DriveSync'), x.status, x.status === 'Completed' ? 'green' : ''));
}
function reminders() {
  heading('Maintenance Reminders', 'Manage upcoming schedule updates on services.');
  const s = section('Reminder overview');
  const c = card(s);
  c.append(el('p', customer.reminders.filter(r => !r.complete).length + ' active reminders'));
  const list = section('Upcoming reminders', api.demo ? routeBtn('＋ Add', 'reminder-add', 'small') : null);
  customer.reminders.forEach(r => {
    const item = card(list);
    const row = el('div', undefined, 'row');
    row.append(el('h3', r.title), badge(r.complete ? 'Complete' : 'Upcoming', r.complete ? 'green' : 'orange'));
    item.append(row, el('p', vehicle(r.vehicleId)?.name || 'Vehicle', 'muted'), el('p', r.date, 'muted'));
    if (api.demo && !r.complete) actions(item, routeBtn('Edit', 'reminder-edit/' + r.id, 'small'),
      btn('Snooze 7 days', () => {
        const d = new Date(r.date + 'T12:00:00'); d.setDate(d.getDate() + 7); r.date = dateKey(d); render();
      }, 'small'), btn('Complete', () => { r.complete = true; render(); }, 'small green'));
  });
}
function reminderForm(id) {
  if (!customer.vehicles.length) return heading('Add a vehicle first');
  const r = customer.reminders.find(x => String(x.id) === String(id));
  formBox(r ? 'Edit Reminder' : 'Add Reminder', form => {
    const title = field(form, 'Reminder name', r?.title || '');
    const car = field(form, 'Vehicle', r?.vehicleId || customer.vehicles[0].id, 'text', customer.vehicles.map(v => [v.id, v.name]));
    const date = field(form, 'Date', r?.date || '', 'date');
    return () => {
      const values = { title: title.value, vehicleId: Number(car.value), date: date.value };
      if (r) Object.assign(r, values);
      else customer.reminders.push({ ...values, id: Math.max(0, ...customer.reminders.map(x => x.id)) + 1, complete: false });
      go('reminders');
    };
  });
}
function profile() {
  heading('Profile', 'Manage your personal details and account information.');
  if (!api.demo) main.append(btn('Sign out', async () => {
    try { await api.signOut(); signedIn = false; go('welcome'); }
    catch (error) { alert(error.message); }
  }, 'small'));
  const c = card(main, 'vehicle-info');
  c.append(el('div', customer.name.split(' ').map(x => x[0]).join('').slice(0, 2), 'avatar'));
  const info = el('div', undefined, 'details');
  info.append(el('h2', customer.name), el('p', customer.email, 'muted'));
  c.append(info);
  const s = section('Personal details', routeBtn('Edit', 'profile-edit', 'small'));
  [['Name', customer.name], ['Email', customer.email], ['Contact number', customer.phone], ...(api.demo ? [['Gender', customer.gender], ['Address', customer.address]] : [])].forEach(([key, value]) => {
    const row = el('div', undefined, 'detail-row');
    row.append(el('span', key, 'muted'), el('span', value));
    s.append(row);
  });
  const cars = section('My vehicles', routeBtn('View all', 'home', 'green small'));
  customer.vehicles.forEach(v => record(cars, v.name, v.plate, v.primary ? 'Primary' : '', 'green'));
}
function profileEdit() {
  formBox('Edit Profile', form => {
    const inputs = {};
    [['name','Name'],['email','Email'],['phone','Contact number'], ...(api.demo ? [['gender','Gender'],['address','Address']] : [])].forEach(([key, label]) => {
      inputs[key] = field(form, label, customer[key], key === 'email' ? 'email' : 'text');
    });
    return () => {
      if (!api.demo) return persist(() => api.saveProfile(Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, v.value]))), 'profile');
      Object.entries(inputs).forEach(([key, input]) => { customer[key] = input.value; }); go('profile');
    };
  });
}
function booking(id) {
  heading('Choose booking', 'Select your vehicle, service, date and time to request an appointment.');
  if (!customer.vehicles.length) { main.append(routeBtn('Add vehicle', 'add')); return; }
  const form = el('form', undefined, 'stack');
  main.append(form);
  const c = card(form);
  const car = field(c, 'Vehicle', id || customer.vehicles[0].id, 'text', customer.vehicles.map(v => [v.id, v.name]));
  const details = card(form, 'stack');
  details.append(el('h2', 'Booking details'));
  const workshop = field(details, 'Workshop', 'DriveSync', 'text', api.demo ? [['DriveSync','DriveSync'],['Quick Tyre Centre','Quick Tyre Centre']] : [['DriveSync','DriveSync']]);
  const service = field(details, 'Service', api.demo ? 'Oil change & inspection' : customer.serviceTypes?.[0]?.id, 'text', api.demo ? ['Oil change & inspection','Tyre rotation','Brake inspection','General service'].map(x => [x,x]) : (customer.serviceTypes || []).map(t => [t.id,t.name]));
  const date = field(details, 'Date', '', 'date');
  date.min = dateKey(new Date());
  const time = field(details, 'Time slot', '09:00', 'text', ['09:00','09:30','11:00','13:30','14:00'].map(x => [x,x]));
  const summary = card(form);
  summary.append(el('h2', 'Booking summary'));
  const summaryText = el('p', '', 'muted');
  summary.append(summaryText);
  const update = () => { summaryText.textContent = [vehicle(car.value)?.name, workshop.value, service.value, date.value, time.value].filter(Boolean).join(' · '); };
  form.onchange = update;
  update();
  form.append(el('button', 'Confirm booking', 'btn primary wide'));
  form.onsubmit = e => {
    e.preventDefault();
    if (!api.demo) return persist(() => api.book(car.value, service.value, date.value, time.value), 'booklet');
    customer.bookings.push({ vehicleId: Number(car.value), type: service.value, workshop: workshop.value, date: date.value + 'T' + time.value, status: 'Pending' });
    go('booklet');
  };
}
function chat() {
  heading('Choose your Chat', 'Choose between our AI chat bot and workshop assistant.');
  const c = card(main, 'stack');
  const select = el('select');
  ['Chat Bot','Maintenance assistant'].forEach(x => select.append(el('option', x)));
  c.append(select);
  const messages = el('div', undefined, 'stack');
  messages.append(el('p', 'Demo assistant · Ask about booking or maintenance.', 'chat-bubble'));
  c.append(messages);
  const form = el('form', undefined, 'row');
  const input = el('input');
  input.placeholder = 'Ask about servicing concerns';
  input.required = true;
  form.append(input, el('button', 'Send', 'btn primary'));
  c.append(form);
  form.onsubmit = e => {
    e.preventDefault();
    messages.append(el('p', input.value, 'chat-bubble'), el('p', 'For an appointment, open Book service from the menu. For vehicle concerns, contact your workshop.', 'chat-bubble'));
    input.value = '';
  };
}
function brandLogo(tile = false) {
  const logo = el('div', undefined, 'logo' + (tile ? ' logo-tile' : ''));
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 80 80');
  svg.setAttribute('aria-hidden', 'true');
  const arrow = document.createElementNS(ns, 'path');
  arrow.setAttribute('fill', '#63e835');
  arrow.setAttribute('d', 'M14 30A29 29 0 0 1 65 27l6-3-5 17-14-11 7-1A22 22 0 0 0 20 33zM66 50A29 29 0 0 1 15 53l-6 3 5-17 14 11-7 1a22 22 0 0 0 39-4z');
  const tool = document.createElementNS(ns, 'path');
  tool.setAttribute('fill', '#0089ff');
  tool.setAttribute('d', 'M32 23a9 9 0 0 0-6 15l-1 19a4 4 0 0 0 8 0l-1-19a9 9 0 0 0 6-12l-6 7-5-5 6-6zM36 41h8l5-7h10l6 9v9h-5a5 5 0 0 1-10 0H36zm12 1h14l-4-5h-8z');
  svg.append(arrow, tool);
  logo.append(svg);
  return logo;
}
function brandName() {
  const brand = el('h1', undefined, 'wordmark');
  brand.append(el('span', 'Drive'), el('span', 'Sync'));
  return brand;
}
function splash() {
  const node = el('div', undefined, 'splash');
  node.append(brandLogo(true), brandName());
  main.append(node);
  setTimeout(() => {
    if (!location.hash || location.hash === '#/splash') go('welcome');
  }, 5000);
}
function welcome() {
  const node = el('div', undefined, 'welcome overview');
  node.append(brandLogo(true), brandName(), routeBtn(signedIn ? 'Open customer page' : 'Log In', signedIn ? 'home' : 'login', 'primary wide'));
  const signup = el('p', "Don't have an account? ", 'notice');
  signup.append(btn('Sign Up', () => go('register'), 'text-link'));
  if (!signedIn) node.append(signup);
  if (api.demo) node.append(routeBtn('Explore customer demo', 'home', 'text-link'));
  main.append(node);
}
function entry(register) {
  if (!api.demo) {
    const node = el('div', undefined, 'account-page');
    node.append(brandLogo(), el('h1', register ? 'Create an account' : 'Log in'));
    const form = el('form', undefined, 'stack entry-fields');
    const fullName = register ? field(form, 'Full name', '') : null;
    if (fullName) { fullName.maxLength = 160; fullName.autocomplete = 'name'; }
    const email = field(form, 'Email address', '', 'email');
    const password = field(form, 'Password', '', 'password');
    password.minLength = 6;
    password.autocomplete = register ? 'new-password' : 'current-password';
    email.autocomplete = 'email';
    const message = el('p', '', 'notice');
    message.setAttribute('role', 'alert');
    const submit = el('button', register ? 'Register now' : 'Log in', 'btn primary wide');
    form.append(message, submit);
    form.onsubmit = async e => {
      e.preventDefault();
      submit.disabled = true;
      try {
        const authenticated = await api.authenticate(email.value, password.value, register, fullName?.value || '');
        if (!authenticated) { message.textContent = 'Check your email to confirm your account, then log in.'; return; }
        await api.load();
        signedIn = true;
        go('home');
      } catch (error) {
        signedIn = false;
        message.textContent = error.code === 'over_email_send_rate_limit' || /email rate limit exceeded/i.test(error.message || '')
          ? 'Supabase has reached its email limit. Wait before retrying, or ask the project owner to configure custom SMTP.'
          : error.message || 'Could not sign in. Please try again.';
      }
      finally { submit.disabled = false; }
    };
    node.append(form, btn(register ? 'Log in' : 'Create an account', () => go(register ? 'login' : 'register'), 'text-link'));
    main.append(node);
    return;
  }
  const node = el('div', undefined, 'account-page');
  node.append(brandLogo(), el('h1', register ? 'Create an account' : 'Log in'),
    el('p', register ? 'Start your journey with us today. Enter your details below to register.' : 'Welcome back. Please enter your details.', 'muted'));
  const preview = el('div', undefined, 'stack entry-fields');
  [['Email address', 'name@example.com'], ['Password', register ? 'Create a password' : '••••••••']].forEach(([label, placeholder]) => {
    const row = el('div', undefined, 'entry-field');
    row.append(el('small', label), el('div', placeholder, 'field-preview'));
    preview.append(row);
  });
  node.append(preview);
  if (!register) node.append(btn('Forgot password?', () => go('account-help'), 'text-link forgot'));
  node.append(routeBtn(register ? 'Register now' : 'Log in', 'home', 'primary wide'),
    el('p', 'Operating hours are from 09:00AM - 08:00PM.', 'notice'),
    el('p', 'Visual preview · Button opens the customer demo.', 'notice'));
  const footer = el('p', register ? 'Already have an account? ' : "Don't have an account? ", 'account-footer');
  footer.append(btn(register ? 'Log in' : 'Sign up', () => go(register ? 'login' : 'register'), 'text-link'));
  node.append(footer);
  main.append(node);
}
function render() {
  let [page = 'splash', id] = (location.hash.replace('#/', '') || 'splash').split('/');
  if (!api.demo && !signedIn && !['splash','welcome','login','register','account-help'].includes(page)) page = 'login';
  if (!api.demo && ['reminder-add','reminder-edit'].includes(page)) page = 'reminders';
  main.replaceChildren();
  toolbar.replaceChildren();
  document.querySelector('#scroll').scrollTop = 0;
  const entryPage = ['splash','welcome','login','register','account-help'].includes(page);
  document.querySelector('.screen').classList.toggle('entry-screen', entryPage);
  document.querySelector('.screen').classList.toggle('splash-screen', page === 'splash');
  tabs.hidden = entryPage;
  if (!['home','profile'].includes(page) && !entryPage) {
    toolbar.append(btn('← Back', () => { if (history.length > 1) history.back(); else go('home'); }));
    const menuButton = btn('Menu ☰', () => {
      const old = toolbar.querySelector('.menu');
      if (old) { old.remove(); return; }
      const menu = el('div', undefined, 'menu card stack');
      [['Home','home'],['Service booklet','booklet'],['Book service','booking'],['Reminders','reminders'],['Chat','chat'],['Welcome','welcome']].forEach(([label,path]) => menu.append(routeBtn(label,path,'small')));
      toolbar.append(menu);
    });
    toolbar.append(menuButton);
  }
  const active = ['vehicle','edit','add'].includes(page) ? 'car' :
    ['booklet','booking','reminders','reminder-add','reminder-edit','chat'].includes(page) ? 'service' :
    ['profile','profile-edit'].includes(page) ? 'profile' : 'home';
  tabs.replaceChildren();
  [['home','Home','home'],['car','Car','home'],['service','Service','booklet'],['profile','Profile','profile']].forEach(([key,label,path]) => {
    const a = el('a');
    a.href = '#/' + path;
    a.dataset.tab = key;
    if (key === active) a.setAttribute('aria-current', 'page');
    a.append(icon(key), el('span', label));
    if (key === 'car') a.href = '#/vehicles';
    tabs.append(a);
  });
  const pages = {
    home, vehicles: () => { heading('Car Overview'); const v = customer.vehicles.find(x => x.primary); if (v) vehiclePage(v.id); else home(); },
    vehicle: () => vehiclePage(id), edit: () => editVehicle(id), add: () => editVehicle(),
    booklet, booking: () => booking(id), reminders, 'reminder-add': () => reminderForm(), 'reminder-edit': () => reminderForm(id),
    profile, 'profile-edit': profileEdit, chat, splash, welcome, login: () => entry(false), register: () => entry(true),
    'account-help': () => { heading('Forgot password?', 'Account recovery is a visual preview.'); main.append(routeBtn('Back to log in', 'login', 'primary wide')); }
  };
  (Object.hasOwn(pages, page) ? pages[page] : home)();
}
window.addEventListener('hashchange', render);
// Scale the complete phone preview to fit the desktop viewport.
function fitPreview() {
  const scale = Math.max(0.1, Math.min((window.innerWidth - 32) / 400, (window.innerHeight - 12) / 840));
  document.documentElement.style.setProperty('--preview-scale', String(scale));
}
window.addEventListener('resize', fitPreview);
fitPreview();
if (!api.demo) {
  try {
    signedIn = await api.session();
    if (signedIn) await api.load();
  } catch (error) {
    signedIn = false;
    console.error('Supabase startup failed', error);
  }
}
render();
