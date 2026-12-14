# Convert Jest results for RunDiff

The CLI accepts a UTF-8 Jest JSON report from a path or standard input. The converter trims assertion names, checks uniqueness across suites and emits only executed tests in input order. Output contains only name and status.

## Acceptance criteria

A failed assertion remains failed. A pending one produces a warning on stderr. A duplicate name, unknown status, broken suite or output exceeding 2,000 tests or 1 MiB must fail without a partial JSON document.

[Usage and limits](README.md) · [Security](SECURITY.md)
