from pathlib import Path

from nicegui import app
from nicegui.element import Element

from .theory import CHORD_TYPES, SCALES, SHARP_NAMES

app.add_static_files("/studio-assets", Path(__file__).with_name("assets"), max_cache_age=0)


class PianoRoll(Element, component="assets/piano_roll.js"):
    def __init__(self):
        super().__init__()
        self._props.update(names=SHARP_NAMES, scales=SCALES, chords=CHORD_TYPES)
        self.props_context("melody", "Auto", "auto")

    def props_context(self, mode, root, scale):
        self._props.update(mode=mode, root=None if root == "Auto" else SHARP_NAMES.index(root), scale=scale)
        self.update()
