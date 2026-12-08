# Local setup and deployment

The local walkthrough does not submit blockchain transactions. For Preprod, see [network setup](preprod.md).

## Install and run

Use Git, Node.js 24 and npm. From the repository root:

```sh
npm ci --ignore-scripts
npm test
npm run build
npm start
```

The committed Compact runtime and Cardano blueprint support the local build. Full proving artifacts are required only for Preprod. If installation fails, inspect the npm error log, registry connectivity and disk space, then retry the locked install.

Node loads .env if present. Copy .env.example only when .env does not already exist.

| Variable | Default | Purpose |
| --- | --- | --- |
| HOST | 127.0.0.1 | Node bind address |
| PORT | 4173 | Node server port |
| DATA_DIR | data | Persistent records |
| SHIELDBID_PORT | 4173 | Compose host port |
| AUTH_BOOTSTRAP_PASSWORD | Generated | Initial authority password, 12–128 characters |
| COOKIE_SECURE | 0 | Set to 1 when accessed through HTTPS |

On first startup the server creates admin. Read bootstrap.txt in the selected data directory locally unless a bootstrap password was supplied. Change the password and remove that file after signing in. Do not reuse demo credentials for a hosted instance.

## Demo fixtures

Use a separate data directory at data/demo. The seed script expects that exact path and refuses to overwrite tenders.json. If records already exist, reuse them or create a separate empty workspace; never delete records just to rerun seeding.

For a fresh demo, start the server on a free loopback port.

POSIX shell:

```sh
DATA_DIR=data/demo PORT=4174 HOST=127.0.0.1 COOKIE_SECURE=0 CARDANO_PREPROD=0 npm start
```

PowerShell:

```powershell
$env:DATA_DIR = 'data/demo'
$env:PORT = '4174'
$env:HOST = '127.0.0.1'
$env:COOKIE_SECURE = '0'
$env:CARDANO_PREPROD = '0'
npm start
```

Sign in using the generated authority credentials. In Accounts, create the following accounts with distinct generated passwords of at least 12 characters:

| Username | Role | Organization |
| --- | --- | --- |
| vendor-a | Vendor | Demo Supplier A |
| vendor-b | Vendor | Demo Supplier B |
| verifier | Verifier | Demo Engineering Review |
| auditor | Auditor | Demo Audit |

Agents with terminal access can use the API instead. POST JSON containing username and password to /api/login, retain the shieldbid_session cookie from Set-Cookie, then POST username, password, role and organization to /api/accounts with that cookie. Set Content-Type: application/json. Read generated credentials only on the host; keep demo passwords in a user-private local file outside Git. Verify the four accounts via authenticated GET /api/accounts and skip accounts that already exist.

Stop the demo server before writing fixtures, then run:

```sh
node scripts/seed-demo.mjs
```

Restart with the same environment. Three fictional tenders should appear, including an awarded water-monitoring project with milestone evidence. The other two deadlines are calculated from seed time. Use separate browser profiles or sign out between roles.

## Verification

Check the actual server port:

```sh
node -e "fetch('http://127.0.0.1:4173/api/health').then(async r=>{if(!r.ok||!(await r.json()).ok)throw Error('Health check failed');console.log('Healthy')}).catch(e=>{console.error(e.message);process.exitCode=1})"
```

Replace 4173 with the selected port. Open the login page, sign in and verify /api/session and /api/tenders with the session cookie. An unauthenticated tender API request should return 401. Health indicates local service availability, not chain connectivity.

If the page returns 404, build the frontend and launch from the repository root. If the port is occupied, choose a free port instead of terminating unrelated services. If login fails, check the selected data directory and bootstrap configuration before changing accounts.

## Compose and hosted deployment

Run docker compose config --quiet, then docker compose up --build -d. Check docker compose ps and the host health endpoint. On the first launch, retrieve the generated password locally using docker compose exec shieldbid cat /data/bootstrap.txt unless you supplied a password.

Use docker compose logs -f shieldbid for diagnostics and docker compose down to stop. Keep the named volume; down -v destroys persisted data. Docker execution remains unverified on the development host.

For a hosted testnet demonstration, use a Linux host with a TLS reverse proxy preserving Host and WebSocket upgrades. Set secure cookies, restrict access to data, maintain encrypted backups and run a single application process. Static-only hosting cannot serve the persistent Node API. Keep the proof server on each bidder's machine. Review [Preprod limits](preprod.md#limits) before exposing the service.
