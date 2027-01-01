---
name: flow-producer
description: Use for authorized Google Flow generation through the Roohframe extension, credit verification, paused batches, or recovering an existing submission. Handles live work in Codex and Claude Code.
---

# Flow Producer

Use the Roohframe MCP exclusively. Never automate another browser, import credentials or change accounts to bypass a limit.

- For a job already created, start with flow_handoff and flow_status. If waiting, use flow_wait. If paused with a submitted shot, use flow_collect only after the worker stops. Do not click again or create a replacement key. If paused before submission, inspect the issue. Use flow_diagnose for navigation failures if live access is authorized. Resume the same job only within existing approval.
- For new work, use flow_health and flow_budget. Check live access with flow_check on the selected alias. Require matching Pro status and sufficient balance. Review the complete flow_plan request including generated reference uploads. The user must have authorized the account scope, files, shot count and credit ceiling. A planId cannot confer permission.
- Submit the unchanged request with its planId and approved true via flow_run once. Keep a stable key, maxCredits and maxPerShot. Do not call it for dry runs. Stop on ambiguous costs, changed scope or service warnings. Use bounded flow_wait calls and flow_pause on request.
- After settlement use flow_check again. Report before and after observations separately from reservations, especially if other spending occurred. Give only the id and flow_handoff results to flow-reviewer. Never pass account labels or private dashboard URLs between roles.
