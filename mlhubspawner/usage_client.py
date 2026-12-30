"""Bounded local Space Watchdog lookup for a single spawn form."""

import asyncio
import json
import time
from datetime import datetime, timezone


HOSTS = {"storage-53": "home", "storage-58": "auxiliary1", "storage-59": "auxiliary2"}
MAX_AGE_NS = 86400 * 10**9


async def _request(socket_path, email):
    reader, writer = await asyncio.open_unix_connection(socket_path, limit=4096)
    try:
        writer.write(json.dumps(email).encode() + b"\n")
        await writer.drain()
        line = await reader.readline()
        if not line.endswith(b"\n"):
            return {}
        return json.loads(line)
    finally:
        writer.close()


def _validated(rows, now):
    if not isinstance(rows, dict) or set(rows) != set(HOSTS):
        return {}
    result = {}
    for host, key in HOSTS.items():
        row = rows[host]
        if not isinstance(row, dict):
            return {}
        status = row.get("status")
        limit = row.get("limit_gib")
        used = row.get("used_bytes")
        stamp = row.get("scanned_ns")
        if (status not in ("ok", "stale", "failed", "missing", "no_record") or
                type(limit) is not int or not 1 <= limit <= 99999 or
                (stamp is not None and (type(stamp) is not int or not 0 < stamp <= now))):
            return {}
        if status == "ok":
            if not stamp or type(used) is not int or not 0 <= used < 2**53:
                return {}
            if now - stamp >= MAX_AGE_NS:
                status, used = "stale", None
        elif used is not None:
            return {}
        result[key] = {
            "status": status, "limitGiB": limit, "usedBytes": used,
            "measured": datetime.fromtimestamp(stamp / 1e9, timezone.utc).strftime(
                "%Y-%m-%d %H:%M UTC") if stamp else None,
        }
    return result


async def fetch_usage(socket_path, email, timeout=0.5):
    if not socket_path:
        return {}
    try:
        rows = await asyncio.wait_for(_request(socket_path, email), timeout)
        return _validated(rows, time.time_ns())
    except (OSError, asyncio.TimeoutError, ValueError, RecursionError):
        return {}
