"""Load the pure-logic modules without importing Home Assistant.

The integration package ``__init__`` imports Home Assistant, so the tests register the
directory as a bare namespace package called ``hem`` and stub the one HA helper that
``statistics`` needs.
"""

import sys
import types
from pathlib import Path
from unittest.mock import MagicMock

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "smart_energy"

package = types.ModuleType("hem")
package.__path__ = [str(ROOT)]
sys.modules.setdefault("hem", package)

for name in ("homeassistant", "homeassistant.helpers", "homeassistant.helpers.storage"):
    sys.modules.setdefault(name, types.ModuleType(name))
sys.modules["homeassistant.helpers.storage"].Store = MagicMock
