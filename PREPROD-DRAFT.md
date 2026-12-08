# ShieldBid Preprod integration

The application has two isolated tender modes:

- Local walkthrough: no credentials, no blockchain transactions; settlements are explicitly simulated.
- Preprod: the application requests real wallet-backed Midnight and Cardano transactions. It refuses to finalize a Preprod award until the configured Midnight indexer confirms the matching contract and finalized candidate. Cardano payments require a verified award, bound participant payment keys, and a confirmed escrow transaction.

## Configure a testnet deployment

1. Build full Midnight artifacts with Compact 0.37.0 and run npm run prepare:midnight. Generated proving artifacts are intentionally not checked into Git. The local development drive already holds the compiled artifacts.
2. Create a **Midnight Preprod** project at https://blockfrost.io/ and put the project ID in .env as MIDNIGHT_BLOCKFROST_PROJECT_ID. The legacy Midnight-hosted Preprod endpoints were retired on 9 October 2026. The authenticated application proxy handles the current Blockfrost HTTPS and WebSocket endpoints; the project ID is not sent to the browser.
3. Set CARDANO_PREPROD=1. Optionally configure CARDANO_BLOCKFROST_PROJECT_ID for a separate Cardano Preprod project, or CARDANO_KOIOS_TOKEN for Koios. The default Cardano provider is the public Preprod Koios endpoint.
4. Build and launch: npm ci --ignore-scripts; npm run build; npm start. Or run docker compose up --build -d. For Docker ensure the generated public/midnight directory exists before building.
5. Configure Lace for Midnight Preprod, funded with test NIGHT and spendable DUST. Use a bidder-controlled proving service, not a remote shared proving service. For Cardano use a CIP-142-capable wallet set to Preprod, not Preview; the authority needs enough test ADA for all milestones, fees and collateral. Use separate payment keys for the authority, verifier and winning vendor.

Never commit .env, private keys, recovery phrases, or wallet state.

## Live acceptance procedure (requires funded wallets)

- Authority creates a Preprod tender with enough time for the deployment and bids, unlocks local encrypted private state and deploys the contract. Server verifies the on-chain verifier keys, tender ID, budget and deadline.
- Each vendor uses its own account and wallet profile, unlocks local private state and submits eligibility evidence. Authority verifies documents offline and registers the opaque eligible bidder key on Midnight before approval. Vendor submits a private-price commitment before the deadline.
- After the deadline, all vendors reveal their saved openings to the application (not before; public tender responses omit losing prices). Authority nominates the lowest price, breaking ties by on-chain registration order. All vendors attest their comparisons; authority finalizes. Server independently verifies the finalized contract state.
- Authority, independent verifier and awarded vendor each bind a distinct Cardano payment key by signing a fresh challenge. Authority chooses total test ADA, allocated proportionally to the LKR milestone schedule. Prepare, review, sign, submit and confirm funding.
- Winning vendor registers evidence. The assigned verifier checks the file and approves the next funded milestone. Authority prepares the payment; authority and verifier each sign the same transaction body. Authority submits it and records the release only after confirmation.
- Auditor observes public tender records, award, milestone state, and transaction hashes.

Use browser profiles to isolate wallet accounts and retain private state. Losing a private-state passphrase or browser storage can make a bid unrecoverable. All committed bidders must participate in finalization; a noncooperative bidder can block an award. The server learns opening prices after the deadline; the public API and Midnight ledger do not disclose losing amounts. Qualification checks rely on a trusted human issuer. Escrow binding is an application-level attestation, not a trustless cross-chain bridge. There is no dispute or refund path. Use only synthetic procurement data and testnet assets.

## Validation scope

The blockchain routes are development code. A build/test pass does not establish a successful testnet payment. Record actual contract addresses and transaction hashes during the live acceptance procedure before claiming end-to-end blockchain operation. No live confirmations are included in source control.
