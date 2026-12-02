# Test demo diagnosis, 2 December 2026

## Verified
- Live POST /api/org/test/chat with one greeting returned HTTP 503 and Organization service unavailable.
- The released route hides storage, model and record failures behind the same error. Exact production cause requires Render logs/configuration.
- Render requires sign-in. No credentials, billing or database permissions were changed.

## Implemented
- Readiness endpoint checks organization storage before microphone capture.
- Storage failure ends the session with one translated explanation; public chat route is unaffected.
- Logs identify storage/answer/record stage with safe codes, without raw error messages or credentials.
- Test title and heading are Test organization, with a Your logo placeholder and no public manifest/icons.
- Required durable storage remains required; no silent data-loss fallback.

## Validation
- Four new readiness regressions fail against the released code and pass with this patch.
- Node 24.22.1, default languages: 348 passed, 4 skipped.
- Node 24.22.1, all languages: 348 passed, 4 skipped.
- Skips are optional Redis and three explicit live-provider cases. These are not physical microphone/screen-reader tests.

## Remaining, in order
1. Sign into Render, inspect logs and ORG_DATABASE_URL. Repair the actual connection/configuration and prove a live recorded reply.
2. Verify the neutral demo visually and by voice, including configured email tools without sending fictional contacts real mail.
3. Research and implement clear Start/Stop controls and instructions.
4. Improve autonomous evidence gathering; never present a failed search as proof a business does not exist.
