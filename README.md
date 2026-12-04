# EduTrack rebuild

This branch starts with sign-in, sign-out, and server-side access checks for the Student, Registrar, and Administrator portals. The original application is available on `main`, including snapshot `aa144bb`.

## Run locally

Run these commands from this checkout with XAMPP MariaDB running on port 3306.

1. Run `npm ci` to install the frontend dependencies.
2. Run `C:\xampp\php\php.exe backend/setup_test.php` to create the `edutrack_rebuild_test` schema and its three demo accounts. Rerunning setup preserves existing accounts in that schema.
3. In one terminal, run `C:\xampp\php\php.exe -S 127.0.0.1:8085 -t backend/public`.
4. In another terminal, run `npm run dev`. Open [EduTrack local preview](http://127.0.0.1:3002).

The rebuild database connection uses local XAMPP defaults. Set `EDUTRACK_REBUILD_DB_PORT`, `EDUTRACK_REBUILD_DB_USER`, or `EDUTRACK_REBUILD_DB_PASSWORD` in the environment if your MariaDB settings differ. Both the setup command and the PHP API target the rebuild schema.

### Demo accounts

Each fictional account uses the test password `EduTrack-Demo-2026!`.

| Portal | Email |
| --- | --- |
| Student | `student@edutrack.test` |
| Registrar | `registrar@edutrack.test` |
| Administrator | `admin@edutrack.test` |

The next phase is the student record and admissions workflow. Add its schema and role screens here as a separate change so all three sign-in checks can be repeated during the rebuild.
