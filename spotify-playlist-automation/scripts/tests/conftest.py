"""pytest の共通設定。scripts/ を import できるようにする（scripts はパッケージではなく単体スクリプトの集まりのため）。"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
