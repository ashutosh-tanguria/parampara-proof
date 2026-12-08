"""Provision one app operational role by existing account username."""
import argparse

from backend.config import load_settings
from backend.db import Database
from backend.ecosystem import audit

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("username")
parser.add_argument("role", choices=("administrator", "moderator", "support"))
parser.add_argument("--revoke", action="store_true")
args = parser.parse_args()

with Database(load_settings().data_dir / "app.db").connect() as conn:
    conn.execute("BEGIN IMMEDIATE")
    user = conn.execute("SELECT id FROM users WHERE username=? AND is_demo=0", (args.username.strip().lower(),)).fetchone()
    if not user:
        parser.error("An existing non-demo account is required.")
    query = ("DELETE FROM product_roles WHERE user_id=? AND role=?" if args.revoke
             else "INSERT OR IGNORE INTO product_roles VALUES (?,?)")
    conn.execute(query, (user["id"], args.role))
    audit(conn, None, "staff_revoked" if args.revoke else "staff_granted", f"{user['id']}/{args.role}")
