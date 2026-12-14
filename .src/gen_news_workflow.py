"""Regenerate .github/workflows/news-feed.yml from fetch_news.py.

The Python is embedded unchanged in a real YAML block scalar
(run: |) with a PYEOF heredoc, the "on" key is quoted. Cadence
(Dec 9, 2026): GitHub drops most */5 scheduled runs (observed
68-100 minutes apart), so the workflow runs hourly at minute :02
and loops internally — fetch + commit every ~5 minutes for 11
cycles; the next hourly run cancels the previous via the
concurrency group. The commit step is reset-based: news.json is
generated, so on a push race it resets to latest main and
re-commits the fresh file (the old rebase-retry died on a
content conflict when main moved mid-run).
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
WF = ROOT / ".github" / "workflows" / "news-feed.yml"
BODY = (ROOT / ".src" / "fetch_news.py").read_text()
if not BODY.endswith("\n"):
    BODY += "\n"


def indent(body, n=10):
    pad = " " * n
    return "\n".join((pad + l) if l.strip() else "" for l in body.splitlines())


HEADER = """# News feed fetcher for Derek News
# Builds news.json server-side (publisher RSS directly) so the News
# tab no longer depends on CORS proxies, which throttle by IP and
# broke phones. Cadence: GitHub drops most */5 scheduled runs
# (observed Dec 9, 2026: 68-100 min apart), so the workflow runs
# hourly and loops internally — fetch + commit every ~5 minutes
# for 11 cycles. The site reads news.json first and only falls
# back to live fetches in the background.
# Failure policy: if every source fails, the fetcher keeps the last
# good news.json and exits 0 — no broken file is ever written.
# Fetcher source: .src/fetch_news.py (embedded unchanged below).
"""

text = f"""{HEADER}name: News feed

"on":
  schedule:
    - cron: "7,22,37,52 * * * *"
  workflow_dispatch:

permissions:
  contents: write

concurrency:
  group: news-feed
  cancel-in-progress: true

jobs:
  fetch:
    runs-on: ubuntu-latest
    timeout-minutes: 75
    steps:
      - uses: actions/checkout@v4
      - name: Fetch and commit news feed (5-minute loop)
        run: |
          git config user.name "derek-news-bot"
          git config user.email "derek-news-bot@users.noreply.github.com"
          branch="${{GITHUB_REF_NAME:-main}}"
          commit_news() {{
          # news.json is generated, so it can never merge-conflict:
          # on a push race, reset to the latest main and re-commit
          # the freshly generated file on top (Dec 9, 2026: the old
          # rebase-retry died on a content conflict when main moved
          # mid-run).
          cp news.json /tmp/news-generated.json
          for attempt in 1 2 3 4 5; do
            git fetch origin "$branch"
            git reset --hard "origin/$branch"
            cp /tmp/news-generated.json news.json
            git add news.json
            if git diff --cached --quiet; then
              echo "No changes to news.json; nothing to commit."
              return 0
            fi
            git commit -m "Update news feed"
            if git push origin "HEAD:$branch"; then
              return 0
            fi
            echo "Push rejected (attempt $attempt); retrying on latest $branch"
            sleep 3
          done
          git push origin "HEAD:$branch"
          }}
          # GitHub drops most */5 scheduled runs (observed Dec 9, 2026:
          # scheduled runs landed 68-100 minutes apart), so one hourly
          # run loops internally: fetch + commit every ~5 minutes for
          # 11 cycles (~55 minutes). The next hourly run cancels this
          # one via the concurrency group if it is still sleeping.
          for cycle in $(seq 1 11); do
            echo "== news cycle $cycle/11 at $(date -u +%H:%M:%S) UTC =="
            python3 - <<'PYEOF'
{indent(BODY)}
          PYEOF
            commit_news
            if [ "$cycle" -lt 11 ]; then sleep 280; fi
          done
"""
WF.write_text(text)
print(f"wrote {WF} ({len(text)} bytes)")
