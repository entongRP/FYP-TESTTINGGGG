import { config } from '../workshop/config.js';
import { customer } from './data.js';

export const demo = new URLSearchParams(location.search).get('demo') === '1';
let client;
async function db() {
  if (!client) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm');
    client = createClient(config.supabaseUrl, config.publishableKey);
  }
  return client;
}
async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
let user;
export async function session() {
  const c = await db();
  const { data, error } = await c.auth.getUser();
  if (error && error.name !== 'AuthSessionMissingError') throw error;
  user = data.user;
  return !!user;
}
export async function authenticate(email, password, register) {
  const c = await db();
  const { data, error } = register
    ? await c.auth.signUp({ email, password })
    : await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  user = data.session?.user;
  return !!user;
}
export async function signOut() {
  const { error } = await (await db()).auth.signOut();
  if (error) throw error;
  user = null;
}
export async function load() {
  const c = await db();
  const [profile, vehicles, appointments, records, reminders, types] = await Promise.all([
    run(c.from('profiles').select('*').eq('id', user.id).single()),
    run(c.from('vehicles').select('*').eq('customer_id', user.id).is('archived_at', null)),
    run(c.from('appointments').select('*').eq('requested_by', user.id)),
    run(c.from('service_records').select('*')),
    run(c.from('maintenance_reminders').select('*')),
    run(c.from('service_types').select('*').eq('is_active', true)),
  ]);
  const typeName = id => types.find(t => t.id === id)?.name || 'Service';
  Object.assign(customer, {
    name: profile.full_name || user.email, email: user.email, phone: profile.phone || '',
    gender: '', address: '', serviceTypes: types,
    vehicles: vehicles.map(v => ({ id: v.id, name: v.brand + ' ' + v.model,
      brand: v.brand, model: v.model, plate: v.vehicle_number, year: v.manufacture_year,
      mileage: v.current_mileage, primary: v.is_primary, warranty: 'Not recorded' })),
    services: records.map(r => ({ vehicleId: r.vehicle_id, date: r.service_date,
      type: typeName(r.service_type_id), workshop: 'DriveSync', status: 'Completed' })),
    bookings: appointments.map(a => ({ vehicleId: a.vehicle_id, date: a.scheduled_date,
      type: typeName(a.service_type_id), workshop: 'DriveSync', status: a.status })),
    reminders: reminders.map(r => ({ id: r.id, vehicleId: r.vehicle_id, title: 'Maintenance reminder',
      date: r.due_date || '', complete: ['completed','dismissed'].includes(r.status) })),
  });
}
export async function saveVehicle(id, values) {
  const c = await db();
  const [brand, ...model] = values.name.trim().split(/\s+/);
  if (!brand || !model.length) throw new Error('Enter a brand and model separated by a space.');
  const row = { brand, model: model.join(' '), vehicle_number: values.plate.trim().toUpperCase(),
    manufacture_year: values.year, current_mileage: values.mileage };
  if (id) await run(c.from('vehicles').update(row).eq('id', id).eq('customer_id', user.id));
  else await run(c.from('vehicles').insert({ ...row, customer_id: user.id,
    is_primary: customer.vehicles.length === 0 }));
}
export async function primary(id) {
  const c = await db();
  await run(c.from('vehicles').update({ is_primary: false }).eq('customer_id', user.id).eq('is_primary', true));
  await run(c.from('vehicles').update({ is_primary: true }).eq('id', id).eq('customer_id', user.id));
}
export async function saveProfile(values) {
  const c = await db();
  await run(c.from('profiles').update({ full_name: values.name, phone: values.phone }).eq('id', user.id));
  if (values.email !== user.email) {
    const { error } = await c.auth.updateUser({ email: values.email });
    if (error) throw error;
  }
}
export async function book(vehicleId, typeId, date, time) {
  const c = await db();
  await run(c.from('appointments').insert({ vehicle_id: vehicleId, service_type_id: typeId,
    requested_by: user.id, scheduled_date: new Date(date + 'T' + time).toISOString(), status: 'pending' }));
}
