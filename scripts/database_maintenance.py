"""Apply migrations or back up and validate the SQLite database."""
import argparse
import os
import sqlite3
from contextlib import closing
from pathlib import Path

from backend.coach_threads import SCHEMA as COACH_SCHEMA
from backend.config import load_settings
from backend.db import Database
from backend.research.store import install as install_research


def verify(conn):
    if conn.execute("PRAGMA integrity_check").fetchall() != [("ok",)] or conn.execute("PRAGMA foreign_key_check").fetchone():
        raise RuntimeError("Database integrity or foreign-key check failed.")


def open_readonly(path):
    return sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)


def copy(source, target):
    fd = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.close(fd)
    try:
        with closing(open_readonly(source)) as src, closing(sqlite3.connect(target)) as dst:
            verify(src)
            src.backup(dst)
            verify(dst)
    except Exception:
        target.unlink()
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("migrate", "backup", "verify", "restore"))
    parser.add_argument("path", type=Path, nargs="?")
    parser.add_argument("--target", type=Path)
    args = parser.parse_args()
    database = load_settings().data_dir / "app.db"
    if args.operation == "migrate":
        db = Database(database)
        with db.connect() as conn:
            conn.executescript(COACH_SCHEMA)
        install_research(db)
    elif args.path is None:
        parser.error("A database or backup path is required.")
    elif args.operation == "backup":
        copy(database, args.path)
    elif args.operation == "verify":
        with closing(open_readonly(args.path)) as conn:
            verify(conn)
    elif args.target is None:
        parser.error("Specify a new restore file with --target. Existing databases are never overwritten.")
    else:
        copy(args.path, args.target)
    print("Database operation verified.")


if __name__ == "__main__":
    main()
