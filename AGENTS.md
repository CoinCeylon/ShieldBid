# ShieldBid

For setup requests, execute the relevant procedure rather than returning installation instructions. Default to an isolated local walkthrough unless the user requests Preprod.

## Setup

1. Inspect the OS, shell, disk space, Git, Node.js and npm. Use the existing checkout if present; otherwise clone https://github.com/CoinCeylon/ShieldBid.git into a user-approved workspace. Read package.json, .env.example and [docs/setup.md](docs/setup.md). Check Git status and preserve existing changes.
2. Use Node.js 24 and the committed lockfile. Run `npm ci --ignore-scripts`, `npm test` and `npm run build`. Diagnose actual failures before proceeding. Keep the pinned SDK versions and lockfile intact.
3. Select a free loopback port and unused data directory. Follow [docs/setup.md](docs/setup.md) to configure and start the server. Use Compose when requested or already available. Preserve existing .env, accounts, volumes and tender records.
4. For an evaluator demo, follow [Demo fixtures](docs/setup.md#demo-fixtures): create four participant accounts and seed three synthetic tenders in data/demo. Reuse existing demo records instead of overwriting them.
5. Verify HTTP 200 at /api/health with ok: true, the login page, an authenticated authority session and the intended records at /api/tenders. If browser access is available, sign in and inspect the workspace. Leave the verified server running. Report the URL, data directory, local credential retrieval method, test/build results and exact stop command. Keep passwords and tokens out of chat and logs.

## Preprod

For wallet connection, contract deployment, on-chain bids or escrow release, read [docs/preprod.md](docs/preprod.md) and the relevant contract README. Complete local setup first, compile and verify full Midnight artifacts, configure the providers and start a bidder-controlled proof service where needed.

The operator creates provider accounts, enters credentials locally, unlocks wallets and approves transaction signatures. Guide those steps without requesting recovery phrases or private keys. Use separate testnet wallets and synthetic data; never enable mainnet or spend real funds.

Verify authenticated network configuration before creating a Preprod tender. Record the actual contract address, confirmed award, funding hash and release hash in the acceptance procedure. A wallet connection, successful build or local settlement does not prove chain execution. Report verified results and remaining blockers separately.

## Repository changes

- Tender rules and authorization live in server/domain.mjs and server/index.mjs; wallet and proof adapters are in src/ and server/. Inspect these before changing the workflow.
- Preserve the distinction between local and Preprod tenders, deadline checks, authorization, private openings and escrow confirmation.
- Keep generated proving artifacts, .env, wallet state and data outside Git. The committed runtime and Cardano blueprint are intentional.
- Use existing React components and CSS. Add dependencies only when necessary. Keep Docker optional for local setup and avoid introducing CI/CD.
- For contract or transaction changes, run the relevant compiler/tests and Preprod acceptance procedure. For other code changes, run npm test and npm run build.
- Follow [RezSat engineering style](https://github.com/RezSat/agent-skills/blob/main/skills/rezsat/engineering-style/SKILL.md) for code, documentation and natural descriptive commit messages. Commit or push only when requested.
