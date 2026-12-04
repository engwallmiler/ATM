from nicegui import ui

from .theory import interval_name, note_name


def render_results(result_area, data: dict, add_suggested_note) -> None:
    result_area.clear()
    notes = data["notes"]
    mode = data["mode"]
    scale = data["scale"]
    chord = data["chord"]
    spelling = data["spelling"]

    with result_area:
        # Input and diagnosis
        with ui.card().classes("panel w-full p-4"):
            ui.label("ANÁLISE DO MATERIAL").classes("smallcaps")
            ui.label("Acorde" if mode == "chord" else "Melodia").classes("text-xl font-bold")
            with ui.row().classes("gap-1 flex-wrap"):
                for note in notes:
                    ui.label(note.text).classes("note-pill")
            if mode == "chord":
                if chord:
                    ui.label(f"Acorde mais provável: {chord['name']}").classes("text-lg font-semibold good")
                    if chord["exact"]:
                        ui.label("As classes de altura inseridas correspondem exatamente à estrutura identificada.").classes("muted text-sm")
                    else:
                        missing_names = ", ".join(note_name(pc, spelling) for pc in chord["missing"]) or "nenhuma"
                        extra_names = ", ".join(note_name(pc, spelling) for pc in chord["extra"]) or "nenhuma"
                        ui.label(f"Possíveis notas ausentes: {missing_names}. Notas adicionais: {extra_names}.").classes("muted text-sm")
                else:
                    ui.label("Não foi possível identificar um acorde comum com segurança.").classes("warn text-sm")
                    ui.label("Isso não significa que esteja errado: pode ser uma estrutura incompleta, ambígua ou um voicing mais complexo.").classes("muted text-sm")
            else:
                ui.label("Sequência reconhecida como melodia. A ordem das notas foi preservada.").classes("muted text-sm")
                if len(notes) == 1:
                    ui.label("Adicione mais notas para analisar o movimento melódico.").classes("muted text-sm")

        # Scale/context
        with ui.card().classes("panel w-full p-4"):
            ui.label("CONTEXTO TONAL").classes("smallcaps")
            ui.label(f"{scale['root']} {scale['name']}").classes("text-xl font-bold")
            if data["root_manual"] and data["scale_manual"]:
                ui.label("Tônica e escala informadas manualmente.").classes("good text-sm")
            elif data["root_manual"]:
                ui.label("Tônica informada manualmente; tipo de escala estimado.").classes("muted text-sm")
            elif data["scale_manual"]:
                ui.label("Tipo de escala informado; tônica estimada automaticamente.").classes("muted text-sm")
            else:
                ui.label("Hipótese automática: a escolha da tonalidade não é conclusiva sem contexto harmônico e musical adicional.").classes("muted text-sm")
            ui.label(f"Compatibilidade: {data['compatible_count']} de {data['unique_count']} classes de notas distintas pertencem à escala.").classes("text-sm")
            if data["outside"]:
                outside_text = ", ".join(note_name(pc, spelling) for pc in data["outside"])
                ui.label(f"Notas fora dessa escala: {outside_text}. Podem funcionar como cromatismos ou tensões intencionais.").classes("warn text-sm")
            else:
                ui.label("Todas as classes de notas inseridas pertencem à escala selecionada.").classes("good text-sm")
            if not (data["root_manual"] and data["scale_manual"]):
                ui.label("Outras escalas compatíveis").classes("font-semibold mt-2")
                for possibility in data["ranked_scales"][:5]:
                    score_text = f"{possibility['matched']}/{possibility['total']} notas"
                    ui.label(f"• {possibility['root']} {possibility['name']} — {score_text}").classes("muted text-sm")

        # Intervals
        with ui.card().classes("panel w-full p-4"):
            ui.label("INTERVALOS E MOVIMENTO").classes("smallcaps")
            if mode == "melody":
                if data["intervals"]:
                    for item in data["intervals"]:
                        ui.label(f"{item['from']} → {item['to']}: {item['name']} ({item['semitones']} semitons)").classes("text-sm")
                else:
                    ui.label("Ainda não há intervalos para calcular.").classes("muted text-sm")
                if len(notes) >= 2:
                    deltas = [notes[i + 1].midi - notes[i].midi for i in range(len(notes) - 1)]
                    steps = sum(1 for d in deltas if abs(d) <= 2)
                    leaps = sum(1 for d in deltas if abs(d) >= 5)
                    ui.label(f"Movimento: {steps} movimento(s) por grau conjunto e {leaps} salto(s) de 4ª ou maior.").classes("muted text-sm mt-2")
            else:
                reference = chord["root_pc"] if chord else min(notes, key=lambda n: n.midi).pitch_class
                for note in notes:
                    distance = (note.pitch_class - reference) % 12
                    ui.label(f"{note.text}: {interval_name(distance)} em relação à fundamental provável.").classes("text-sm")

        # Suggestions
        with ui.card().classes("panel w-full p-4"):
            ui.label("PRÓXIMAS POSSIBILIDADES").classes("smallcaps")
            ui.label("Sugestões priorizadas pelo contexto e pelas sensações selecionadas.").classes("muted text-sm mb-2")
            if not data["suggestions"]:
                ui.label("Não foram encontradas sugestões diatônicas nesse registro. Experimente outra escala ou uma oitava diferente.").classes("warn")
            for suggestion in data["suggestions"]:
                with ui.row().classes("result-card w-full items-center justify-between flex-wrap"):
                    with ui.column().classes("gap-1 flex-1 min-w-[220px]"):
                        with ui.row().classes("items-center gap-2"):
                            ui.label(suggestion["note"]).classes("text-xl font-bold")
                            ui.label(suggestion["tag"]).classes("text-xs text-teal-200")
                        ui.label(f"Movimento: {suggestion['interval']}").classes("muted text-xs")
                        ui.label(suggestion["explanation"]).classes("text-sm")
                    ui.button("Adicionar", icon="add", on_click=lambda n=suggestion["note"]: add_suggested_note(n)).props("outline dense")

        # Education box
        with ui.card().classes("panel w-full p-4"):
            ui.label("APRENDIZADO: O QUE OBSERVAR").classes("smallcaps")
            if mode == "melody":
                ui.markdown(
                    "**Melodia não é apenas uma sequência de notas da escala.** A função de cada nota depende também do acorde que está tocando, do acento, da duração e de como ela resolve.\n\n"
                    "- **Nota do acorde:** tende a soar mais estável sobre aquele acorde.\n"
                    "- **Nota diatônica:** pertence à escala, mas pode criar movimento ou tensão em relação ao acorde.\n"
                    "- **Nota cromática:** está fora da escala escolhida; pode funcionar como aproximação, passagem ou tensão.\n\n"
                    "Nesta versão, como não há duração nem posição rítmica, o sistema não afirma que uma nota é definitivamente de passagem ou de apoio."
                ).classes("text-sm")
            else:
                ui.markdown(
                    "**Um acorde é uma combinação de alturas percebidas em conjunto.** O nome identificado é uma hipótese baseada nas classes de notas, não no ritmo ou na intenção do compositor.\n\n"
                    "- **Fundamental:** nota que dá nome e referência ao acorde.\n"
                    "- **Terça:** define, em grande parte, se o acorde é maior ou menor.\n"
                    "- **Quinta:** completa a tríade comum.\n"
                    "- **Sétima e extensões:** adicionam cor e tensão.\n\n"
                    "Inversões e notas duplicadas podem alterar a leitura do voicing sem mudar necessariamente a identidade harmônica."
                ).classes("text-sm")
