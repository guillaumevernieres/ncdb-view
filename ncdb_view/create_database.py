import argparse
from pathlib import Path


SCANNERS = {
    "marine": "ncdb.scanners.marine_da_scanner:MarineDAScanner",
    "obsforge": "ncdb.scanners.obsforge_scanner:ObsForgeScanner",
}


def _read_paths_file(path):
    paths = []
    with path.open() as f:
        for line in f:
            stripped = line.strip()
            if stripped and not stripped.startswith("#"):
                paths.append(stripped)
    return paths


def _load_object(spec):
    module_name, object_name = spec.split(":", 1)
    module = __import__(module_name, fromlist=[object_name])
    return getattr(module, object_name)


def main():
    parser = argparse.ArgumentParser(
        description="Create or update an NCDB SQLite database by scanning data roots."
    )
    parser.add_argument(
        "--db",
        required=True,
        help="Path to the NCDB SQLite database to create or update.",
    )
    parser.add_argument(
        "--scanner",
        choices=sorted(SCANNERS),
        default="marine",
        help="Scanner implementation to use.",
    )
    parser.add_argument(
        "--n-cycles",
        type=int,
        default=-1,
        help="Number of cycles to scan per path. Use -1 for all cycles.",
    )
    parser.add_argument(
        "--paths-file",
        type=Path,
        help="Optional newline-delimited file of data root paths. Blank lines and # comments are ignored.",
    )
    parser.add_argument(
        "paths",
        nargs="*",
        help="One or more data root paths to scan.",
    )

    args = parser.parse_args()

    paths = list(args.paths)
    if args.paths_file:
        paths.extend(_read_paths_file(args.paths_file))

    if not paths:
        parser.error("provide at least one path or --paths-file")

    Database = _load_object("ncdb.api.database:Database")
    scanner_cls = _load_object(SCANNERS[args.scanner])

    db = Database(args.db)

    for path in paths:
        print(f"Scanning {path}")
        db.scan(
            data_root=path,
            scanner_cls=scanner_cls,
            n_cycles=args.n_cycles,
            callback=print,
        )

    print(f"Database written to {args.db}")


if __name__ == "__main__":
    main()
