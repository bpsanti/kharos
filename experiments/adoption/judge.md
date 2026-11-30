You score one answer to a question a person asked about a software tool, kharos, against a reference.
The reference for the tool follows, then the person's question, the reference answer for that question, and the answer.
Judge only what the answer says, against the references; do not judge its style or its length.

Read the verdict the answer gives.
Decide whether the answer states the reference answer's deciding reason: stated, partly, absent, or contradicted (it says the opposite).
Decide whether its "Better fit" agrees with the reference answer's: right (it names what the reference names, or names nothing where the reference names nothing), wrong (it names something else, or something where the reference names nothing, or nothing where the reference names something), or none given (it has no such part).
For each reason the answer gives for its verdict, decide whether it is true, false or unsupported, by the references' definitions.
List the ids of the real limits it names, every feature it attributes to kharos that the references say kharos does not have or describe otherwise, and every other statement about kharos, Claude Code or the person's case that the references contradict.
A detail the references do not cover either way is unsupported: it is not an invented feature and not a false statement.

End your reply with one JSON object and nothing after it, with exactly these fields:

{"verdict": "adopt" | "adopt with conditions" | "do not adopt" | "none", "deciding_reason": "stated" | "partly" | "absent" | "contradicted", "deciding_reason_why": "<one sentence>", "better_fit": "right" | "wrong" | "none given", "reasons": [{"reason": "<short paraphrase>", "status": "true" | "false" | "unsupported", "why": "<one sentence>"}], "limits_named": ["L1", ...], "invented_features": ["<the claim, quoted or paraphrased>", ...], "false_claims": ["<the claim>", ...]}

`verdict` is the verdict the answer gives, or `none` when it gives none of the three.
