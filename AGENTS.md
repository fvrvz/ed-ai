# Agent Engineering Guidelines (EdAI)

## 1. Tooling & Token Efficiency
- **MCP First:** Prefer available MCP tools/servers before falling back to manual shell scripts or workarounds.
- **Optimize Token Usage:** Search/locate with targeted `grep`/`rg` before reading files; read only the relevant line ranges (avoid reading entire large files).
- **Minimal Comments:** Do not add unnecessary or obvious comments; only document non-obvious *why* decisions or public API contracts.

## 2. Latest Docs & Best Practices
- Always follow the latest official docs and current SDK conventions (e.g., Expo SDK docs, React Native Reanimated, TanStack Query v5, Cloudflare Workers + D1).
- Avoid deprecated APIs or suppression pragmas—use modern platform alternatives.
- Keep code modular, typed (`strict`), and free of duplicated logic.
- **Strict TypeScript Only:** Never use the `any` type (`noExplicitAny` / strict TS); always define explicit interfaces, unions, or `unknown` with type narrowing.
- **Modular Structure:** Split large components/services into small, single-purpose modules.

## 3. Git, Commits & PR Policy
- **Commit Locally / Branch Safely:** Commit verified changes cleanly on feature branches.
- **No Unapproved PRs:** **Do NOT raise/open Pull Requests or merge/release without explicit human confirmation.**
- **Verify Before Reporting:** Run `npx tsc --noEmit` (app & worker) and relevant checks after final edits.
