"""Tokens, edit codes and admin login.

TODO:
- invite tokens: secrets.token_urlsafe(6)
- edit codes: 8 chars from an unambiguous alphabet, shown as XXXX-XXXX
- admin password hashing (e.g. argon2 / bcrypt) and session cookie
- rate limiting for token lookups and RSVP submissions
"""
