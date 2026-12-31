# DriveSync customer

Mobile-first HTML, CSS and JavaScript screens based on the supplied DriveSync Figma screenshots.

The app opens with a DriveSync splash screen. Register and log in with Supabase Auth to access your saved profile, vehicles and bookings. Changes are stored in the hosted Supabase database and loaded again after signing in.

The customer demo includes My Vehicles, vehicle editing and overview, Service Booklet with a calendar, appointment booking, maintenance reminders, profile management and scripted chat.

## Run locally

From the repository root, run `python -m http.server 8000`, then open `http://localhost:8000/customer/`.

Desktop browsers show the interactive phone frame. On a phone, the screens fill the display.

## Files

- `index.html` contains the phone shell and screen layout.
- `styles.css` contains the mobile styles.
- `app.js` contains screen rendering and demo interactions.
- `data.js` contains sample data.
- `car.svg` is an original car illustration used in place of the reference photo.

For sample data, open `/customer/?demo=1`. Demo changes reset on refresh. Chat replies and vehicle part percentages remain previews. Live reminders are read-only for customers.

The Supabase project is configured in `workshop/config.js`. In Supabase Auth URL Configuration, allow the exact customer page URL for email confirmation redirects, including the deployed GitHub Pages URL if applicable. Use a publishable key only. Supabase Auth manages passwords.
