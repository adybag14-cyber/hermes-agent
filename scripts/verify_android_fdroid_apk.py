#!/usr/bin/env python3
"""Reject the Play/GMS/Firebase DEX regression before publishing a Full APK.

These are the relevant F-Droid SUSS code families, not a replacement for the
upstream scanner (which also checks other packages and signing blocks).
https://fdroid.gitlab.io/fdroid-suss/suss.json
"""

from __future__ import annotations

import argparse
from pathlib import Path
import re
import zipfile

if __package__:
    from .verify_android_source_bound_artifact import (
        SourceBindingError,
        _dex_entry_names,
        _dex_string_values,
    )
else:
    from verify_android_source_bound_artifact import (
        SourceBindingError,
        _dex_entry_names,
        _dex_string_values,
    )


# Match package boundaries and array type descriptors, not arbitrary text. The
# open-source Firebase encoders are not part of the SUSS Firebase signature.
FORBIDDEN = re.compile(
    rb"\[*Lcom/google/(?:android/gms/|android/play/(?:core|appupdate|integrity|review)/"
    rb"|firebase/(?!encoders/))"
)


def verify(apk: Path) -> list[str]:
    if apk.suffix.lower() != ".apk":
        raise ValueError("Expected a Full APK")
    violations: set[bytes] = set()
    with zipfile.ZipFile(apk) as archive:
        entries = _dex_entry_names(archive, apk)
        if not entries:
            raise SourceBindingError("APK contains no application DEX")
        if any(name.lower().endswith(".dex") and name not in entries for name in archive.namelist()):
            raise SourceBindingError("APK contains unexpected DEX outside the application sequence")
        for name in entries:
            # A missing transitive dependency can still leave offending references
            # in the caller. Inspect type_ids (definitions AND references).
            types = _dex_string_values(archive.read(name), f"{apk}!/{name}", types_only=True)
            violations.update(t.lstrip(b"[") for t in types if FORBIDDEN.match(t))
    if violations:
        sample = ", ".join(repr(t) for t in sorted(violations)[:5])
        raise ValueError(f"Forbidden Play/GMS/Firebase types in {apk} ({len(violations)}): {sample}")
    return entries


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    args = parser.parse_args()
    entries = verify(args.apk)
    print(f"Full APK Play/GMS/Firebase check passed: {args.apk} ({len(entries)} DEX)")


if __name__ == "__main__":
    main()
