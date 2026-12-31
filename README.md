# DriveSync customer preview

Mobile-first HTML, CSS and JavaScript screens based on the supplied DriveSync Figma screenshots.

The preview opens with a DriveSync splash screen, followed by the app overview. Log in and Sign up open the matching visual previews. Use their preview buttons to enter the customer demo. The overview is also available from the menu on a detail page.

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

Changes reset on refresh. Bookings, account screens and chat are previews and do not connect to the workshop or database. Vehicle part percentages are sample values.
