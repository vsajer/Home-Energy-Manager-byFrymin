import sys
import types
from unittest.mock import MagicMock

# The audit log needs one more Home Assistant helper than conftest stubs.
dispatcher = types.ModuleType("homeassistant.helpers.dispatcher")
dispatcher.async_dispatcher_send = MagicMock()
sys.modules.setdefault("homeassistant.helpers.dispatcher", dispatcher)

from hem.audit import AuditLog  # noqa: E402


def test_the_log_keeps_the_newest_thousand_records():
    log = AuditLog(None, "entry")
    for number in range(1005):
        log.record("settings", str(number))
    assert len(log.records) == 1000
    assert log.records[0]["action"] == "1004"
    assert log.records[-1]["action"] == "5"
