"""Launch contract tests. Browser checks use Playwright and a local Chromium."""

import json
import re
import shutil
import unittest
from importlib.util import find_spec

from mlhubspawner.form_builder import JupyterFormBuilder


def launch_form(staff=False, stale=False):
    users = [{'username': 'person@example.org', 'shared_access_enabled': True}]
    nodes = [
        {'instance_id': 'a', 'hostname': 'N1'},
        {'instance_id': 'b', 'hostname': 'N2', 'assigned_users': users, 'assigned_user_count': 1},
    ]
    machine = {'gpu': ['A100 40GB'], 'instances': nodes, 'shared_access_enabled': True}
    snapshot = {
        'healthy': True, 'stale': stale, 'fitness_score': 82,
        'ram_used_bytes': 0, 'ram_total_bytes': 100,
        'gpus': [{'index': 0, 'memory_total_bytes': 40 << 30,
                  'memory_used_bytes': 8 << 30, 'utilization_gpu_pct': 23}],
    }
    return JupyterFormBuilder().get_html_page(
        [{'gpu': ['Other']}, machine], {'a': snapshot, 'b': snapshot},
        {'canRequestExclusive': staff},
    )


class GuidedLaunchTests(unittest.TestCase):
    def test_machine_payload_and_fields(self):
        html = launch_form()
        payload = json.loads(re.search(r'var formPayload = (.+);', html).group(1))
        self.assertEqual(payload['machines'][1]['gpu'], ['A100 40GB'])
        self.assertNotIn('<form ', html)
        self.assertNotIn('type="submit" class=', html)
        for field in ('machineSelect', 'machineInstanceId', 'sharedAccessValue'):
            self.assertEqual(html.count(f'name="{field}"'), 1)
        options = JupyterFormBuilder().get_form_options({
            'machineSelect': ['1'], 'machineInstanceId': ['b'], 'sharedAccessValue': ['true']
        })
        self.assertEqual(options, {'machineSelect': 1, 'machineInstanceId': 'b', 'sharedAccess': True})

    @unittest.skipUnless(find_spec('playwright') and shutil.which('chromium'),
                         'requires Playwright and Chromium')
    def test_wizard(self):
        from playwright.sync_api import sync_playwright

        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
            for staff, stale in [(False, False), (True, False), (False, True)]:
                page = browser.new_page()
                page.set_default_timeout(3000)
                html = launch_form(staff, stale)
                page.set_content(f'<form id="spawn_form">{html}<button type="submit">Start</button></form>')
                start = page.locator('[type=submit]')
                self.assertTrue(start.is_disabled())
                profile = page.locator('[data-action=profile]').nth(1)
                self.assertEqual(profile.locator('.gpu-title').text_content(), 'A100 40 GB VRAM')
                self.assertNotIn('node', profile.inner_text().lower())
                profile.click()
                self.assertEqual(page.locator('.chat-link').count(), 1)
                self.assertIn('users=person%40example.org', page.locator('.chat-link').get_attribute('href'))
                if stale:
                    self.assertTrue(page.locator('[data-action=review]').is_disabled())
                    self.assertTrue(start.is_disabled())
                    page.close()
                    continue
                page.locator('[data-action=node]').nth(1).click()
                page.locator('[data-action=review]').click()
                self.assertEqual(page.locator('.dial b').all_text_contents(), ['32 GiB', '23%', '0%'])
                self.assertTrue(start.is_enabled())
                self.assertEqual(page.evaluate("Object.fromEntries(new FormData(document.querySelector('form')))"),
                                 {'machineSelect': '1', 'machineInstanceId': 'b', 'sharedAccessValue': 'true'})
                if staff:
                    page.locator('#sharedAccess').uncheck()
                    self.assertTrue(start.is_disabled())
                    self.assertEqual(page.locator('#machineInstanceId').input_value(), '')
                    self.assertTrue(page.locator('[data-action=node]').nth(1).is_disabled())
                else:
                    self.assertFalse(page.locator('#sharedAccess').count())
                page.close()
            browser.close()
