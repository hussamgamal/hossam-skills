---
name: clickupapi
description: Call the ClickUp API v2 with a personal API token to inspect workspaces, spaces, folders and lists, and to fetch, create, update or comment on tasks (comments as rich text that renders properly). Use when the user invokes /clickupapi or asks to connect to ClickUp or manage ClickUp tasks.
---

# ClickUp API (`clickupapi`)

Direct access to the ClickUp API v2 with the user's personal API token. Helper scripts live in `scripts/` next to this file; call them by their full path inside this skill's folder (written below as `<skill-dir>`).

## 1. Token

- Token type: ClickUp personal API token (`pk_...`), from ClickUp → Settings → Apps → API Token.
- Lookup order used by the scripts:
  1. environment variable `CLICKUP_API_TOKEN`;
  2. the file given with `-TokenPath`;
  3. the file `~/.clickup-token` (one line, the token only).
- Never print, log, commit or paste the token anywhere. If it is missing, ask the user to set one of the above.

API base URL: `https://api.clickup.com/api/v2`. Headers: `Authorization: <token>`, `Content-Type: application/json`.

## 2. Check the connection

```powershell
pwsh -File "<skill-dir>/scripts/test-auth.ps1"
```
It prints the user id, username and the workspaces (teams) with their ids. On Windows PowerShell 5.1 use `powershell -ExecutionPolicy Bypass -File ...` instead of `pwsh -File ...`.

## 3. Call any endpoint

```powershell
# GET
pwsh -File "<skill-dir>/scripts/clickup-request.ps1" -Endpoint "team"
pwsh -File "<skill-dir>/scripts/clickup-request.ps1" -Endpoint "team/<team_id>/space"

# POST: create a task
pwsh -File "<skill-dir>/scripts/clickup-request.ps1" -Endpoint "list/<list_id>/task" -Method POST -Body '{"name":"New task","description":"Task details"}'
```

For bodies with non-ASCII text (e.g. Arabic) or many quotes, write the JSON to a UTF-8 file with a small script and pass its content, instead of building it inline in the shell.

## 4. Endpoints

**User and workspaces**
- `GET /user`: current user
- `GET /team`: authorized workspaces

**Spaces, folders, lists**
- `GET /team/{team_id}/space?archived=false`
- `GET /space/{space_id}/folder?archived=false`
- `GET /space/{space_id}/list?archived=false` (folderless lists)
- `GET /folder/{folder_id}/list?archived=false`

**Tasks**
- `GET /list/{list_id}/task?archived=false&page=0` (params: `archived`, `page`, `order_by`, `reverse`, `subtasks`, `statuses[]`, `assignees[]`)
- `GET /task/{task_id}`
- `POST /list/{list_id}/task`
  ```json
  { "name": "Task name", "description": "Markdown description", "status": "to do", "priority": 3, "assignees": [12345678] }
  ```
- `PUT /task/{task_id}`
  ```json
  { "status": "in progress", "name": "Updated task name" }
  ```

**Comments**: `POST /task/{task_id}/comment`, edit with `PUT /comment/{comment_id}`.
- Be direct: no greetings or filler; start with the answer.
- `comment_text` does **not** render Markdown (`###`, `**`, backticks show literally). For anything beyond one plain line, send the structured `comment` array with rich-text attributes, as UTF-8 JSON (`ensure_ascii=False` in Python, `JSON_UNESCAPED_UNICODE` in PHP):
  - Heading: `{"text": "Title", "attributes": {}}, {"text": "\n", "attributes": {"header": 3}}`
  - Bold: `{"text": "Important", "attributes": {"bold": true}}`
  - Inline code: `{"text": "tracking_url", "attributes": {"code": true}}`
  - Bullet item: `{"text": "Item", "attributes": {}}, {"text": "\n", "attributes": {"list": "bullet"}}`
  - Code block: `{"text": "{ \"status\": true }", "attributes": {}}, {"text": "\n", "attributes": {"code-block": true}}`
- PowerShell trap: never build these bodies in double-quoted strings or `@"..."@` here-strings; the backtick escape corrupts `\t`, `\r`, `\a`. Use a `.py`/`.php` script, or a single-quoted `@'...'@` written with `UTF8Encoding($false)`.
- Plain fallback for a trivial one-line note: `{ "comment_text": "Updated from the API", "notify_all": false }`

## 5. Errors

- **401**: token missing, invalid or revoked; check the token source in section 1.
- **404**: the id does not exist or the token's user cannot see it.
- **400**: invalid body or missing required fields.
- **429**: rate limit; wait and retry with backoff.

## 6. Safety

- Reading is fine. Ask the user before any write: create, update, delete, comment.
- Never print the token.
