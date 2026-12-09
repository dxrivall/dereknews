"""Regenerate .github/workflows/news-feed.yml from fetch_news.py.

Same pattern as gen_going_on_workflow.py: the Python is embedded
unchanged in a real YAML block scalar (run: |) with a PYEOF heredoc,
the "on" key is quoted, and the commit step rebases + retries on
push races.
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
# Builds news.json server-side every 5 minutes (Bing News RSS for
# Reuters/AP + LocalSYR RSS directly) so the News tab no longer
# depends on rss2json, which serves ~1-day-old cached data. The site
# reads news.json first and only falls back to live rss2json when the
# file is missing or older than 2 hours. Same sources, whitelists
# and freshness rules as the client code.
# Failure policy: if every source fails, the fetcher keeps the last
# good news.json and exits 0 — no broken file is ever written.
# Fetcher source: .src/fetch_news.py (embedded unchanged below).
"""

text = f"""{HEADER}name: News feed

"on":
  schedule:
    - cron: "*/5 * * * *"
  workflow_dispatch:

permissions:
  contents: write

concurrency:
  group: news-feed
  cancel-in-progress: false

jobs:
  fetch:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - name: Fetch news feed (Bing News + LocalSYR)
        run: |
          python3 - <<'PYEOF'
{indent(BODY)}
          PYEOF
      - name: Commit if changed
        run: |
          git config user.name "derek-news-bot"
          git config user.email "derek-news-bot@users.noreply.github.com"
          branch="${{GITHUB_REF_NAME:-main}}"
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
              exit 0
            fi
            git commit -m "Update news feed"
            if git push origin "HEAD:$branch"; then
              exit 0
            fi
            echo "Push rejected (attempt $attempt); retrying on latest $branch"
            sleep 3
          done
          git push origin "HEAD:$branch"
"""
WF.write_text(text)
print(f"wrote {WF} ({len(text)} bytes)")
