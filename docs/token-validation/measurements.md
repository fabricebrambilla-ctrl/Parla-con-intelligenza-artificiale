# Token measurements, 2026-12-28

Groq free tier: 8,000 tokens per minute per account (from Groq's rate-limit headers).

## Stand-in providers, request sizes (characters / 4 ≈ tokens)
Weather question ("What will the weather be in Milan tomorrow?"):
- before: call 1 8,330 ch (tools 3,586), call 2 12,513 ch; total ~5,200 tokens
- after:  call 1 5,118 ch (tools 407, only web_search), call 2 12,480 ch; total ~4,400 tokens

## Live (one Groq key), same question
- before (earlier today): 5 calls, about 9,000 tokens, Groq 429, answered by the fallback model
- after: 3 calls, 1,099+32, 3,418+73, 2,830+93 = about 7,550 tokens, all on the main model, no 429
