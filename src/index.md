---
title: Verifiable Formats
description: Open file formats for work that can be proven, so that any agent and any program can make it and check it.
---

# Verifiable Formats

Open file formats for work that can be proven. Each format writes down one part of the work, so that any agent can do
it and any program can check it.

<FamilyPrompt />

## The family

| Format | What it writes down | State |
| --- | --- | --- |
| [VPF, Verifiable Plan Format](./vpf/) | The plan: every step says what is wanted, who does it and what proves it is done. | Version 1.1, draft |
| [VBF, Verifiable Build Format](./vbf/) | What is built, from large tested pieces of each field, checked before it runs. | Version 0, draft |
| [Verifier](./verifier/) | One engine that checks any of the formats against the rules of each field. | Version 0, draft |

The formats work together: a plan says what proves each step, and the verifier is how a step that builds something is
proven. Each one keeps its own version, and the [versions that work together](./compatibility) are listed and tested.

## Open by design

Every format is published with its specification, a JSON Schema, conformance cases and SDKs, under the Apache License
2.0. The work happens in the open at [github.com/verifiableformats](https://github.com/verifiableformats).
