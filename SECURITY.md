# Security

## Reporting a problem

Open an issue that says you found a security problem, without the details, and ask for a private contact. Do not include personal data in the issue.

## How the panel is protected

The panel has no password. It is meant to be reached only from the computer it runs on:

- The server listens on `127.0.0.1` only.
- Requests with a `Host` other than `localhost` or `127.0.0.1` are refused, which blocks DNS rebinding.
- The API requires an `X-Tenet` header that other websites cannot send.
- Other sites cannot frame the panel or read its responses.
- The Gmail login checks a one-time `state` value.
- The `data/` folder is created with owner-only permissions.

**Do not expose port 3777 to your network or the internet**, and do not put it behind a public proxy or tunnel. Anyone who reaches it can read your profile.

## Your data

Everything personal lives in `data/`: profile, database, resumes, Gmail credentials and token. The folder is in `.gitignore`. If you fork this project, check `git status` before every push.
