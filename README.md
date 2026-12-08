# ShieldBid

A local procurement prototype demonstrating sealed bids, deterministic award selection and milestone accounting. It is not yet connected to Midnight or Cardano.

## Run

Node.js 24 and npm:

```sh
npm ci
npm test
npm run build
npm start
```

Open http://localhost:4173.

Or run `docker compose up --build`. The Compose configuration binds to loopback and persists data in a named volume. No database service or CI pipeline is required.

## Workflow

Create a tender with bidding and reveal windows. Switch to Vendor, submit a bid, retain its browser opening, and reveal it after bidding closes. The authority finalizes once all bids have opened or the reveal deadline passes. The verifier approves milestones; the authority records simulated releases in order. The audit view exposes hash-linked local events.

## Trust model

The browser sends a SHA-256 commitment with a random 256-bit nonce rather than the price before the deadline. The opening is saved in browser local storage; use synthetic bids only. After reveal the server sees prices. Losing prices are omitted from the public API, not hidden from the server operator. A vendor can refuse to reveal and be excluded. Vendor names and role switching are demonstration identities, not authentication or eligibility credentials. The local audit log is not a blockchain; the operator can rewrite it. Settlement is accounting only, not custody or a transfer. Do not expose this prototype to the public Internet or use it for real tenders.

Next: authenticated eligibility proofs and commitment registration on Midnight, signed cross-chain award attestation, and an Aiken escrow validator on Cardano Preprod.

## Third-party UI

Status indicator adapted from [shadcnblocks/status](https://layro.dev/@shadcnblocks/status) v1.0.0, MIT. Adapted to native CSS and a span to avoid Tailwind and shadcn dependencies. See THIRD_PARTY_NOTICES.md.
