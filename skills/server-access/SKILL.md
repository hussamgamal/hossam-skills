---
name: server-access
description: SSH server access for debugging, checking logs, and querying database on any project that has a .server-config.json (or .env.server) file. Read-only by default with strict permission rules. Deployments must be via Git (Push & Pull) only with explicit user approval. Trigger only on explicit request (e.g. /server-access) or an explicit ask to connect to/inspect the server.
---

# Remote Server Connection, Inspection & Deployment Guide

> [!IMPORTANT]
> **TRIGGER CONDITION (EXPLICIT ACTIVATION ONLY)**:
> This skill must **ONLY** be activated and executed when the user explicitly requests it (e.g. by typing `/server-access` or asking specifically to connect to the server).
> Do **NOT** automatically connect to the server on your own decision without the user explicitly invoking this skill or asking for server inspection.

---

## 1. Project Configuration File

In the current project workspace, look for a server configuration file in the project root named either:
- `.server-config.json`
- `.server-config` (or `.env.server`)

The file contains the following 3 variables:
```json
{
  "username": "deploy_user",
  "ip": "<server-ip>",
  "project_path": "/var/www/my-project"
}
```
*(If the file is key-value format like `.env`, it will contain `SERVER_USERNAME`, `SERVER_IP`, `SERVER_PROJECT_PATH`).*

Keep this file out of git (add it to `.gitignore`). If the file does not exist or variables are missing, politely ask the user to provide them or create the config file in the project root. Do not fall back to any other saved or hard-coded server unless the user explicitly says so.

---

## 2. STRICT SAFETY RULES & PERMISSIONS (CRITICAL)

> [!CAUTION]
> **READ-ONLY MODE BY DEFAULT & GIT-ONLY DEPLOYMENT RULES**
>
> 1. **NO DIRECT FILE MODIFICATIONS ON THE SERVER (STRICTLY FORBIDDEN)**:
>    - You are **NEVER** allowed to edit, create, delete, or overwrite code files directly on the server (e.g. using `echo >`, `sed`, `nano`, `vim`, `cat >`, manual file uploads).
>    - Any code changes must be committed and pushed to **Git** locally, and updated on the server via **`git pull`** only.
>
> 2. **NEVER DEPLOY / PUSH / PULL WITHOUT ASKING FOR USER APPROVAL**:
>    - You must **NEVER** push code or run `git pull` on the server without asking and receiving **explicit user approval first**.
>
> 3. **NO DATABASE MODIFICATIONS WITHOUT EXPLICIT APPROVAL**:
>    - You are **NEVER** allowed to run modifying SQL queries (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, migrations, etc.) without explicit user approval.
>
> 4. **NO PERSISTENT / BLANKET PERMISSION**:
>    - If the user approves one modification or command, **that approval applies ONLY to that single action/command**.
>    - **NEVER** assume ongoing permission for subsequent changes.
>    - **Every single deployment or server modification requires asking and receiving fresh, explicit approval each time.**

---

## 3. Allowed Primary Usages (Read-Only Diagnostics)

The primary purpose of this server access is investigation and troubleshooting:
- **Checking Logs**:
  - Laravel logs: `tail -n 100 {project_path}/storage/logs/laravel.log`
  - Web server logs: `tail -n 100 /var/log/nginx/error.log` (or Apache)
  - Grepping logs for specific errors: `grep -i "error" {project_path}/storage/logs/laravel.log | tail -n 50`
- **Database Inspection (Read-Only)**:
  - Running `SELECT` queries or checking database schemas/tables.
  - Using CLI tools (e.g. `php artisan tinker --execute="..."` or `mysql -u ... -e "SELECT ..."`).
- **Inspecting Environment & Status**:
  - Checking running processes, disk space, queue workers: `ps aux`, `df -h`, `php artisan queue:status`.
  - Viewing config files (excluding exposing secret keys).

---

## 4. SSH Execution Pattern

Since SSH keys/authentication are pre-configured:
Run commands non-interactively over SSH using PowerShell / Shell:

```powershell
ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new {username}@{ip} "cd {project_path} && <COMMAND>"
```

### Examples:
- **Read recent Laravel logs**:
  ```powershell
  ssh {username}@{ip} "cd {project_path} && tail -n 100 storage/logs/laravel.log"
  ```
- **Inspect DB via Tinker (Read-Only)**:
  ```powershell
  ssh {username}@{ip} "cd {project_path} && php artisan tinker --execute=\"echo DB::table('failed_jobs')->count();\""
  ```

---

## 5. Deployment Workflow (Git Push & Pull ONLY)

When a fix or feature is ready to be deployed to the server, follow this strict 4-step workflow:

1. **Step 1: Local Review & Commit**:
   - Verify local changes.
   - Explain clearly to the user what was changed.

2. **Step 2: Explicit Approval Request**:
   - Ask the user for permission before pushing/pulling, in their language:
     > *"Do you approve pushing these changes to Git and running `git pull` on the server to apply: [...]?"*
   - **STOP and wait for the user's explicit approval.**

3. **Step 3: Push Locally & Pull on Server**:
   - Push local branch to remote repository (`git push origin <branch>`).
   - Over SSH, run `git pull` on the server:
     ```powershell
     ssh {username}@{ip} "cd {project_path} && git pull origin <branch>"
     ```

4. **Step 4: Post-Deployment Tasks (if applicable)**:
   - Clear caches if needed: `php artisan optimize:clear`.
   - Run migrations only if explicitly approved.
