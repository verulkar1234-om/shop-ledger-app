# Shop Ledger App

A simple full-stack shop ledger app with:

- Frontend: plain HTML, CSS, and JavaScript
- Backend: Node.js HTTP server
- Database: JSON file storage

## Run Locally

```powershell
npm start
```

Then open:

```text
http://127.0.0.1:5602
```

## Deploy Online

This app needs Node hosting because the backend API saves ledger data.

Recommended quick hosting:

- Railway
- Render
- Fly.io

Use these settings:

```text
Start command: npm start
Port: use the platform-provided PORT environment variable
```

The server already reads `process.env.PORT`.

## Persistent Database File

By default, the database file is stored at:

```text
data/ledger.json
```

For cloud hosting, add a persistent disk/volume and set `DATA_DIR` to the exact mount path.

For Render, use a writable disk mount path such as:

```text
DATA_DIR=/var/data
```

Then the app saves data at:

```text
/var/data/ledger.json
```

Without a persistent volume, data may reset whenever the hosting platform redeploys or restarts the app.

## Production Note

For a real shop with important records, use Postgres or SQLite with backups instead of JSON file storage. JSON is fine for quick online testing, small demos, and personal use.
