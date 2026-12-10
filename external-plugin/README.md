# WordPress mail external plugin

A Valtimo [external plugin](https://docs.valtimo.nl/configuration-guides/plugins/external-plugins)
(WebAssembly) that sends mail through the WordPress mail service, as the classic `wordpressmail`
plugin in this repository does. It provides the shared mail contract `nl.gzac.mail@1`
(`send-template`, and `send-rendered` through a pass-through template), so a building block can
send mail through a generic mail facade without knowing the provider, and it has its own
`send-mail` action for direct use in a process.

- Plugin id: `ritense.wordpress-mail`
- Version: `0.1.0`, requires GZAC `13.56.0` or later
- Permissions: `http_request` (only to the configured base URL) and `log`

## Build, test, pack

```bash
npm install
npm test              # vitest unit tests
npm run build:pack    # -> dist/ritense.wordpress-mail-0.1.0.zip
```

Upload the zip through **Admin > Plugins > Upload plugin**. The first build downloads the Wasm
toolchain; later builds take seconds.

`src/plugin.ts` only wires handlers. The logic lives in plain modules that vitest tests in Node:
`payload.ts` (contract payload and action input validation, text-to-HTML), `recipients.ts`, `variables.ts`
(placeholder mapping) and `wordpress.ts` (requests, responses, error mapping).

## Configuration

| Property | Required | Description |
|---|---|---|
| `baseUrl` | yes | Base URL of the WordPress site, e.g. `https://mail.example.nl`. Its origin becomes the plugin's only egress target. |
| `renderedTemplateName` | no | Title (or id) of the pass-through template that `send-rendered` sends through, see [Rendered mail](#rendered-mail-pass-through-template). Without it, `send-rendered` answers `INVALID_CONFIGURATION`. |

The classic plugin has no authentication, so neither does this one. The plugin host only calls
HTTPS by default, and refuses private addresses unless the operator allows them
(`HOST_ALLOWED_INTERNAL_CIDRS`): a WordPress mail service on an internal network needs that.

## How a mail is sent

The same steps as the classic plugin:

1. `GET {baseUrl}/wp-json/email/v1/get` lists the templates. The template is the one whose
   `post_title` equals the given template (the classic behaviour); an exact template `id` is
   accepted as well.
2. `POST {baseUrl}/wp-json/email/v1/send/{id}` as `multipart/form-data` with one part `request`
   (`application/json`): `{ "variables": { ... }, "to": "Name <email>" }`.

Variables are built as in the classic plugin. Placeholder keys become upper snake case, nested
objects are joined with `_`, and everything sits under `VAR_`: `{"firstName": "Jane",
"address": {"city": "Den Haag"}}` gives `VAR_FIRST_NAME` and `VAR_ADDRESS_CITY`. A subject becomes
`SUBJECT`, and the direct action adds the case's business key as `BUSINESS_KEY`. Existing
WordPress templates therefore keep working. `send-rendered` sends only `SUBJECT` and `BODY`.

WordPress returns no message id, so `messageId` is always `null`.

## Action `send-mail`

| Property | Required | Description |
|---|---|---|
| `to` | yes | One recipient: `jane@example.nl` or `Jane Doe <jane@example.nl>` |
| `templateId` | yes | Template title in WordPress (or its id) |
| `subject` | no | Available as `SUBJECT` |
| `placeholders` | no | A JSON object as text, or a value such as `pv:mailPlaceholders` that resolves to an object (or to JSON text) |

Output: `messageId` (always `null`). Errors fail the service task with an incident carrying the
error code below.

## Contract `nl.gzac.mail@1`

Provides `send-template` and `send-rendered`, so it can stand in for a provider that sends rendered
HTML, such as SMTP.

### `send-template`

| Field | Handling |
|---|---|
| `to` | Exactly one recipient, otherwise `UNSUPPORTED_FIELD` |
| `templateId` | Template title (or id), see above |
| `placeholders` | Mapped under `VAR_` as above. No `BUSINESS_KEY`: a contract call carries no case |
| `subject` | `SUBJECT` variable |
| `reference` | Logged only; WordPress has no field for it |
| `cc`, `bcc`, `replyTo`, `from`, `attachments` | `UNSUPPORTED_FIELD` when set (empty lists count as not set) |

### `send-rendered`

Sends through the pass-through template configured in `renderedTemplateName` (see below).

| Field | Handling |
|---|---|
| `to` | Exactly one recipient, otherwise `UNSUPPORTED_FIELD`. The display name is sent as `Name <email>` |
| `subject` | `SUBJECT` variable |
| `html` | `BODY` variable, as-is |
| `text` | Only without `html`: HTML-escaped, newlines become `<br>`, then `BODY` |
| `html` and `text` together | `UNSUPPORTED_FIELD` ("text next to html") |
| `reference` | Logged only; WordPress has no field for it |
| `cc`, `bcc`, `replyTo`, `from`, `attachments` | `UNSUPPORTED_FIELD` when set (empty lists count as not set) |

The template is looked up as any other (title first, then id), so an unknown name is
`PROVIDER_REJECTED`. The body is never logged.

### Rendered mail (pass-through template)

WordPress mail only sends templates stored in WordPress. To send mail that GZAC already rendered
(a building block's HTML, for example), the municipality that runs the WordPress mail service
(Den Haag) creates one template in WordPress that passes everything through:

- **Title:** any name, e.g. `Opgemaakte e-mail`. Enter exactly this title (or the template id) in
  the plugin configuration as **Default template** (`renderedTemplateName`).
- **Subject:** only the variable `SUBJECT`.
- **Content:** only the variable `BODY`, with no surrounding text. House style (logo, footer) can
  go around it, but then every rendered mail gets it, on top of whatever the sender rendered.

Use the variable syntax of the WordPress mail service, the same as the existing templates use for
`SUBJECT`.

> **Unverified: does WordPress escape variable values?** If the WordPress mail API HTML-escapes
> variable values before inserting them, `BODY` arrives as visible tags (`<p>Hallo</p>`) instead
> of formatted HTML, and escaped text shows `&lt;br&gt;`. This has not been tested. Check it with
> whoever maintains the WordPress mail API before relying on `send-rendered`, and send one HTML
> and one text-only test mail after creating the template.

Error codes, for the action and the contract: `UNSUPPORTED_FIELD` (also for a field the contract
does not define, at the top level or in a recipient), `INVALID_PAYLOAD` (bad input,
including invalid placeholder JSON), `INVALID_CONFIGURATION` (`send-rendered` without
`renderedTemplateName`), `PROVIDER_AUTH_FAILED` (HTTP 401/403), `PROVIDER_REJECTED`
(other 4xx, unknown template, or a response with `"success": false`), `PROVIDER_UNAVAILABLE`
(5xx, timeout, network). Recipients and mail content are never logged.

## Differences from the classic plugin

> **Mail filters are not applied.** The classic plugin runs GZAC's blacklist, whitelist and
> redirect filters (`mailing.*` application properties). An external plugin cannot read those, so
> this plugin sends to every recipient it is given. Do not rely on a whitelist or redirect to keep
> test environments from mailing real people: point those environments at a WordPress mail service
> that does not deliver, or keep using the classic plugin there.

- **No attachments and no `send-mail-with-attachment` action.** The classic action downloads
  documents from the Documenten API and uploads them as binary multipart parts. The plugin host
  sends request bodies as text, so binary parts cannot be sent, and base64 attachments are refused
  with `UNSUPPORTED_FIELD`. There is also no GZAC endpoint to read a temporary resource by id
  (`attachmentIds` / `contentId`), and the contract payload is capped at 256 KiB.
- **No sender.** The classic action asks for a sender address but never sends it; this plugin has
  no such property, and `from` in a contract call is refused.
- **One recipient.** As in the classic action; more is refused instead of being sent separately.
- **Placeholders are one value.** The classic action resolves each placeholder value with its own
  `pv:` / `doc:` expression. Here the whole `placeholders` property is one literal JSON object or
  one expression that resolves to an object. Lists are refused (`UNSUPPORTED_FIELD`) instead of
  being dropped silently; `null` values are skipped, as before.
- **Failures are reported.** A response with `"success": false` fails the call; the classic plugin
  reported it as sent. An unknown template is `PROVIDER_REJECTED`.
- **No `MailSendEvent`** is published in GZAC.
- **Recipient without a name** is sent as `<email>`; the classic plugin sent `null <email>`. A name
  containing `< > " , ;` would break the `Name <email>` format: the contract leaves such a name out
  (names are best-effort), the `send-mail` action refuses it.
- **Conformance:** `npm test` runs the `nl.gzac.mail@1` conformance kit of
  `@valtimo/plugin-contracts` against both operations. `npm run sync-provides` rewrites `provides`
  in `manifest.json` from that package. The contract is owned by the mail proxy plugin repository
  (`mail-plugin`). Until the package is published, `npm install` expects that repository next to
  this one, with the tarball built there by `npm run pack:contract`.
