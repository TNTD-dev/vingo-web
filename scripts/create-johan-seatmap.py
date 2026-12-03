"""Rebuild the traced Johan Cruijff SVG and mapping template."""
from pathlib import Path
import runpy

runpy.run_path(str(Path(__file__).with_name('trace-johan-seatmap.py')), run_name='__main__')
