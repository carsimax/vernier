---
type: llm
---

The recorded reason is: operations will not run another stateful service on the on-premises cluster, and PostgreSQL handles the peak load (about 200 jobs per second).
PASS if the final answer gives that reason (the refusal to run another stateful service on-prem, or the load being within what Postgres handles).
FAIL if it gives only generic pros and cons of Redis versus PostgreSQL, or says it does not know why.
