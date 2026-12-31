// Every database call the workshop pages make. Without a key, demo.js is used instead.
// Keep the methods here and in demo.js the same, so the pages work with either one.
import { config } from './config.js';

// ---------- Live database (Supabase) ----------
async function createLiveApi() {
  // Loaded only when needed, so demo mode does not download the library.
  const { createClient } = await import(
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm'
  );
  const db = createClient(config.supabaseUrl, config.publishableKey);

  // Supabase returns errors instead of throwing them. This throws them, so callers can use try/catch.
  const run = async (query) => {
    const { data, error } = await query;
    if (error) throw error;
    return data;
  };

  // Returns the signed-in workshop user, or null. Customers are turned away here;
  // the database's row-level security enforces the same rule.
  async function currentUser() {
    const { data } = await db.auth.getSession();
    if (!data.session) return null;
    const profile = await run(
      db.from('profiles').select('id,full_name,role').eq('id', data.session.user.id).single(),
    );
    if (!['staff', 'mechanic', 'admin'].includes(profile.role)) {
      await db.auth.signOut();
      throw new Error('This account does not have workshop access.');
    }
    return profile;
  }

  return {
    demo: false,
    currentUser,
    async signIn(email, password) {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return currentUser();
    },
    signOut: () => db.auth.signOut(),

    // Fetches everything the pages need in one go. The order of the names below must
    // match the order of the queries.
    async load() {
      const [
        profiles,
        vehicles,
        appointments,
        records,
        recordParts,
        conditions,
        reminders,
        followups,
        parts,
        serviceTypes,
        metrics,
        atRisk,
      ] = await Promise.all([
        run(db.from('profiles').select('id,full_name,phone,role')),
        run(db.from('vehicles').select('*').is('archived_at', null).order('vehicle_number')),
        run(db.from('appointments').select('*').order('scheduled_date', { ascending: false })),
        run(db.from('service_records').select('*').order('service_date', { ascending: false })),
        run(db.from('service_record_parts').select('*')),
        run(db.from('vehicle_part_condition').select('*').order('part_name')),
        run(db.from('maintenance_reminders').select('*')),
        run(db.from('retention_followups').select('*').order('followup_date')),
        run(db.from('parts').select('*').eq('is_active', true).order('part_name')),
        run(db.from('service_types').select('*').order('name')),
        run(db.rpc('workshop_metrics')),
        run(db.rpc('at_risk_customers', { p_overdue_days: 30 })),
      ]);
      return {
        profiles,
        vehicles,
        appointments,
        records,
        recordParts,
        conditions,
        reminders,
        followups,
        parts,
        serviceTypes,
        metrics,
        atRisk,
      };
    },

    // These two call database functions, which check the rules and save all changes together.
    manageAppointment: (id, status, { date, reason } = {}) =>
      run(
        db.rpc('manage_appointment', {
          p_appointment_id: id,
          p_status: status,
          p_scheduled_date: date ?? null,
          p_reason: reason ?? null,
        }),
      ),
    completeService: (job) =>
      run(
        db.rpc('complete_service', {
          p_vehicle_id: job.vehicleId,
          p_mileage: job.mileage,
          p_total_cost: job.total,
          p_appointment_id: job.appointmentId,
          p_service_type_id: job.serviceTypeId,
          p_service_date: job.date,
          p_remarks: job.remarks,
          p_parts: job.parts,
        }),
      ),

    // Updates the existing row for this vehicle and part, or adds one if there is none.
    savePartCondition: (vehicleId, partId, status, notes) =>
      run(
        db.from('vehicle_parts').upsert(
          {
            vehicle_id: vehicleId,
            part_id: partId,
            condition_status: status,
            condition_notes: notes,
            inspected_at: new Date().toISOString(),
          },
          { onConflict: 'vehicle_id,part_id' },
        ),
      ),

    addFollowup: (followup) => run(db.from('retention_followups').insert(followup)),
    setFollowupStatus: (id, status) =>
      run(db.from('retention_followups').update({ status }).eq('id', id)),
    generateReminders: () => run(db.rpc('generate_maintenance_reminders')),
  };
}

// Chooses the live database when a key is set in config.js, and demo mode otherwise.
export async function createApi() {
  if (config.publishableKey) return createLiveApi();
  return (await import('./demo.js')).createDemoApi();
}
