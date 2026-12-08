# Midnight tender

Compact 0.37.0, language 0.29.

From the repository root run:

```sh
compact compile --skip-zk contracts/midnight/tender.compact contracts/midnight/managed/tender
compact compile contracts/midnight/tender.compact contracts/midnight/managed/tender
```

Only the full compile generates proving keys. Compiler source verification passed; full key generation was blocked by a failure fetching official SRS parameters in WSL. Generated artifacts are not committed.

A deployment stores an issuer secret hash, maximum budget and deadline in immutable ledger state. The issuer registers opaque per-contract vendor keys. Each bidder derives its key and commitment salt from a high-entropy private secret and proves its price is within the budget. After the deadline an authorized nomination discloses one candidate price. Every registered commitment must prove its opening and comparison to that price; losing prices stay private. Equal bids use registration order. A noncooperative vendor or incorrect nomination prevents finalization. This is a fail-closed protocol, not a complete production auction.

The wallet and contract call adapter is not implemented. Do not use local SHA-256 openings as Compact commitments. The bidder secret and issuer secret must be independently generated and retained privately by their respective owners. A trusted issuer checks real-world eligibility.

See root README for remaining integration steps.
