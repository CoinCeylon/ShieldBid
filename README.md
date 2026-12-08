# ShieldBid

Confidential tendering and milestone payments on Midnight and Cardano. Built for UniHack 2026.

[![Midnight](https://img.shields.io/badge/Midnight-Preprod-512D80)](https://midnight.network/)
[![Cardano](https://img.shields.io/badge/Cardano-Preprod-0033AD)](https://cardano.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-Apache%202.0-blue)](LICENSE)

[Getting started](#getting-started) · [How it works](#how-it-works) · [Preprod setup](docs/preprod.md) · [Agent setup](AGENTS.md)

## The problem

When suppliers bid on a project, leaking prices before the deadline gives competing bidders an unfair advantage. After an award, the buyer and supplier also need an agreed record of completed work and released payments.

ShieldBid separates confidential bidding from payment settlement. Midnight verifies bid constraints without publishing private bid prices; Cardano holds and releases test ADA for approved milestones.

## How it works

| Step | Participant | Action |
| --- | --- | --- |
| 1 | Authority | Publishes the scope, budget, eligibility criteria, deadlines and milestone schedule. |
| 2 | Vendor | Submits qualification evidence and, once approved, a sealed bid. |
| 3 | Authority and vendors | Open bids after the deadline, determine the lowest valid bid and finalize the award. |
| 4 | Authority | Funds milestone escrow on Cardano Preprod. |
| 5 | Winning vendor | Registers an evidence fingerprint for the next milestone. |
| 6 | Verifier | Checks the work and evidence, then approves the milestone. |
| 7 | Authority and verifier | Sign the release transaction; the vendor receives test ADA after confirmation. |
| 8 | Auditor | Reviews the award, milestone records and available transaction references. |

For example, a hospital could publish an LKR 12.5 million solar installation tender with delivery, installation and handover milestones allocated 40%, 40% and 20%. The LKR award describes the procurement value; test ADA demonstrates settlement separately.

## Architecture

```mermaid
flowchart LR
    U["Authority / Vendor / Verifier / Auditor"] --> W["React workspace"]
    W --> N["Node.js API"]
    N --> D[("Local JSON records")]
    W --> L["Wallets / local proof service"]
    L --> M["Midnight Preprod"]
    M --> I["Midnight indexer"]
    I --> N
    N --> C["Cardano Preprod provider"]
    C --> E["Milestone escrow"]
    L -. "Transaction signatures" .-> W
```

**Midnight:** Compact circuits register opaque bidder keys, check eligibility and budget constraints, and store commitments. Once bidding closes, the issuer nominates a candidate. Every committed bidder proves the candidate is no worse than their opening; registration order breaks ties. Only the candidate price is published on-chain.

**Cardano:** An Aiken validator holds an ADA-only output for each milestone. Release requires distinct authority and verifier signatures and payment to the bound vendor key. The application verifies the Midnight award and records confirmed Cardano transactions. The validator does not independently read Midnight state.

**Application:** The Node API manages accounts, qualifications, bid openings, evidence fingerprints and the local event log. The server learns revealed prices after the deadline; losing prices are omitted from public API views. Original evidence files are shared separately.

## Getting started

The local walkthrough requires no wallet, provider credentials or blockchain compiler.

### Node.js

Install Git and Node.js 24 with npm:

```sh
git clone https://github.com/CoinCeylon/ShieldBid.git
cd ShieldBid
npm ci --ignore-scripts
npm test
npm run build
npm start
```

Open [http://localhost:4173](http://localhost:4173). Sign in as `admin` using the generated password in `data/bootstrap.txt`, or the initial password you supplied through `AUTH_BOOTSTRAP_PASSWORD`. Change the password and remove the bootstrap file after signing in.

### Docker Compose

With Docker running, use the same checkout:

```sh
docker compose up --build -d
docker compose exec shieldbid cat /data/bootstrap.txt
docker compose logs -f shieldbid
```

The default address is the same. The named volume persists accounts and tenders. Use `docker compose down` to stop without deleting data. Set `SHIELDBID_PORT` in `.env` if port 4173 is occupied. Container execution remains unverified; the Node route has been tested.

### Evaluator walkthrough

1. In **Accounts**, create two Vendor accounts, a Verifier and an Auditor.
2. Publish a local walkthrough tender with enough time for qualification and bidding.
3. Sign in as each vendor, submit evidence, obtain authority approval and place a bid. Retain each vendor's browser storage.
4. After the deadline, reveal both bids, finalize the award and submit milestone evidence as the winner.
5. As the verifier, check the evidence and approve it. Return to the authority to record a simulated release, then review the result as the auditor.

For a quicker demonstration, load the [synthetic demo fixtures](docs/setup.md#demo-fixtures). For wallet-backed transactions, follow the [Preprod guide](docs/preprod.md).

### Set up with a coding agent

Give a terminal-enabled coding agent this repository and the following instruction:

> Read AGENTS.md. Set up ShieldBid on this machine, run the checks, load the isolated demo fixtures and open the application. Leave existing data untouched. Report the URL and any steps requiring my wallet or provider credentials.

The agent can install, configure, build and start the local workspace. Preprod requires human-controlled funded testnet wallets and transaction approvals.

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 7 |
| Server and storage | Node.js 24, JSON files |
| Private bids | Midnight.js 6.0.0, Compact 0.37.0, runtime 0.22.0 |
| Escrow | Cardano Plutus V3, Aiken 1.1.24, Mesh SDK 1.9.0 |
| Packaging | Docker Compose |

## Repository layout

```text
src/                  React workspace and wallet integrations
server/               API, authentication, tender rules, chain adapters
contracts/cardano/    Aiken validator and compiled blueprint
contracts/midnight/   Compact source and generated runtime
scripts/              Demo fixtures and Midnight artifact preparation
test/                 Domain, HTTP, wallet and contract checks
docs/                 Setup and Preprod deployment guides
```

## Verification and scope

The local procurement flow, production build, browser SDK import and 12 automated tests have passed. Both contracts have been compiled, including Midnight proving keys. Live Preprod deployment, escrow funding and release have not yet been verified end to end.

The application supports one procurement authority. The local audit log is hash-linked but can be rewritten by the host operator. Qualification relies on a trusted issuer, and every committed bidder must cooperate to finalize the award. Escrow has no refund or dispute path. Use synthetic records and testnet assets only.

## License

[Apache License 2.0](LICENSE). Third-party UI attribution is recorded in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
