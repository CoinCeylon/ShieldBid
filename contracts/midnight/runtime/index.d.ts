import type * as __compactRuntime from '@midnight-ntwrk/compact-runtime';

export type Witnesses<PS> = {
  issuerSecret(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  vendorSecret(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
}

export type ImpureCircuits<PS> = {
  register(context: __compactRuntime.CircuitContext<PS>, vendor_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  placeBid(context: __compactRuntime.CircuitContext<PS>, amount_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  nominate(context: __compactRuntime.CircuitContext<PS>,
           vendor_0: Uint8Array,
           amount_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  attest(context: __compactRuntime.CircuitContext<PS>, amount_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  finalize(context: __compactRuntime.CircuitContext<PS>): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type ProvableCircuits<PS> = {
  register(context: __compactRuntime.CircuitContext<PS>, vendor_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  placeBid(context: __compactRuntime.CircuitContext<PS>, amount_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  nominate(context: __compactRuntime.CircuitContext<PS>,
           vendor_0: Uint8Array,
           amount_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  attest(context: __compactRuntime.CircuitContext<PS>, amount_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  finalize(context: __compactRuntime.CircuitContext<PS>): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type PureCircuits = {
  issuerKey(secret_0: Uint8Array): Uint8Array;
  bidderKey(address_0: Uint8Array, secret_0: Uint8Array): Uint8Array;
  bidderSalt(address_0: Uint8Array, secret_0: Uint8Array): Uint8Array;
  openingCommitment(amount_0: bigint, salt_0: Uint8Array): Uint8Array;
}

export type Circuits<PS> = {
  issuerKey(context: __compactRuntime.CircuitContext<PS>, secret_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  bidderKey(context: __compactRuntime.CircuitContext<PS>,
            address_0: Uint8Array,
            secret_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  bidderSalt(context: __compactRuntime.CircuitContext<PS>,
             address_0: Uint8Array,
             secret_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  openingCommitment(context: __compactRuntime.CircuitContext<PS>,
                    amount_0: bigint,
                    salt_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  register(context: __compactRuntime.CircuitContext<PS>, vendor_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  placeBid(context: __compactRuntime.CircuitContext<PS>, amount_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  nominate(context: __compactRuntime.CircuitContext<PS>,
           vendor_0: Uint8Array,
           amount_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  attest(context: __compactRuntime.CircuitContext<PS>, amount_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  finalize(context: __compactRuntime.CircuitContext<PS>): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type Ledger = {
  readonly issuer: Uint8Array;
  readonly budget: bigint;
  readonly deadline: bigint;
  readonly tenderTag: Uint8Array;
  eligible: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): bigint;
    [Symbol.iterator](): Iterator<[Uint8Array, bigint]>
  };
  commitments: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): Uint8Array;
    [Symbol.iterator](): Iterator<[Uint8Array, Uint8Array]>
  };
  confirmed: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<[Uint8Array, boolean]>
  };
  readonly registeredCount: bigint;
  readonly bidCount: bigint;
  readonly confirmationCount: bigint;
  readonly nominated: boolean;
  readonly candidate: Uint8Array;
  readonly candidateAmount: bigint;
  readonly finalized: boolean;
}

export declare class Contract<PS = any, W extends Witnesses<PS> = Witnesses<PS>> {
  witnesses: W;
  circuits: Circuits<PS>;
  impureCircuits: ImpureCircuits<PS>;
  provableCircuits: ProvableCircuits<PS>;
  constructor(witnesses: W);
  initialState(context: __compactRuntime.ConstructorContext<PS>,
               issuerHash_0: Uint8Array,
               maxBudget_0: bigint,
               closesAt_0: bigint,
               tag_0: Uint8Array): Promise<__compactRuntime.ConstructorResult<PS>>;
}

export declare function ledger(state: __compactRuntime.StateValue | __compactRuntime.ChargedState): Ledger;
export declare const pureCircuits: PureCircuits;
export declare const expectedVk: Record<string, string>;
export declare const circuitSignatures: __compactRuntime.CircuitSignatures;
export declare const declaredInterfaces: __compactRuntime.DeclaredInterfaces;
