"""Grant or revoke an existing account's coordinator access from the server console."""
import argparse

from backend.config import load_settings
from backend.db import Database
from backend.research.store import audit, install, register, row, write


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["grant", "revoke"])
    parser.add_argument("username", help="Existing account login")
    args = parser.parse_args()
    database = Database(load_settings().data_dir / "app.db")
    install(database)
    with database.connect() as db:
        write(db)
        account = row(db, "SELECT id, is_demo FROM users WHERE username=?", (args.username.strip().lower(),))
        if not account or account["is_demo"]:
            parser.error("Choose an existing, non-demo account.")
        uid = account["id"]
        code = register(db, uid)
        if args.action == "grant":
            db.execute("INSERT OR IGNORE INTO research_staff VALUES (?)", (uid,))
        else:
            db.execute("DELETE FROM research_staff WHERE user_id=?", (uid,))
        audit(db, None, "staff_" + args.action, code)
    print("Coordinator access updated.")


if __name__ == "__main__":
    main()
