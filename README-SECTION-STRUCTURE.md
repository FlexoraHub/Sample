# Bus Attendance Admin — Section-wise Code Structure

Each sidebar section now has its own HTML fragment, JavaScript file, and CSS file. Shared layout/theme remains in `css/admin.css`; shared state, Firebase setup, navigation and helpers are in `js/sections/core.js`.

## Sidebar sections
- Dashboard: `sections/dashboard.html`, `js/sections/dashboard.js`, `css/sections/dashboard.css`
- Manage Buses: `sections/buses.html`, `js/sections/buses.js`, `css/sections/buses.css`
- Students Report: `sections/studentsReport.html`, `js/sections/studentsReport.js`, `css/sections/studentsReport.css`
- Daily Reports: `sections/daily.html`, `js/sections/daily.js`, `css/sections/daily.css`
- Monthly Reports: `sections/monthly.html`, `js/sections/monthly.js`, `css/sections/monthly.css`
- Mark Campus Holidays: `sections/holidays.html`, `js/sections/holidays.js`, `css/sections/holidays.css`
- Admin Controls: `sections/adminControls.html`, `js/sections/adminControls.js`, `css/sections/adminControls.css`

## Shared files
- `admin.html`: common page shell, header, sidebar, modal and footer
- `css/admin.css`: shared theme and responsive styles
- `js/sections/core.js`: Firebase/session/database/shared state/navigation/helpers
- `js/section-loader.js`: loads section HTML then section JS in dependency order
- `js/bootstrap.js`: starts `initData()` after all modules are loaded

## Important
Because the sections are loaded with `fetch()`, do not open `admin.html` directly using `file://`. Run it using VS Code Live Server or another local HTTP server. Keep the folder structure unchanged. The Firebase configuration and original feature logic are carried over from the supplied code.
