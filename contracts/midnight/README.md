# Midnight tender

Compact 0.37.0, language 0.29, runtime 0.22.0.

From the repository root:

```sh
compact compile contracts/midnight/tender.compact contracts/midnight/managed/tender
npm run prepare:midnight
```

Full compilation generated all five proving keys in development. Use the full compile for Preprod; --skip-zk is for source checks only. Generated browser proving assets are excluded from Git; runtime and verifier keys are committed. See [Preprod setup](../../docs/preprod.md) for installation and SRS troubleshooting.

A deployment stores an issuer secret hash, budget, deadline and tender identifier. The issuer registers opaque bidder keys. Each bidder derives a key and commitment salt from a private secret and proves the price is within budget. After the deadline, the issuer nominates a candidate; every committed bidder proves the opening and comparison to that price. Only the candidate price is published on-chain. Equal bids use registration order.

The wallet adapter is in src/midnight-client.ts; server-side verification is in server/midnight.mjs. Retain encrypted private state and distinct issuer/bidder secrets. Never substitute local SHA-256 openings for Compact commitments. A trusted issuer checks qualifications outside the circuit. A noncooperative bidder or incorrect nomination can prevent finalization. Live Preprod deployment and the complete award lifecycle still need end-to-end verification.
