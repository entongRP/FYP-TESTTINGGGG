// In-memory stand-in for the database, with fictional customers. Used only without a key.
// Nothing is saved: refreshing the page restores the sample data.
const DAY = 86400000;
const id = () => crypto.randomUUID();

// Dates are relative to today, so the sample data always looks current.
const day = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
// A Singapore time (+08:00) on the given day.
const at = (offset, time) => new Date(`${day(offset)}T${time}:00+08:00`).toISOString();

export function createDemoApi() {
  const me = { id: 'u1', full_name: 'Demo Mechanic', role: 'mechanic' };

  // Short builders for sample rows. Field names match the database columns.
  const vehicle = (
    vid,
    customer_id,
    vehicle_number,
    brand,
    model,
    manufacture_year,
    current_mileage,
  ) => ({ id: vid, customer_id, vehicle_number, brand, model, manufacture_year, current_mileage });
  const appt = (aid, vehicle_id, service_type_id, scheduled_date, status, notes = '') => ({
    id: aid,
    vehicle_id,
    service_type_id,
    scheduled_date,
    status,
    notes,
    status_reason: null,
  });
  const cond = (vehicle_id, part_id, estimated_condition, condition_notes = '') => ({
    vehicle_id,
    part_id,
    inspected_condition: estimated_condition,
    estimated_condition,
    condition_notes,
    last_replaced_date: day(-200),
  });

  // The whole demo "database". Property names match what load() returns in api.js.
  const s = {
    profiles: [
      me,
      { id: 'c1', full_name: 'Sample Customer A', phone: '0000 0001', role: 'customer' },
      { id: 'c2', full_name: 'Sample Customer B', phone: '0000 0002', role: 'customer' },
      { id: 'c3', full_name: 'Sample Customer C', phone: '0000 0003', role: 'customer' },
    ],
    vehicles: [
      vehicle('v1', 'c1', 'DEMO1A', 'Toyota', 'Corolla Altis', 2019, 61500),
      vehicle('v2', 'c2', 'DEMO2B', 'Honda', 'Vezel', 2021, 38200),
      vehicle('v3', 'c3', 'DEMO3C', 'Mazda', '3', 2017, 94800),
    ],
    parts: [
      'Engine oil',
      'Oil filter',
      'Brake pads',
      'Battery',
      'Tyres',
      'Air filter',
      'Brake fluid',
    ].map((part_name, i) => ({ id: `p${i + 1}`, part_name })),
    serviceTypes: [
      'General servicing',
      'Brake inspection',
      'Battery check',
      'Tyre and alignment check',
    ].map((name, i) => ({ id: `t${i + 1}`, name, is_active: true })),
    appointments: [
      appt('a1', 'v1', 't1', at(2, '10:00'), 'pending', 'Slight vibration when idling.'),
      appt('a2', 'v2', 't2', at(1, '14:30'), 'approved', 'Please check brake noise.'),
      appt('a3', 'v3', 't3', at(0, '09:00'), 'in_progress'),
    ],
    records: [
      {
        id: 'r1',
        vehicle_id: 'v1',
        service_type_id: 't1',
        serviced_by: 'u1',
        service_date: day(-200),
        mileage: 52000,
        total_cost: 180,
        currency: 'SGD',
        remarks: 'Oil and filter replaced.',
      },
      {
        id: 'r2',
        vehicle_id: 'v3',
        service_type_id: 't2',
        serviced_by: 'u1',
        service_date: day(-320),
        mileage: 83000,
        total_cost: 95,
        currency: 'SGD',
        remarks: 'Brakes inspected.',
      },
    ],
    recordParts: [
      { service_record_id: 'r1', part_id: 'p1', quantity: 4, cost: 80 },
      { service_record_id: 'r1', part_id: 'p2', quantity: 1, cost: 20 },
    ],
    conditions: [
      cond('v1', 'p1', 'monitor'),
      cond('v1', 'p2', 'monitor'),
      cond('v2', 'p3', 'good'),
      cond('v3', 'p1', 'replace_soon'),
      cond('v3', 'p4', 'monitor', 'Slow to start in the morning.'),
    ],
    reminders: [{ id: 'm1', vehicle_id: 'v3', due_date: null, due_mileage: 93000, status: 'sent' }],
    followups: [
      {
        id: 'f1',
        vehicle_id: 'v3',
        followup_type: 'service_due',
        notes: 'Call about overdue oil change.',
        status: 'open',
        followup_date: day(1),
      },
    ],
  };

  const find = (list, key) => list.find((x) => x.id === key);
  // Reminders that still need attention.
  const open = (r) => ['pending', 'sent', 'acknowledged'].includes(r.status);
  // The Singapore month of a timestamp, as YYYY-MM.
  const month = (iso) =>
    new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' }).slice(0, 7);

  return {
    demo: true,
    currentUser: async () => me,
    signIn: async () => me,
    signOut: async () => {},

    // Returns a copy, so pages cannot change the stored data by accident.
    async load() {
      const overdue = s.reminders.filter(
        (r) => open(r) && r.due_mileage < find(s.vehicles, r.vehicle_id).current_mileage,
      );

      // Number of completed jobs per service type.
      const counts = {};
      s.records.forEach((r) => {
        counts[r.service_type_id] = (counts[r.service_type_id] ?? 0) + 1;
      });

      return structuredClone({
        ...s,
        conditions: s.conditions.map((c) => ({
          ...c,
          part_name: find(s.parts, c.part_id).part_name,
        })),
        atRisk: overdue.map((r) => ({ vehicle_id: r.vehicle_id, overdue_reminders: 1 })),
        metrics: {
          pending_bookings: s.appointments.filter((a) => a.status === 'pending').length,
          bookings_this_month: s.appointments.filter(
            (a) => month(a.scheduled_date) === month(new Date()),
          ).length,
          open_followups: s.followups.filter((f) => ['open', 'contacted'].includes(f.status))
            .length,
          vehicles_with_due_reminders: overdue.length,
          common_service_categories: Object.entries(counts)
            .map(([t, services]) => ({ name: find(s.serviceTypes, t).name, services }))
            .sort((a, b) => b.services - a.services),
        },
      });
    },

    async manageAppointment(key, status, { date, reason } = {}) {
      if (date && new Date(date) <= new Date()) throw new Error('Reschedule to a future time');
      const a = find(s.appointments, key);
      a.status = status;
      a.status_reason = reason ?? null;
      if (date) a.scheduled_date = date;
    },

    // Follows the main steps of the complete_service database function.
    async completeService(job) {
      const v = find(s.vehicles, job.vehicleId);
      if (job.mileage < v.current_mileage) {
        throw new Error('Service mileage must be at least the current mileage');
      }
      if (s.records.some((r) => r.vehicle_id === v.id && r.service_date > job.date)) {
        throw new Error('Completed jobs must follow the latest service date');
      }

      const rid = id();
      s.records.unshift({
        id: rid,
        vehicle_id: v.id,
        service_type_id: job.serviceTypeId,
        serviced_by: me.id,
        service_date: job.date,
        mileage: job.mileage,
        total_cost: job.total,
        currency: 'SGD',
        remarks: job.remarks,
      });

      // A replaced part is in good condition again.
      job.parts.forEach((p) => {
        s.recordParts.push({ service_record_id: rid, ...p });
        s.conditions = s.conditions.filter(
          (c) => !(c.vehicle_id === v.id && c.part_id === p.part_id),
        );
        s.conditions.push({ ...cond(v.id, p.part_id, 'good'), last_replaced_date: job.date });
        // The only demo reminder is for engine oil (p1).
        if (p.part_id === 'p1') {
          s.reminders
            .filter((r) => r.vehicle_id === v.id)
            .forEach((r) => {
              r.status = 'completed';
            });
        }
      });

      v.current_mileage = job.mileage;
      if (job.appointmentId) find(s.appointments, job.appointmentId).status = 'completed';
    },

    async savePartCondition(vehicleId, partId, status, notes) {
      const existing = s.conditions.find((c) => c.vehicle_id === vehicleId && c.part_id === partId);
      if (existing) {
        Object.assign(existing, {
          inspected_condition: status,
          estimated_condition: status,
          condition_notes: notes,
        });
      } else {
        s.conditions.push({ ...cond(vehicleId, partId, status, notes), last_replaced_date: null });
      }
    },

    addFollowup: async (f) => {
      s.followups.push({ id: id(), status: 'open', ...f });
    },
    setFollowupStatus: async (key, status) => {
      find(s.followups, key).status = status;
    },

    // The sample reminder already exists, so there is never a new one to create.
    generateReminders: async () => 0,
  };
}
