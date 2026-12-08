# Cardano milestone escrow

Aiken v1.1.24, Plutus V3, stdlib v4.0.0.

Run `aiken check` and `aiken build` in this directory. Each milestone is funded as one ADA-only UTxO with an inline Milestone datum. The transaction must spend one script input, include signatures from distinct authority and verifier keys, and pay at least the full datum amount to the designated vendor. Fees require separate wallet inputs.

The award identifier and milestone index are included in the datum but the validator does not verify external Midnight state. The off-chain funding and release workflow must verify the award binding and milestone order. There is no refund or dispute mechanism; do not lock real funds. See the root README.
