# historyAI_GUI.py
# History Interview GUI Entry Point

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from functions.send_message import send_message
from main import HistoryBridge

if __name__ == "__main__":
    try:
        bridge = HistoryBridge()
        bridge.run()
    except KeyboardInterrupt:
        send_message("info", "Interrupted by user")
    except Exception as e:
        send_message("error", f"Fatal error: {e}")
        import traceback
        send_message("error", traceback.format_exc())
    finally:
        sys.exit(0)