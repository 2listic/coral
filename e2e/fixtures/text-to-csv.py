"""Write the selected text as one CSV record per line."""

import csv
import sys
from pathlib import Path

source, destination = map(Path, sys.argv[1:])
with source.open(encoding="utf-8") as text, destination.open(
    "w", encoding="utf-8", newline=""
) as table:
    writer = csv.writer(table, lineterminator="\n")
    writer.writerow(("line", "text", "characters"))
    for number, line in enumerate(text, start=1):
        content = line.removesuffix("\n")
        writer.writerow((number, content, len(content)))
print("Converting TXT → CSV")
