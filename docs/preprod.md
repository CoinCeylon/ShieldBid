# Preprod setup

Use this guide for wallet-backed tender commitments, award verification and Cardano escrow. The integrations compile and pass local checks; the full live transaction sequence remains unverified.

## 1. Prepare contracts

Install Compact on Linux or WSL using the [official guide](https://docs.midnight.network/getting-started/installation). Pin compiler 0.37.0 (language 0.29, runtime 0.22.0). From the repository root:

```sh
compact update 0.37.0
compact compile contracts/midnight/tender.compact contracts/midnight/managed/tender
npm run prepare:midnight
```

The full compile needs official SRS parameters. If downloading inside WSL fails, retrieve them from the official Midnight SRS host on the host machine, verify published SHA-256 checksums and set MIDNIGHT_PP to the directory accessible inside WSL. A --skip-zk compile does not generate proving keys.

The preparation script copies runtime/verifier keys into contracts/midnight/runtime and browser artifacts into public/midnight. Confirm the manifest and all five proving and verifier keys exist before building. Keep generated proving assets out of Git.

The Cardano blueprint is committed. If the validator changes, use Aiken 1.1.24:

```sh
cd contracts/cardano
aiken check
aiken build
cd ../..
```

See the [Midnight](../contracts/midnight/README.md) and [Cardano](../contracts/cardano/README.md) contract documentation.

## 2. Configure providers

Create a Midnight Preprod project at [Blockfrost](https://blockfrost.io/). Enter its project ID in a local .env (copy .env.example if needed).

```dotenv
MIDNIGHT_BLOCKFROST_PROJECT_ID=
CARDANO_PREPROD=1
CARDANO_BLOCKFROST_PROJECT_ID=
CARDANO_KOIOS_TOKEN=
```

| Variable | Requirement |
| --- | --- |
| MIDNIGHT_BLOCKFROST_PROJECT_ID | Required for the configured Midnight indexer |
| CARDANO_PREPROD | Set to 1 to enable escrow |
| CARDANO_BLOCKFROST_PROJECT_ID | Optional Cardano Preprod project; defaults to public Koios |
| CARDANO_KOIOS_TOKEN | Optional Koios authentication |

The server proxies Midnight HTTPS and WebSocket requests; the project ID stays on the server. Never commit credentials or expose them in browser bundles. Check [Midnight network reference](https://docs.midnight.network/relnotes/network) and provider documentation if endpoints change.

## 3. Prepare wallets

Install a compatible [Lace wallet](https://www.lace.io/). Select Preprod, not Preview or Mainnet. Use one active Midnight wallet extension per browser profile and separate participant profiles.

- Midnight: fund the authority and vendors with test NIGHT and spendable DUST. See [wallet funding](https://docs.midnight.network/guides/acquire-tokens).
- Cardano: use a CIP-30 wallet supporting [CIP-142](https://cips.cardano.org/cip/CIP-0142). Use distinct authority, verifier and recipient payment keys. Fund the authority with [test ADA](https://docs.cardano.org/cardano-testnet/tools/faucet/) for escrow, fees and separate collateral.
- Proof service: start the pinned server on each bidder-controlled machine with Docker running. Configure the wallet to use http://localhost:6300.

```sh
docker compose --profile midnight up -d midnight-proof
docker compose logs midnight-proof
```

The proof server image is pinned to 9.0.2. Check compatibility with the wallet and network. Keep private witnesses away from untrusted proving services. Only wallet owners should enter passphrases and approve signatures.

## 4. Build and verify configuration

```sh
npm ci --ignore-scripts
npm test
npm run build
npm start
```

For Compose, ensure public/midnight is populated before docker compose up --build -d. Sign in as authority. Authenticated GET /api/midnight/config must return proxy URLs and the artifact manifest hash; GET /api/cardano/config must return {"enabled":true}. These indicate configuration, not live chain confirmation.

The tender creation form should now offer Preprod mode. If unavailable, check environment variables, the artifact manifest and server restart. Use the local walkthrough while awaiting wallet funding or provider access.

## 5. Live acceptance procedure

1. Create a Preprod tender with sufficient time for deployment, qualification and bidding. Unlock the Midnight workspace with a private-state passphrase of at least 16 characters. Deploy the contract and verify the linked address. The server checks verifier keys, tender identity, budget and deadline.
2. Each vendor uses their own account, wallet profile and private-state passphrase, submits eligibility evidence, and has their opaque bidder key registered by the authority. Approve qualifications and submit sealed bids before the deadline.
3. After the deadline, each bidder reveals the saved opening to the application. The authority nominates the lowest valid bid (ties use registration order). Each committed bidder uses Prove award comparison. Finalize the award after every proof is confirmed.
4. The authority, independent verifier and winning vendor bind distinct Cardano payment keys by signing ownership challenges. Choose total test ADA (at least 3 ADA per milestone after proportional allocation). Prepare, review, sign, submit and confirm funding.
5. The winning vendor submits an evidence fingerprint. The assigned verifier checks the evidence file and approves the next milestone. The authority prepares the release. Authority and verifier sign the same transaction body.
6. Submit and check chain confirmation before recording payment. Repeat in milestone order. Review award and transaction references as the auditor.

Record the Midnight contract address, finalized state, Cardano funding hash and confirmed release hashes. Verify them against the appropriate network before claiming a live integration pass. Local SHA-256 commitments are not interchangeable with Compact commitments.

## Limits

Use synthetic records and testnet tokens only. The server receives bid openings after closing, and the trusted issuer verifies real-world eligibility outside the circuit. Every committed bidder must participate; an absent bidder can block the award. Losing browser storage or the private-state passphrase may make bids unrecoverable.

The award-to-escrow link is verified by the application rather than a trustless bridge. The Cardano validator has no refund or dispute mechanism. Test ADA is separate from LKR contract value. The local log is not immutable. Sessions are lost on restart and the authority controls account enrollment.

Before real procurement deployment, add recovery, dispute resolution and cancellation rules, stronger account management, organization isolation where required, durable audit anchoring and independent security review.
