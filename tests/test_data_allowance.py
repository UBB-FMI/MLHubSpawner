import asyncio
import json
import re
import unittest
from importlib.util import find_spec
from types import SimpleNamespace
from unittest.mock import Mock

from mlhubspawner.account_manager import get_privilege
from mlhubspawner.form_builder import JupyterFormBuilder


class FormFixture(SimpleNamespace):
    _machine_manager = Mock()
    _machine_manager.get_available_types.return_value = []


def build_form(email, limits, socket_path="", aliases=None):
    from mlhubspawner.mlhubspawner import MLHubSpawner

    spawner = FormFixture(
        user=SimpleNamespace(name=email),
        data_usage_socket=socket_path,
        storage_aliases=aliases or {},
        user_privilege_level=get_privilege(email),
        user_safe_username="fixture",
        user_unique_identifier=email,
        ssh_gateway_controller=Mock(),
        machine_offers={},
        form_builder=JupyterFormBuilder(),
        get_node_health_snapshot_payloads=dict,
        get_node_health_snapshot_history_payloads=dict,
        data_allowance_gib=limits,
    )
    spawner.ssh_gateway_controller.build_ui_context.return_value = {}
    return asyncio.run(MLHubSpawner._build_options_form(spawner))


class AllowanceTests(unittest.TestCase):
    def test_card_sits_between_wizard_and_session_controls(self):
        page = JupyterFormBuilder().get_html_page([])
        self.assertLess(page.index('id="launchWizard"'), page.index('id="dataAllowanceCard"'))
        self.assertLess(page.index('id="dataAllowanceCard"'), page.index('id="openGateway"'))
        card = page.split('id="dataAllowanceCard"', 1)[1].split('</section>', 1)[0]
        self.assertIn('<strong>Main home only:</strong> files may be deleted without warning if you exceed the limit.', card)
        self.assertNotIn('/bigdata', card)
        self.assertNotIn('/dataservers/', card)

    def test_home_first_card_keeps_measurement_details_collapsed(self):
        page = JupyterFormBuilder().get_html_page([])
        card = page.split('id="dataAllowanceCard"', 1)[1].split('</section>', 1)[0]
        home, auxiliary = card.split('<dt class="sr-only">Auxiliary storage</dt>')
        self.assertIn('Main home', home)
        self.assertIn('id="homeAllowance"', home)
        self.assertIn('id="auxiliary1Allowance"', auxiliary)
        self.assertIn('id="auxiliary2Allowance"', auxiliary)
        visible, details = card.split('<details class="allowance-details">')
        self.assertIn('deleted without warning', visible)
        self.assertIn('<summary aria-label="Measurement details"', details)
        self.assertIn('id="allowanceScanTimes"', details)
        self.assertIn('moved homes', details)

    @unittest.skipUnless(find_spec('jupyterhub'), 'requires the TLJH Python environment')
    def test_only_selected_account_limits_are_in_form_payload(self):
        limits = {'student': {'home': 31, 'non_home': 101},
                  'staff': {'home': 51, 'non_home': 501}}
        for email, home, other in [('a@STUD.UBBCLUJ.RO', 31, 101),
                                   ('b@ubbcluj.ro', 51, 501)]:
            page = build_form(email, limits)
            payload = json.loads(re.search(r'var formPayload = (.+);', page).group(1))
            self.assertEqual(payload['uiContext']['dataAllowanceGiB'],
                             {'home': home, 'nonHome': other})

    @unittest.skipUnless(find_spec('jupyterhub'), 'requires the TLJH Python environment')
    def test_auxiliary_names_come_from_hub_even_without_measurements(self):
        names = {'storage-59': 'New and Reliable', 'storage-58': ' Old and Brittle ',
                 'storage-53': 'Do not rename home', 'unrelated': 'Private name'}
        page = build_form('a@stud.ubbcluj.ro', {}, aliases=names)
        context = json.loads(re.search(r'var formPayload = (.+);', page).group(1))['uiContext']
        self.assertEqual(context['dataUsage'], {})
        self.assertEqual(context['storageAliases'], {'auxiliary1': 'Old and Brittle',
                                                     'auxiliary2': 'New and Reliable'})
