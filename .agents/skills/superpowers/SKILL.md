---
name: superpowers
description: Enforce a structured workflow—outline a concise plan before coding, write or run relevant tests, and review the final git diff against requirements before finishing.
---

# Superpowers — Structured Engineering Workflow

Follow a disciplined plan-test-verify workflow for non-trivial changes.

## Workflow

1. **Plan First:** Before editing code, outline a concise, step-by-step plan naming the files to modify, key behaviors, and how you will verify them.
2. **Test-Driven / Verified Implementation:**
   - Write or update relevant tests covering the new or fixed behavior.
   - Run the targeted tests (and any affected suite) after your final edit and observe them pass.
3. **Final Diff Review:**
   - Run `git diff` and check every changed file against the user's requirements.
   - Confirm no unintended edits, debug statements, or regressions remain.
4. **Evidence-Based Reporting:** Only report file paths, symbol names, and test results directly observed in tool output after your final edit.
