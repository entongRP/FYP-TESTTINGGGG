// Demo data resets on refresh.
export const customer = {
  name: 'Jane Doe', email: 'jane.doe@example.com', phone: '+65 1234 5678',
  gender: 'Female', address: '123 Singapore, 6767',
  vehicles: [
    { id: 1, name: 'Porsche 911', plate: 'AB-1234', year: 2021, warranty: 'Until 2028', mileage: 42180, primary: true },
    { id: 2, name: 'Toyota Corolla', plate: 'SGX 5676 A', year: 2020, warranty: '24 Jan 2026', mileage: 36700, primary: false },
    { id: 3, name: 'BMW 3 Series', plate: 'SGH 5676 B', year: 2022, warranty: '24 Jan 2027', mileage: 28900, primary: false }
  ],
  services: [
    { vehicleId: 1, date: '2026-07-08', type: 'Oil & Filter Change', workshop: 'DriveSync', status: 'Completed' },
    { vehicleId: 1, date: '2026-07-19', type: 'Tyre Rotation', workshop: 'Quick Tyre Centre', status: 'Scheduled' }
  ],
  bookings: [],
  reminders: [
    { id: 1, vehicleId: 1, title: 'Oil change', date: '2027-01-15', mileage: 45000, complete: false },
    { id: 2, vehicleId: 2, title: 'Tyre rotation', date: '2027-02-10', mileage: 40000, complete: false }
  ]
};
