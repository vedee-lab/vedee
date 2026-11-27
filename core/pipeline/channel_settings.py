"""A channel's settings, as core/pipeline/channel.mjs resolves them: core/channel-defaults.json with the channel's
own channel.json painted over it. Objects merge key by key; arrays and plain values replace."""
import json
from pathlib import Path

CORE = Path(__file__).resolve().parent.parent


def merge_settings(base, over):
    if not isinstance(base, dict) or not isinstance(over, dict):
        return base if over is None else over
    out = {k: merge_settings(v, over[k]) if k in over else v for k, v in base.items()}
    out.update({k: v for k, v in over.items() if k not in base})
    return out


def read_channel(channel_dir):
    read = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))
    return merge_settings(read(CORE / "channel-defaults.json"), read(Path(channel_dir) / "channel.json"))
