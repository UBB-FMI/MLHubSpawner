import asyncio
import json
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from mlhubspawner import usage_client


class UsageClientTests(unittest.IsolatedAsyncioTestCase):
    async def test_per_request_identity_and_updated_limits(self):
        requests = []
        limits = [30, 50, 45]

        async def handler(reader, writer):
            requests.append(json.loads(await reader.readline()))
            size = len(requests) * 1024**3
            data = {h: dict(status='ok', used_bytes=size, scanned_ns=time.time_ns(),
                            limit_gib=limits[len(requests) - 1]) for h in usage_client.HOSTS}
            writer.write(json.dumps(data).encode() + b'\n')
            await writer.drain()
            writer.close()

        with tempfile.TemporaryDirectory() as folder:
            path = str(Path(folder) / 'usage.sock')
            async with await asyncio.start_unix_server(handler, path):
                names = ['a@stud.ubbcluj.ro', 'b@ubbcluj.ro', 'a@stud.ubbcluj.ro']
                for i, name in enumerate(names):
                    result = await usage_client.fetch_usage(path, name)
                    self.assertEqual(result['home']['usedBytes'], (i + 1) * 1024**3)
                    self.assertEqual(result['home']['limitGiB'], limits[i])
                    self.assertNotIn('@', json.dumps(result))
                self.assertEqual(names, requests)

    async def test_unavailable_timeout_and_malformed_results_fall_back(self):
        for error in (PermissionError, FileNotFoundError, ConnectionResetError, ValueError):
            with patch.object(usage_client, '_request', side_effect=error):
                self.assertEqual(await usage_client.fetch_usage('sock', 'alice'), {})
        with patch.object(usage_client, '_request', return_value={'storage-53': 'bad'}):
            self.assertEqual(await usage_client.fetch_usage('sock', 'alice'), {})

        async def delayed(*_):
            await asyncio.sleep(10)

        with patch.object(usage_client, '_request', side_effect=delayed):
            self.assertEqual(await usage_client.fetch_usage('sock', 'alice', timeout=0.01), {})

    def test_bad_values_and_old_data_are_not_displayed(self):
        now = time.time_ns()
        rows = {h: dict(status='ok', used_bytes=0, scanned_ns=now,
                        limit_gib=100) for h in usage_client.HOSTS}
        rows['storage-53']['scanned_ns'] -= usage_client.MAX_AGE_NS
        rows['storage-58'].update(status='failed', used_bytes=None)
        result = usage_client._validated(rows, now)
        self.assertEqual(result['home']['status'], 'stale')
        self.assertIsNone(result['home']['usedBytes'])
        self.assertEqual(result['auxiliary1']['status'], 'failed')
        self.assertEqual(result['auxiliary2']['usedBytes'], 0)
        for value in (True, -1, 0.1, '32', None):
            rows['storage-59']['used_bytes'] = value
            self.assertEqual(usage_client._validated(rows, now), {})
