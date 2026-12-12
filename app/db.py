"""SQLite connection and queries.

TODO (phase 2):
- open wedding.db with PRAGMA journal_mode=WAL and PRAGMA foreign_keys=ON
- run schema.sql on first start
- query helpers: get_invite_by_token, create_rsvp, update_rsvp, ...
- check the seat limit inside a transaction (BEGIN IMMEDIATE)
"""
