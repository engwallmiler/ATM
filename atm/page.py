from nicegui import ui

from .editor import PianoRoll
from .results import render_results
from .theory import FLAT_NAMES, MOODS, SCALES, SHARP_NAMES, analyze_music, midi_to_note, parse_notes


@ui.page("/")
def studio():
    ui.add_head_html('<link rel="stylesheet" href="/studio-assets/studio.css">')
    ui.colors(primary="#5b8def", secondary="#7f91ad", accent="#53c6b5", dark="#0b1020")

    with ui.column().classes("app-shell w-full px-4 py-6 gap-5"):
        with ui.row().classes("w-full items-center justify-between"):
            with ui.column().classes("gap-1"):
                ui.label("ASSISTENTE DE TEORIA MUSICAL").classes("smallcaps")
                ui.label("Explore as possibilidades das suas notas.").classes("text-2xl md:text-3xl font-bold")
                ui.label("Análise harmônica e melódica com explicações para aprender enquanto compõe.").classes("muted")

        roll = PianoRoll()

        with ui.row().classes("w-full items-start gap-5 flex-wrap"):
            with ui.card().classes("panel flex-1 min-w-[320px] p-4"):
                ui.label("1 · Seu material musical").classes("text-lg font-bold")
                mode_select = ui.select(
                    {"melody": "Melodia", "chord": "Acorde", "harmony": "Harmonia (progressão)"},
                    value="melody", label="Modo de análise").classes("w-full")
                notes_input = ui.textarea(
                    label="Notas no padrão do FL Studio",
                    placeholder="Ex.: C5, Eb5, G5",
                    value="C5, Eb5, G5").classes("w-full")
                ui.label("Separe as notas por vírgula, espaço ou ponto e vírgula. Ex.: C5, Eb5, G5.").classes("muted text-xs")
                with ui.row().classes("w-full items-end gap-2"):
                    quick_note = ui.select(SHARP_NAMES, value="C", label="Nota").classes("flex-1")
                    quick_octave = ui.select([str(x) for x in range(0, 9)], value="5", label="Oitava FL").classes("w-24")
                    spelling_select = ui.select({"#": "Sustenidos (#)", "b": "Bemóis (b)"}, value="#", label="Exibição").classes("w-40")
                def add_note_to_input() -> None:
                    token = f"{quick_note.value}{quick_octave.value}"
                    current = notes_input.value.strip().strip(",")
                    notes_input.value = f"{current}, {token}" if current else token
                ui.button("Adicionar nota", icon="add", on_click=add_note_to_input).props("outline").classes("w-full")
                with ui.row().classes("w-full gap-2"):
                    ui.button("Exemplo: Cm", on_click=lambda: (setattr(mode_select, "value", "chord"), setattr(notes_input, "value", "C5, Eb5, G5"))).props("flat").classes("flex-1")
                    ui.button("Exemplo: melodia", on_click=lambda: (setattr(mode_select, "value", "melody"), setattr(notes_input, "value", "C5, D5, Eb5, G5"))).props("flat").classes("flex-1")

            with ui.card().classes("panel flex-1 min-w-[320px] p-4"):
                ui.label("2 · Contexto musical").classes("text-lg font-bold")
                root_select = ui.select(["Auto"] + SHARP_NAMES, value="Auto", label="Nota fundamental / tônica").classes("w-full")
                scale_options = {"auto": "Detectar possibilidades", **{key: value["name"] for key, value in SCALES.items()}}
                scale_select = ui.select(scale_options, value="auto", label="Escala").classes("w-full")
                mood_select = ui.select(MOODS, value=["Hipnótico", "Melancólico", "Sombrio"],
                                        multiple=True, label="Sensações desejadas").classes("w-full").props("use-chips")
                ui.label("A tônica e a escala são opcionais. Em modo automático, o sistema apresenta hipóteses, não uma tonalidade definitiva.").classes("muted text-xs")
                ui.button("Analisar material", icon="psychology", on_click=lambda: run_analysis()).classes("w-full mt-3")

        def load_roll() -> None:
            try:
                notes, _ = parse_notes(notes_input.value or "")
            except ValueError as error:
                ui.notify(str(error), type="warning")
                return
            chord = mode_select.value in ("chord", "harmony")
            roll.run_method("loadNotes", [note.midi for note in notes], chord)

        def analyze_roll(event) -> None:
            if not (mode_select.value == "harmony" and event.args["chord"]):
                mode_select.value = "chord" if event.args["chord"] else "melody"
            notes_input.value = ", ".join(midi_to_note(midi, spelling_select.value)
                                          for midi in event.args["notes"])
            run_analysis()

        def update_roll_spelling(event) -> None:
            roll._props["names"] = SHARP_NAMES if event.value == "#" else FLAT_NAMES
            roll.update()

        def update_context() -> None:
            roll.props_context(mode_select.value, root_select.value, scale_select.value)

        for control in (mode_select, root_select, scale_select):
            control.on_value_change(update_context)

        def set_roll_tonality(event) -> None:
            root = event.args["root"]
            scale = event.args["scale"]
            if root is not None and (type(root) is not int or not 0 <= root < 12):
                return
            if scale != "auto" and scale not in SCALES:
                return
            root_select.value = "Auto" if root is None else SHARP_NAMES[root]
            scale_select.value = scale

        roll.on("tonality", set_roll_tonality)
        def set_composition_mode(event) -> None:
            mode = event.args.get("mode")
            if mode in ("melody", "chord", "harmony"):
                mode_select.value = mode

        roll.on("composition_mode", set_composition_mode)
        spelling_select.on_value_change(update_roll_spelling)
        roll.on("load_notes", load_roll)
        roll.on("analyze_roll", analyze_roll)

        result_area = ui.column().classes("w-full gap-4")
        with result_area:
            with ui.card().classes("panel w-full p-5"):
                ui.label("O resultado da análise aparecerá aqui.").classes("text-lg font-semibold")
                ui.label("Insira um acorde ou uma melodia e selecione Analisar material.").classes("muted")

        ui.label("Observação: nesta versão, a análise considera alturas das notas, não duração, ritmo, velocity ou timbre.").classes("muted text-xs pb-4")


    def run_analysis() -> None:
        try:
            result = analyze_music(
                raw_notes=notes_input.value or "",
                mode="melody" if mode_select.value == "melody" else "chord",
                root_choice=root_select.value or "Auto",
                scale_choice=scale_select.value or "auto",
                moods=mood_select.value or [],
                spelling=spelling_select.value or "#",
            )
        except ValueError as error:
            ui.notify(str(error), type="warning")
            return
        render_results(result_area, result, add_suggested_note)


    def add_suggested_note(note_text: str) -> None:
        current = (notes_input.value or "").strip().strip(",")
        notes_input.value = f"{current}, {note_text}" if current else note_text
        run_analysis()
