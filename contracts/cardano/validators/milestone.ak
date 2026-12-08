use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{
  Script, VerificationKey, from_script, from_verification_key,
}
use cardano/assets
use cardano/transaction.{Input, NoDatum, Output, OutputReference, Transaction}

pub type Milestone {
  authority: VerificationKeyHash,
  verifier: VerificationKeyHash,
  vendor: VerificationKeyHash,
  award: ByteArray,
  index: Int,
  lovelace: Int,
}

fn release_allowed(
  d: Milestone,
  own_ref: OutputReference,
  tx: Transaction,
) -> Bool {
  expect Some(own) = transaction.find_input(tx.inputs, own_ref)
  let script_inputs = list.filter(
    tx.inputs,
    fn(input) {
      when input.output.address.payment_credential is {
        Script(_) -> True
        VerificationKey(_) -> False
      }
    },
  )
  // A single script input prevents one payout from satisfying multiple escrows.
  and {
    d.authority != d.verifier,
    d.authority != d.vendor,
    d.verifier != d.vendor,
    d.index >= 0,
    d.lovelace > 0,
    list.has(tx.extra_signatories, d.authority),
    list.has(tx.extra_signatories, d.verifier),
    list.length(script_inputs) == 1,
    own.output.value == assets.from_lovelace(d.lovelace),
    list.any(
      tx.outputs,
      fn(output) {
        output.address.payment_credential == VerificationKey(d.vendor) && assets.lovelace_of(
          output.value,
        ) >= d.lovelace
      },
    ),
  }
}

validator milestone {
  spend(
    datum: Option<Milestone>,
    _redeemer: Data,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    expect Some(d) = datum
    release_allowed(d, own_ref, tx)
  }

  else(_) {
    fail
  }
}

const authority = #"11111111111111111111111111111111111111111111111111111111"

const verifier = #"22222222222222222222222222222222222222222222222222222222"

const vendor = #"33333333333333333333333333333333333333333333333333333333"

const script = #"44444444444444444444444444444444444444444444444444444444"

const ref =
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: 0,
  }

const datum =
  Milestone {
    authority,
    verifier,
    vendor,
    award: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    index: 0,
    lovelace: 5_000_000,
  }

fn sample(
  signers: List<VerificationKeyHash>,
  amount: Int,
  payee: VerificationKeyHash,
) -> Transaction {
  let input = Input {
    output_reference: ref,
    output: Output {
      address: from_script(script),
      value: assets.from_lovelace(5_000_000),
      datum: NoDatum,
      reference_script: None,
    },
  }
  let payout = Output {
    address: from_verification_key(payee),
    value: assets.from_lovelace(amount),
    datum: NoDatum,
    reference_script: None,
  }
  Transaction {
    ..transaction.placeholder,
    inputs: [input],
    outputs: [payout],
    extra_signatories: signers,
  }
}

test accepts_authorized_full_payment() {
  release_allowed(datum, ref, sample([authority, verifier], 5_000_000, vendor))
}

test rejects_missing_verifier() {
  !release_allowed(datum, ref, sample([authority], 5_000_000, vendor))
}

test rejects_wrong_recipient() {
  !release_allowed(
    datum,
    ref,
    sample([authority, verifier], 5_000_000, authority),
  )
}

test rejects_underpayment() {
  !release_allowed(datum, ref, sample([authority, verifier], 4_999_999, vendor))
}

test rejects_double_satisfaction() {
  let tx = sample([authority, verifier], 5_000_000, vendor)
  expect [input] = tx.inputs
  let duplicate = Input {
    ..input,
    output_reference: OutputReference { ..ref, output_index: 1 },
  }
  !release_allowed(datum, ref, Transaction { ..tx, inputs: [input, duplicate] })
}
