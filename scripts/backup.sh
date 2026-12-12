#!/usr/bin/env bash
# Nightly backup of wedding.db (run from cron on the server).
# TODO: sqlite3 wedding.db ".backup 'backups/wedding-$(date +%F).db'" and keep the last 30.
