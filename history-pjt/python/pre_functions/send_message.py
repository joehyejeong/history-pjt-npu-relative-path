# functions/send_message.py
# Electron으로 메시지 전송

import json
import sys


def send_message(message_type, message):
    """Electron으로 메시지 전송"""
    try:
        message_dict = {
            "type": message_type,
            "message": message
        }
        
        json_string = json.dumps(message_dict, ensure_ascii=False)
        print(json_string, flush=True)
    except Exception as e:
        print(f"Error sending message: {e}", file=sys.stderr)
