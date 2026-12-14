# Log activity in Ops Hub

`POST /api/ingest` records something that **already happened**. It does not send email, text, call, scrape, build sites, or accept daily reports. Keep outreach warm: offer to show something relevant, don't criticize a company's site or pitch performance scores.

## Configure

- Generate 32 random bytes. Set the result as **sensitive** `OPS_INGEST_TOKEN` in the intended Vercel environment. Use distinct Preview and Production tokens. Never commit it, paste it into a chat, or log request headers or bodies. Configure each authorized caller's secret reference through its secure settings.
- For preview/local testing, first configure the Supabase URL and keys for a **disposable database**, and set `OPS_SALES_TEST_DB_HOST` to exactly its hostname. Do not point it at production. The endpoint and new Sales Desk writes fail closed otherwise.
- Apply only the new Sales Desk migrations against the reviewed target, in filename order. They assume the existing Ops Hub `prospects`, `outreach_messages`, and `public.is_owner()`. Do **not** replay the existing repository-wide RLS migrations in the shared production database. No broker table is part of this change.
- Vercel deployment protection is separate from application authentication. For a protected Preview, use the team's approved preview authentication method, not a public preview bypass or a production token.

## Request

| Field | Meaning |
| --- | --- |
| `event_id` | Required stable, caller-namespaced idempotency key, e.g. `gmail:<message-id>`. Use the same key for retries, and the same convention across agents. |
| `prospect.company` | Required company name. Matches trimmed case-insensitive name or normalized website host. Multiple matches return a conflict rather than writing to the wrong record. |
| `prospect.website` | Optional absolute HTTP(S) URL. |
| `prospect.city`, `region`, `email`, `contact_name`, `segment`, `discovery_source`, `instagram_handle` | Optional known details. Omit unknown values. |
| `occurred_at` | Required ISO 8601 timestamp with an offset. Send the actual time of the interaction. |
| `channel` | `email`, `dm`, `call`, `demo`, `website`, `note`, or `sms`. |
| `direction` | `outbound`, `inbound`, or `internal`. Use `internal` for drafts, notes, preview builds and website tasks. |
| `subject`, `content` | Optional subject, required plain-text message or note (max 45,000 characters). For a send/reply, use the full text. Do not include unrelated private data. |
| `actor` | Required source name, e.g. `Grok · Builder outreach` or `Samuel · Gmail`. Do not treat this label as independent proof of identity. |
| `external_id`, `external_url` | Optional original provider ID and HTTP(S) source link. |
| `status` | Optional explicit Sales Desk status: `new`, `contacted`, `interested`, `not_interested`, `follow_up_needed`, `closed_won`, `closed_lost`. Otherwise a real first contact advances `new` to `contacted`. A reply is not presumed interested. The legacy do-not-contact flag takes priority. |
| `next_follow_up_due` | Optional YYYY-MM-DD. Otherwise an outbound contact sets the follow-up for three Eastern calendar days after the event. Closed and do-not-contact records aren't queued. |
| `demo_url`, `demo_built_at` | Optional HTTP(S) preview and build timestamp; if the timestamp is omitted, the event time is used. |

```bash
curl --fail-with-body https://YOUR-OPS-PREVIEW/api/ingest \
  -H 'Authorization: Bearer REPLACE_WITH_PREVIEW_TOKEN' \
  -H 'Content-Type: application/json' \
  --data '{
    "event_id": "chat:example-send-01",
    "prospect": {"company": "Example Building Company", "segment": "builder"},
    "occurred_at": "2026-12-14T11:00:00-05:00",
    "channel": "email",
    "direction": "outbound",
    "subject": "A quick idea for your team",
    "content": "Hi, I put together a preview for your team. Would you like me to send the link?",
    "actor": "Grok · Builder outreach"
  }'
```

A new record returns `201`, or `200` for a retry, with `interaction_id`, `prospect_id`, and `duplicate`. Use the same event ID on `503`; correct authentication (`401`), request shape (`400/413/415/422`), or ambiguous prospect identity (`409`) before retrying. Do not post the same send both through a legacy Ops Hub sender and through ingest. The legacy sender's database record is logged automatically.

## Backfill and verification

The repository is public. Private Gmail messages, send history, and unpublished prospect activity are supplied in a separate owner-only SQL seed. Apply it after the schema migrations, in an isolated review database first. It has stable event keys and can be replayed; it doesn't deliver messages. The separate public-preview migration only maps previously listed demo links to matching CRM rows.

Status is separate from the legacy sales `stage`; legacy stage changes map into the Sales Desk when they represent a new milestone. Once installed, status changes are logged atomically in `interactions`; they don't rewrite deals. Map pins require existing coordinates. Ungeocoded companies remain in the address-needed list. Drafts and internal tasks don't change the last-contact timestamp.
