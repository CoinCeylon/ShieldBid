# Draft Preprod integration

This branch is unfinished and is NOT deployable. Main is the tested local procurement application. Do not merge or deploy this branch until the checks below pass.

Implemented as draft code: Midnight wallet/provider sessions, encrypted bid openings, contract deployment and calls, server-side contract identity/state verification, and Cardano escrow transaction construction/signature/confirmation helpers. The Cardano helpers are not yet connected to application routes or UI. No live transaction has been submitted or confirmed.

The SDK install was interrupted after extremely slow registry downloads. package.json and the lockfile remain those of main. To resume, install the following pinned dependencies and commit the resulting lockfile:

npm install --save-exact --ignore-scripts @midnight-ntwrk/compact-runtime@0.22.0 @midnightntwrk/midnight-js-contracts@6.0.0 @midnightntwrk/midnight-js-protocol@6.0.0 @midnightntwrk/midnight-js-utils@6.0.0 @midnightntwrk/midnight-js-types@6.0.0 @midnightntwrk/midnight-js-dapp-connector-proof-provider@6.0.0 @midnightntwrk/midnight-js-indexer-public-data-provider@6.0.0 @midnightntwrk/midnight-js-fetch-zk-config-provider@6.0.0 @midnightntwrk/midnight-js-level-private-state-provider@6.0.0 @meshsdk/core@1.9.0

Resolve the CompiledContract generics, React callback type mismatches, browser WASM bundling and SDK runtime compatibility; verify correct public-state reads. Add atomic mutation coordination for asynchronous chain reads. Connect and test Cardano routes and signing UI, check all transaction datum/signature/confirmation semantics against actual SDK, bind authorization to assigned verifier, and test failure/retry scenarios. Do not expose unsigned transactions or witness sets in public tender responses. Update Docker runtime dependencies and build configuration before deployment.

The Compact contract was fully compiled using 0.37.0, including all five proving keys. Copy the generated compiler, keys and zkir directories from contracts/midnight/managed/tender to public/midnight before building. Public proving artifacts are excluded from Git to avoid a 68 MB commit; generate them locally. The generated runtime JS and verifier keys in contracts/midnight/runtime are compiler output, not secret keys.

This is a draft implementation only, with outstanding typecheck and integration failures. Do not treat wallet connection or a local award as a verified blockchain award. Use only testnet funds and synthetic records.
