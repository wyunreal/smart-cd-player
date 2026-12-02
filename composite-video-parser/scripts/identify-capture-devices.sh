#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SERVICE_DIR="$(cd -- "${SCRIPT_DIR}/.." && pwd)"
REPO_ROOT="$(cd -- "${SERVICE_DIR}/.." && pwd)"

CONFIG="${CONFIG:-${SERVICE_DIR}/config.json}"
NAMESPACE="${NAMESPACE:-default}"
POD_LABEL="${POD_LABEL:-app.kubernetes.io/name=composite-video-parser}"
POD="${POD:-}"
MODE="k8s"
WRITE=0
CHECK=0
JSON=0
FORCE=0

usage() {
  cat <<'EOF'
Usage: identify-capture-devices.sh [options]

Identifies the V4L2 capture nodes used by composite-video-parser and suggests
which /dev/v4l/by-path/... path belongs to player-1 and player-2.

Options:
  --k8s              Inspect the running composite-video-parser pod (default).
  --local            Inspect /dev/v4l directly (run this on the K3s node).
  --config <path>    config.json to inspect/update (default: <service>/config.json).
  --namespace <ns>   Kubernetes namespace (default: default).
  --pod <name>       Pod name (default: auto-detect by label).
  --write            Rewrite player-1/player-2 device paths in config.json.
  --check            Exit non-zero if config does not match the detected cards.
  --json             Print the detected devices as JSON.
  --force            With --write, allow writing even if detection is ambiguous.
  -h, --help         Show this help.

The two capture cards expose the same USB serial, so the script classifies
them by capabilities:
  * player-1 card: larger formats (normally YUYV 720x576) and brightness control.
  * player-2 card: limited formats (YUYV 480x320, MJPG 720x480) and no brightness.

If both cards ever expose identical capabilities, the script cannot tell them
apart by software. Power on one CD player and check /frame?id=player-1 (or
player-2) to confirm which card sees which player, then use --force if needed.
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --k8s) MODE="k8s" ;;
    --local) MODE="local" ;;
    --config) CONFIG="${2:?--config requires a path}"; shift ;;
    --namespace) NAMESPACE="${2:?--namespace requires a value}"; shift ;;
    --pod) POD="${2:?--pod requires a value}"; shift ;;
    --write) WRITE=1 ;;
    --check) CHECK=1 ;;
    --json) JSON=1 ;;
    --force) FORCE=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

die() {
  echo "Error: $*" >&2
  exit 1
}

if [ "$MODE" = "k8s" ]; then
  command -v kubectl >/dev/null 2>&1 || die "kubectl is not available; use --local on the node."
  if [ -z "$POD" ]; then
    POD="$(kubectl -n "$NAMESPACE" get pods -l "$POD_LABEL" \
      --field-selector=status.phase=Running -o name 2>/dev/null \
      | head -n 1 | cut -d/ -f2)"
  fi
  [ -n "$POD" ] || die "No running pod found with label $POD_LABEL in namespace $NAMESPACE."
  DEV_ROOT="/host-dev"
  remote() { kubectl -n "$NAMESPACE" exec "$POD" -- "$@"; }
else
  DEV_ROOT="/dev"
  [ -d "$DEV_ROOT/v4l/by-path" ] \
    || die "$DEV_ROOT/v4l/by-path does not exist; run this on the K3s node or use --k8s."
  command -v v4l2-ctl >/dev/null 2>&1 \
    || die "v4l2-ctl is not installed locally; use --k8s."
  remote() { "$@"; }
fi

remote sh -c 'command -v v4l2-ctl >/dev/null 2>&1' \
  || die "v4l2-ctl is not available inside the inspection environment."

# List capture nodes (index0 only; index1 is UVC metadata). The same device can
# appear through both the usb-0 and usbv2 by-path links, so keep one path per
# resolved /dev/videoN, preferring the usb-0 spelling used in config.json.
list_output="$(
  remote sh -c '
    root="$1"
    for link in "$root"/v4l/by-path/*-video-index0; do
      [ -e "$link" ] || continue
      dev="$(readlink -f "$link")"
      printf "%s|%s\n" "$dev" "$link"
    done
  ' sh "$DEV_ROOT"
)"

devices="$(
  printf '%s\n' "$list_output" \
    | awk -F'|' '
        $0 == "" { next }
        {
          if (!($1 in chosen) || ($2 !~ /usbv2/ && chosen[$1] ~ /usbv2/)) {
            chosen[$1] = $2
          }
        }
        END {
          for (dev in chosen) print dev "|" chosen[dev]
        }
      ' \
    | sort
)"

[ -n "$devices" ] || die "No capture devices found under $DEV_ROOT/v4l/by-path."

declare -a PATHS=() DEVS=() YUYV=() MJPG=() BRIGHTNESS=() SCORES=() PLAYERS=()
declare -A PATH_BY_PLAYER=()
CONFIDENT=1

parse_max() {
  awk -v want="$1" '
    /^[[:space:]]*\[[0-9]+\]:/ {
      fmt = $2
      gsub(/[^A-Za-z0-9]/, "", fmt)
    }
    /Size: Discrete/ && fmt == want {
      split($3, size, "x")
      area = size[1] * size[2]
      if (area > max) { max = area; dim = $3 }
    }
    END { if (dim) print dim }
  '
}

area_of() {
  case "$1" in
    *x*) local w="${1%x*}" h="${1#*x}"; echo $((w * h)) ;;
    *) echo 0 ;;
  esac
}

while IFS='|' read -r dev path; do
  [ -n "$dev" ] || continue
  formats="$(remote v4l2-ctl -d "$path" --list-formats-ext 2>/dev/null || true)"
  ctrls="$(remote v4l2-ctl -d "$path" --list-ctrls 2>/dev/null || true)"
  yuyv="$(printf '%s\n' "$formats" | parse_max YUYV)"
  mjpg="$(printf '%s\n' "$formats" | parse_max MJPG)"
  yuyv="${yuyv:-unknown}"
  mjpg="${mjpg:-unknown}"
  brightness="no"
  if printf '%s\n' "$ctrls" | grep -qE '^[[:space:]]*brightness[[:space:]]'; then
    brightness="yes"
  fi
  score="$(area_of "$yuyv")"
  [ "$score" -gt 0 ] || score="$(area_of "$mjpg")"
  PATHS+=("$path")
  DEVS+=("$dev")
  YUYV+=("$yuyv")
  MJPG+=("$mjpg")
  BRIGHTNESS+=("$brightness")
  SCORES+=("$score")
done <<< "$devices"

# Sort candidates by capability score, highest first. The player-1 card is the
# one with the larger capture modes (and normally a brightness control).
mapfile -t order < <(
  for i in "${!PATHS[@]}"; do
    printf '%s %s\n' "${SCORES[$i]}" "$i"
  done | sort -rn -k1,1 | awk '{print $2}'
)

if [ "${#order[@]}" -lt 2 ]; then
  CONFIDENT=0
  echo "Warning: fewer than two capture cards detected." >&2
fi

for position in "${!order[@]}"; do
  i="${order[$position]}"
  case "$position" in
    0) PLAYERS[$i]="player-1" ;;
    1) PLAYERS[$i]="player-2" ;;
    *) PLAYERS[$i]="?" ;;
  esac
done

# Equal capabilities mean there is no reliable automatic distinction.
if [ "${#order[@]}" -ge 2 ]; then
  a="${order[0]}"
  b="${order[1]}"
  if [ "${SCORES[$a]}" -eq "${SCORES[$b]}" ] \
    && [ "${BRIGHTNESS[$a]}" = "${BRIGHTNESS[$b]}" ]; then
    CONFIDENT=0
    echo "Warning: both cards expose the same capabilities; the player assignment is a guess." >&2
    echo "         Power on one CD and compare /frame?id=player-1 and /frame?id=player-2." >&2
  fi
fi

for i in "${!PATHS[@]}"; do
  PATH_BY_PLAYER["${PLAYERS[$i]}"]="${PATHS[$i]}"
done

if [ "$JSON" -eq 1 ]; then
  printf '{'
  first=1
  for i in "${!PATHS[@]}"; do
    [ "$first" -eq 1 ] || printf ','
    first=0
    printf '"%s":{"suggested":"%s","path":"%s","device":"%s","yuyvMax":"%s","mjpgMax":"%s","brightness":%s}' \
      "$i" "${PLAYERS[$i]}" "${PATHS[$i]}" "${DEVS[$i]}" \
      "${YUYV[$i]}" "${MJPG[$i]}" \
      "$([ "${BRIGHTNESS[$i]}" = "yes" ] && echo true || echo false)"
  done
  printf '}\n'
else
  if [ "$MODE" = "k8s" ]; then
    echo "Capture devices found via pod ${POD}:"
  else
    echo "Capture devices found in local /dev:"
  fi
  echo
  printf '%-10s  %-58s  %-14s  %-14s  %-11s  %s\n' \
    "PLAYER" "BY-PATH" "YUYV max" "MJPG max" "BRIGHTNESS" "VIDEO NODE"
  for i in "${!PATHS[@]}"; do
    printf '%-10s  %-58s  %-14s  %-14s  %-11s  %s\n' \
      "${PLAYERS[$i]}" "${PATHS[$i]}" "${YUYV[$i]}" "${MJPG[$i]}" \
      "${BRIGHTNESS[$i]}" "${DEVS[$i]}"
  done
  echo

  if [ -f "$CONFIG" ]; then
    echo "Config: $CONFIG"
    configured="$(
      node -e '
        const fs = require("fs");
        const config = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
        for (const [id, stream] of Object.entries(config.streams || {})) {
          const device = stream && stream.capture && stream.capture.device;
          if (device) console.log(id + "\t" + device);
        }
      ' "$CONFIG"
    )"
    mismatch=0
    while IFS=$'\t' read -r player device; do
      [ -n "$player" ] || continue
      expected="${PATH_BY_PLAYER[$player]:-}"
      if [ -z "$expected" ]; then
        printf '  %-10s %s  (no candidate detected)\n' "$player" "$device"
        mismatch=1
        continue
      fi
      if [ "$device" = "$expected" ]; then
        printf '  %-10s %s  OK\n' "$player" "$device"
        continue
      fi
      printf '  %-10s %s\n' "$player" "$device"
      present="no"
      belongs_to=""
      for i in "${!PATHS[@]}"; do
        if [ "${PATHS[$i]}" = "$device" ]; then
          present="yes"
          belongs_to="${PLAYERS[$i]}"
          break
        fi
      done
      if [ "$present" = "yes" ]; then
        printf '  %-10s   -> exists, but belongs to %s\n' "" "$belongs_to"
      else
        printf '  %-10s   -> path does not exist\n' ""
      fi
      mismatch=1
    done <<< "$configured"
    if [ "$mismatch" -eq 0 ]; then
      echo "  All configured paths match the detected cards."
    fi
    if [ "$CHECK" -eq 1 ] && [ "$mismatch" -ne 0 ]; then
      exit 1
    fi
  else
    echo "Config not found: $CONFIG" >&2
    [ "$CHECK" -eq 0 ] || exit 1
  fi
fi

if [ "$WRITE" -eq 1 ]; then
  [ -n "${PATH_BY_PLAYER[player-1]:-}" ] || die "Could not identify player-1."
  [ -n "${PATH_BY_PLAYER[player-2]:-}" ] || die "Could not identify player-2."
  [ -f "$CONFIG" ] || die "Config not found: $CONFIG"
  if [ "$CONFIDENT" -ne 1 ] && [ "$FORCE" -ne 1 ]; then
    die "Detection is ambiguous; verify the cards first or pass --force."
  fi

  node - "$CONFIG" "${PATH_BY_PLAYER[player-1]}" "${PATH_BY_PLAYER[player-2]}" <<'NODE'
const fs = require("fs");
const [file, player1, player2] = process.argv.slice(2);
let text = fs.readFileSync(file, "utf8");
const updates = { "player-1": player1, "player-2": player2 };
for (const [id, device] of Object.entries(updates)) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `("${escaped}"\\s*:\\s*\\{[\\s\\S]*?"device"\\s*:\\s*)"[^"]*"`,
  );
  if (!re.test(text)) {
    console.error(`Could not find the device field for ${id} in ${file}`);
    process.exit(1);
  }
  text = text.replace(re, `$1"${device}"`);
}
fs.writeFileSync(file, text);
NODE

  echo "Updated $CONFIG:"
  if git -C "$REPO_ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git -C "$REPO_ROOT" --no-pager diff -- "$CONFIG" || true
  else
    grep -n '"device"' "$CONFIG"
  fi
fi
