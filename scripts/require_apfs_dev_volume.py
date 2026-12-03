#!/usr/bin/env python3
"""Exit before development writes if the expected NAS APFS volume is unavailable."""
import json
import os
from pathlib import Path

VOLUME = Path("/Volumes/DOUL-Development")
EXPECTED_VOLUME_ID = "048ed235-5688-4d53-b09b-c42fe26be50a"
MARKER = VOLUME / ".doul-development-volume.json"
PROJECT = VOLUME / "work" / "DOUL_Supervision-main"

def main():
    if not os.path.ismount(VOLUME):
        raise SystemExit("ERROR: DOUL-Development is not mounted; refusing development writes")
    try:
        metadata = json.loads(MARKER.read_text())
    except (OSError, ValueError) as exc:
        raise SystemExit("ERROR: APFS mount marker missing or unreadable") from exc
    if metadata.get("id") != EXPECTED_VOLUME_ID or not PROJECT.is_dir():
        raise SystemExit("ERROR: wrong APFS mount or missing project; refusing development writes")
    print(str(PROJECT))

if __name__ == "__main__":
    main()
