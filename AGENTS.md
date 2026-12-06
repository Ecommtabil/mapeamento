<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- ECD parsing lives in src/lib/ecd.ts (pure, tested in src/test/ecd.test.ts); mappings stored in localStorage for now — move to Lovable Cloud if multi-user persistence is needed.
- Consolidation uses COD_AGL_SUP ancestry: subtract nearest mapped descendant balances from each mapped parent before rolling contributions up the target chart, preserving partial mappings and preventing double counting. Warn only for target ancestry conflicts, not mapped parent/child pairs.
- Balance templates combine immutable base accounts, user-owned additions and user-owned name/code/parent/exclusion overrides in Lovable Cloud; structural edits cascade to descendants and de-para destinations. Authenticated server functions and database triggers validate hierarchy, serialize per-user changes and prevent root deletion or deletion of parents with children. Never mutate shared base rows. Pass the active template into consolidation and mapping selectors; excluded destinations are pending, not contributions, to avoid stale mappings distorting totals.
- ContaProvider owns the single auth subscription; personal model queries are keyed by user ID and sign-out cancels and clears Query caches before clearing the session. The public ECD page offers inline sign-in only for saving a personal model.
- Model depth (3–5 levels) is per user in balanco_config_usuario; client and server functions enforce it with checarNiveis; unset defaults to the model's current depth (min 3) so existing deeper models keep working.
- DRE (J150) lives in src/lib/dre.ts: no hierarchy; value lines sum mapped J150 lines, total lines (S) accumulate all value lines above. Per-user DRE model is one jsonb list in dre_modelos_usuario (chosen base + edited lines), validated by zod in dre.functions.ts; DRE de-para in localStorage key depara-dre.
- DFC lives in src/lib/dfc.ts: imported from CSV 'código;descrição;valor' or |DFC| lines (ECD has no structured DFC). Only the direct method model is offered (user choice). Line types A (value), P (section subtotal since last P/S), S (grand total). Per-user model in dfc_modelos_usuario; de-para in localStorage depara-dfc.
