"""Entrada da aplicação ATM."""

from nicegui import ui
from nicegui.native import find_open_port

from atm.page import studio


if __name__ in {"__main__", "__mp_main__"}:
    port = find_open_port(start_port=8080)
    ui.run(title="Assistente de Teoria Musical", host="127.0.0.1", port=port,
           reload=False, show=True, dark=True)
