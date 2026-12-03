# Security notes

- Synthetic data only. Emails `@example.test`, document numbers `SYN-`, jurisdictions `XA`–`XZ`.
- Env validated at boot with zod; errors name variables, never values. `ALLOW_FAULT_INJECTION=true` with
  `NODE_ENV=production` refuses to start.
- All bodies validated with zod; JSON body and upload limited to 256 KB; upload accepts JSON only.
- Model output is untrusted: schema-validated, grounding-checked, can only escalate the verdict, cannot act.
- Case free text is passed to the model as delimited data, not instructions.
- Logs contain ids and outcomes only. Error envelopes carry a request id; unhandled errors return a generic message.
- `review_events` has a trigger blocking `UPDATE`. In production, revoke `UPDATE`/`DELETE` on it from the app role.
- No auth in this build (single local analyst). See README §12 for the production design.
