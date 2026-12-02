# Retail warehouse live workload acceptance — 1 December 2026

- API source: 1ff4dd5776b8cee3272c939a917f9943b3cc7c6f; image sha256:9e407e8c3ac58e2119dfb44b6740af960858c8bbbe77f1fac3a24b6300cb01b7; ECR basic scan COMPLETE, zero reported findings.
- Stack novapharm-staging-enterprise-api-acceptance CREATE_COMPLETE. Task 1f69e8414e2f454e8dac2e34633e1757 in novapharm-staging STOPPED with acceptance container exit code 0.
- CloudWatch receipt: {"status":"retail_queue_workload_acceptance_passed","state":"observed","rowCount":0,"truncated":false,"customerDenied":true,"noWrites":true}.
- Actual production-partition query succeeded through the dedicated ECS task role. No production write, no customer information in log, no persistent service or inbound ingress. The rejected customer scope is a direct service-level test, not an authenticated HTTP denial. Empty queue is not evidence of successful real paid-order processing.
- Entra owner-provided screenshots confirm app assignment required, one individual pilot account assigned, no group assigned, Microsoft Authenticator registered. Security Defaults enabled; application Conditional Access remains report-only. Do not disable tenant-wide protections. Staging OIDC client and transaction key presence confirmed in approved AWS secret metadata check (values not recorded). Actual MFA and role/session issuance remain untested.
- Next: separate HTTPS workforce identity-only proof, followed by distinct durable API/session store and authenticated role acceptance. No production DNS or customer login cutover.
