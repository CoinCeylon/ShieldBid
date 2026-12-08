# ShieldBid

Confidential tender and milestone management for a single procurement authority. The local workspace supports authenticated vendors, sealed commitments, deterministic evaluation, milestone evidence and an audit trail. The repository also contains Cardano and Midnight contracts; the wallet-backed Preprod transaction routes are implemented and build-tested, but live transactions require network credentials and funded wallets. See PREPROD-DRAFT.md for setup and acceptance steps.

## Run the application

Requirements: Node.js 24, npm, Git. No wallet, API key, compiler or test tokens are needed for the local workflow.

```sh
npm ci
npm test
npm run build
npm start
```

Open http://localhost:4173. On first startup the server creates an authority account (`admin`) and writes its generated password to `data/bootstrap.txt` unless `AUTH_BOOTSTRAP_PASSWORD` is provided. Read the file on your own machine, sign in, change the password and remove the bootstrap file. Create separate Vendor, Verifier and Auditor accounts in Accounts. No default password is committed.

Use distinct browser profiles or sign out between roles. If upgrading from the unauthenticated prototype, use a new DATA_DIR for a fresh demonstration. Old prototype tenders lack authenticated ownership and must not be treated as verified records.

## Docker Compose

Requires Docker Engine/Desktop with Compose. Build manually; no CI service is required.

```sh
docker compose up --build -d
docker compose exec shieldbid cat /data/bootstrap.txt
docker compose logs -f shieldbid
docker compose down
```

The app is bound to loopback on port 4173 (override with SHIELDBID_PORT). The named volume retains accounts and tender records across restarts. Do not use `down -v` unless intentionally deleting all records. If the Node server already uses port 4173, stop it before Compose or use a different host port.

The optional Midnight proving service runs on a bidder-controlled machine:

```sh
docker compose --profile midnight up -d midnight-proof
```

Configure Lace to use http://localhost:6300. The image is pinned to 9.0.2. Container execution has not been verified on the development machine because the Docker engine was stopped.

## Workflow

1. Authority creates vendor, verifier and auditor accounts.
2. Authority publishes a tender with a project scope, category, eligibility criteria, fixed budget, submission windows and a custom milestone allocation totaling 100%.
3. Vendors submit registration details and an evidence fingerprint, then receive an eligibility decision from the authority before bidding. Qualified vendors submit browser-generated SHA-256 commitments; price and nonce stay in that browser until reveal.
4. Vendors reveal their saved openings after the bid deadline. The authority finalizes when all have revealed or the reveal period expires. Lowest valid revealed bid wins; ties use commitment hash.
5. Winning vendor registers a milestone document fingerprint. The original file stays with the vendor and must be shared separately with the verifier.
6. Verifier compares the supplied evidence file to its registered SHA-256 fingerprint and reviews the work before approving the milestone. Authority records a simulated release. Milestones are processed in order.
7. Auditor can inspect the award, milestones and local hash-linked event log.

The wallet buttons request the connected Preprod addresses using CIP-30/CIP-142 (Cardano) and the Midnight DApp Connector API. In local walkthrough mode the sidebar connection does not submit or sign transactions. Preprod tenders use the dedicated contract and escrow controls. Cardano requires CIP-142 to distinguish Preprod from Preview. Connecting a wallet is not the same as authenticating an account.

## Compile contracts locally

Cardano: Aiken v1.1.24, Plutus V3, stdlib v4.0.0.

```sh
cd contracts/cardano
aiken check
aiken build
```

The generated blueprint is plutus.json. Each escrow input represents one milestone with an exact ADA amount. The validator requires distinct authority/verifier signatures, pays the designated vendor, and restricts transactions to one script input to prevent double satisfaction. It has no refund/dispute path; use test ADA only. The award identifier is metadata until the application verifies a Midnight award and binds it to the funding transaction.

Midnight: Compact 0.37.0 (language 0.29, runtime 0.22.0), Linux/WSL. Follow the [official installation guide](https://docs.midnight.network/getting-started/installation) and pin the compiler:

```sh
compact update 0.37.0
compact compile --skip-zk contracts/midnight/tender.compact contracts/midnight/managed/tender
compact compile contracts/midnight/tender.compact contracts/midnight/managed/tender
```

The first command compiles without proving keys; the second full compile requires access to https://srs.midnight.network. Generated Midnight artifacts are excluded from Git. Do not deploy a skip-zk build.

The Compact contract has one deployment per tender. The issuer registers opaque bidder keys before the deadline. Bids prove eligibility and budget constraints and store commitments. After closing, the issuer nominates one candidate and publishes the proposed price. Every committed bidder proves the candidate is no worse than their private opening (registration order breaks ties); only the candidate price is disclosed. Finalization requires all bidders to confirm. An incorrect nomination or a noncooperative bidder can block finalization; a cancellation/re-nomination protocol is needed before real tenders. A trusted issuer must check actual registration and qualifications outside the circuit.

The local SHA-256 workflow and Compact persistent commitments are separate protocols. Local records are not on-chain proofs and must not be promoted into an on-chain award without verifying the actual chain state.

## Testnet deployment prerequisites

See [Midnight's network reference](https://docs.midnight.network/relnotes/network), [wallet funding](https://docs.midnight.network/guides/acquire-tokens), [Cardano faucet](https://docs.cardano.org/cardano-testnet/tools/faucet/) and [CIP-142](https://cips.cardano.org/cip/CIP-0142).

- Cardano Preprod wallet(s) for the authority, independent verifier and recipient, with test ADA and suitable collateral.
- Midnight Preprod wallet(s) with tNIGHT registered to generate tDUST.
- Bidder-controlled proof server (9.0.2) and network-compatible Midnight.js 6.0.0 / Compact runtime 0.22.0.
- Hosted Cardano Preprod provider and Midnight indexer/node endpoints; keep server credentials outside Git.
- Compiled contract artifacts including Midnight proving/verifying keys.
- Configure the current Preprod indexer and funded wallets, then perform the live acceptance procedure in PREPROD-DRAFT.md. The implementation has passed a local build and tests but has no verified live transaction yet.

Never put wallet seeds, private keys or provider credentials in source, browser bundles or issue reports.

## Deployment configuration

Copy .env.example to .env for Compose interpolation. For direct Node startup, set environment variables in the shell (Node does not automatically load .env in the current start script).

| Variable | Default | Purpose |
| --- | --- | --- |
| HOST | 127.0.0.1 | Node listen address; Compose sets 0.0.0.0 inside its container |
| PORT | 4173 | Node port |
| SHIELDBID_PORT | 4173 | Compose host port |
| DATA_DIR | data | Persistent account and tender directory |
| AUTH_BOOTSTRAP_PASSWORD | generated | Optional first-start password, at least 12 characters |
| COOKIE_SECURE | 0 | Set to 1 when served behind HTTPS |

For a hosted deployment, use a Linux VPS with Docker Compose, a TLS reverse proxy preserving the Host header, secure cookies, access-restricted persistent storage, encrypted backups, and monitoring. Keep the proof server local to each bidder. The server uses one process with a single JSON writer; do not scale it to multiple replicas. Vercel static hosting alone is not sufficient for this persistent Node service.

## Security and release status

This is a testnet-oriented development project, not a production financial service. Passwords are scrypt-hashed, sessions are random and HttpOnly/SameSite, and actions are authorized on the server. Sessions are lost on restart. The authority controls local account enrollment. The local database is not tamper-proof and the operator can read revealed bid prices and rewrite data. Public API views omit losing prices, not vendor identities. Local browser openings are not encrypted; clearing storage destroys them. Use synthetic records. The document fingerprint is evidence of file identity, not proof of work quality.

Before production: implement on-chain transactions and award verification, encrypted witness storage, independent credential issuance, recovery/dispute and cancellation rules, audit-log anchoring, account revocation/reset, organization isolation if multi-tenant, a security review, and live end-to-end verification. Mainnet and real funds are out of scope for the hackathon.

## Third-party UI

Status indicator adapted from [shadcnblocks/status](https://layro.dev/@shadcnblocks/status) v1.0.0, MIT. Native CSS adaptation avoids extra dependencies. See THIRD_PARTY_NOTICES.md.

## Integration development checkpoint

The local workflow on main is tested; Preprod transaction integration remains unfinished. The integration is gated by operator configuration; see PREPROD-DRAFT.md for the remaining live acceptance steps. Do not enable real payments.

Compact 0.37.0 successfully compiled the tender-bound contract with all five proving keys. If WSL cannot download SRS files, download the official SRS files on the host, validate SHA-256 against the Midnight Foundation SRS catalog, and set MIDNIGHT_PP to their directory inside WSL before running the full compiler command. Generated artifacts remain outside source control.
