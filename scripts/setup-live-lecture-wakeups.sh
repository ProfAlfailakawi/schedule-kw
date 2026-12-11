#!/usr/bin/env bash
# One-time setup of the lecture card's wake-ups (Live Activity on iPhone), after the merged server is deployed:
#
#   bash scripts/setup-live-lecture-wakeups.sh --check    read-only: says what exists and what is missing, changes nothing
#   bash scripts/setup-live-lecture-wakeups.sh            creates only what is missing; safe to run again
#
# Cost: Cloud Tasks' first million operations a month are free. No Eventarc, no Scheduler job, no always-on CPU, no paid service.
#   - Cloud Tasks queue `schedule-live-lecture`: the server books ONE task per wake-up (named by the minute), at the next
#     lecture boundary (an hour before, ten minutes before, at the start, at the end). Each wake-up is a short request.
#   - A service account `schedule-live-trigger` signs the tasks; the server accepts that account only (OIDC), on this
#     service's own hosts only. The server's runtime account may add tasks to this queue and act as that account, nothing more.
#
# Every gcloud call carries --account explicitly: the active gcloud account is never changed.
set -euo pipefail
ACCOUNT="${GCLOUD_ACCOUNT:-volcanokw@gmail.com}" # lines-guard: allow deploy setup script, the account every gcloud call names
PROJECT="${GCLOUD_PROJECT_ID:-gen-lang-client-0379571946}" # lines-guard: allow deploy setup script, the project that serves the service
REGION=europe-west1
SERVICE=schedule
QUEUE=schedule-live-lecture
SA_NAME=schedule-live-trigger
SA="$SA_NAME@$PROJECT.iam.gserviceaccount.com"
CHECK=0
[ "${1:-}" = "--check" ] && CHECK=1

g() { gcloud --account="$ACCOUNT" "$@"; }
say() { echo "• $*"; }

# Read-only: what actually serves this service. Container names can be misleading (another service's "nginx-container" is
# the app and "app-container" a sidecar), so the one that listens (declares a port) is the one the server runs in.
CURRENT="$(g run services describe "$SERVICE" --project="$PROJECT" --region="$REGION" --format=json)"
CONTAINER="$(python3 -c '
import json, sys
cs = json.load(sys.stdin)["spec"]["template"]["spec"]["containers"]
serving = [c["name"] for c in cs if c.get("ports")] or [c["name"] for c in cs]
if len(serving) != 1:
    sys.exit("cannot tell which container serves the service: " + ",".join(serving))
print(serving[0])
' <<<"$CURRENT")"
RUNTIME_SA="$(python3 -c 'import json,sys; print(json.load(sys.stdin)["spec"]["template"]["spec"].get("serviceAccountName",""))' <<<"$CURRENT")"
[ -n "$RUNTIME_SA" ] || RUNTIME_SA="$(g projects describe "$PROJECT" --format='value(projectNumber)')-compute@developer.gserviceaccount.com"
say "service $SERVICE, container $CONTAINER, runtime account $RUNTIME_SA"

# Every host the service answers on: the token's audience must be on one of them.
HOSTS="$(python3 -c '
import json, sys
from urllib.parse import urlparse
d = json.load(sys.stdin)
urls = [d["status"]["url"]] + json.loads(d["metadata"].get("annotations", {}).get("run.googleapis.com/urls", "[]"))
print("|".join(sorted({urlparse(u).netloc for u in urls})))
' <<<"$CURRENT")"
# The wake-up calls the service's own run.app address (not the public domain): that address is also the token's audience.
RUN_URL="$(python3 -c 'import json,sys; print(json.load(sys.stdin)["status"]["url"])' <<<"$CURRENT")"
WAKE_QUEUE="projects/$PROJECT/locations/$REGION/queues/$QUEUE"
WAKE_URL="$RUN_URL/api/live-lecture/wake"
WANTED=("LIVE_WAKE_QUEUE=$WAKE_QUEUE" "LIVE_WAKE_URL=$WAKE_URL" "LIVE_TRIGGER_SA=$SA" "LIVE_WAKE_HOSTS=$HOSTS")

has_env() {
  python3 -c '
import json, sys
env = {e["name"]: e.get("value") for c in json.load(sys.stdin)["spec"]["template"]["spec"]["containers"] if c["name"] == sys.argv[1] for e in c.get("env", [])}
sys.exit(0 if all(env.get(k) == v for k, v in (a.split("=", 1) for a in sys.argv[2:])) else 1)
' "$CONTAINER" "${WANTED[@]}" <<<"$CURRENT"
}
exists() { "$@" >/dev/null 2>&1; }

if [ "$CHECK" = 1 ]; then
  exists g iam service-accounts describe "$SA" --project="$PROJECT" && say "service account: present" || say "service account: MISSING"
  exists g tasks queues describe "$QUEUE" --project="$PROJECT" --location="$REGION" && say "queue: present" || say "queue: MISSING"
  has_env && say "service env: present" || say "service env: MISSING (would set ${WANTED[*]})"
  say "APNs variables are not touched: the server already pushes with them"
  exit 0
fi

g services enable cloudtasks.googleapis.com --project="$PROJECT"

exists g iam service-accounts describe "$SA" --project="$PROJECT" || {
  g iam service-accounts create "$SA_NAME" --project="$PROJECT" --display-name="SCHEDULE lecture card wake-ups"
  sleep 20 # a new account takes a moment to be known to IAM
}
# It may call this service (that is what a task does), nothing else.
g run services add-iam-policy-binding "$SERVICE" --project="$PROJECT" --region="$REGION" \
  --member="serviceAccount:$SA" --role=roles/run.invoker >/dev/null

# Retries: a failed wake-up (503) is tried again with a growing pause, for up to an hour, then dropped.
QUEUE_FLAGS=(--max-attempts=8 --min-backoff=30s --max-backoff=300s --max-retry-duration=3600s
  --max-concurrent-dispatches=1 --max-dispatches-per-second=1)
if exists g tasks queues describe "$QUEUE" --project="$PROJECT" --location="$REGION"; then
  g tasks queues update "$QUEUE" --project="$PROJECT" --location="$REGION" "${QUEUE_FLAGS[@]}"
else
  g tasks queues create "$QUEUE" --project="$PROJECT" --location="$REGION" "${QUEUE_FLAGS[@]}"
fi

# The server books the tasks: it may add to this queue only, and sign the task as the trigger account.
g tasks queues add-iam-policy-binding "$QUEUE" --project="$PROJECT" --location="$REGION" \
  --member="serviceAccount:$RUNTIME_SA" --role=roles/cloudtasks.enqueuer >/dev/null
g iam service-accounts add-iam-policy-binding "$SA" --project="$PROJECT" \
  --member="serviceAccount:$RUNTIME_SA" --role=roles/iam.serviceAccountUser >/dev/null

# An update makes a new revision (at 0% traffic if traffic is pinned): skipped when the values are already there.
if ! has_env; then
  g run services update "$SERVICE" --project="$PROJECT" --region="$REGION" --container="$CONTAINER" \
    --update-env-vars="^;^$(IFS=';'; echo "${WANTED[*]}")"
fi
echo "Done. Undo with: gcloud tasks queues delete $QUEUE; gcloud iam service-accounts delete $SA; and remove the four LIVE_* variables from the service."
