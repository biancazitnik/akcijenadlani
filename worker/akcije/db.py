import json
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from . import config


@contextmanager
def connect():
    with psycopg.connect(config.DATABASE_URL, row_factory=dict_row, autocommit=True, prepare_threshold=None) as conn:
        yield conn


def log_error(conn, scope: str, ref: str | None, message: str, details: dict | None = None):
    conn.execute(
        "insert into error_log (scope, ref, message, details) values (%s, %s, %s, %s)",
        (scope, ref, message[:2000], Jsonb(details) if details else None),
    )


J = Jsonb
dumps = json.dumps
