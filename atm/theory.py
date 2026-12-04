from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable

# FL Studio naming: C5 is MIDI note 60. Thus MIDI = 12 * FL_octave + pitch_class.
SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]
NOTE_PC = {
    "C": 0, "B#": 0,
    "C#": 1, "DB": 1,
    "D": 2,
    "D#": 3, "EB": 3,
    "E": 4, "FB": 4,
    "E#": 5, "F": 5,
    "F#": 6, "GB": 6,
    "G": 7,
    "G#": 8, "AB": 8,
    "A": 9,
    "A#": 10, "BB": 10,
    "B": 11, "CB": 11,
}
NOTE_RE = re.compile(r"^([A-Ga-g])([#b]?)(-?\d+)$")

SCALES: dict[str, dict] = {
    "major": {"name": "Maior (jônio)", "intervals": [0, 2, 4, 5, 7, 9, 11], "mood": "Maior"},
    "natural_minor": {"name": "Menor natural (eólio)", "intervals": [0, 2, 3, 5, 7, 8, 10], "mood": "Menor"},
    "harmonic_minor": {"name": "Menor harmônica", "intervals": [0, 2, 3, 5, 7, 8, 11], "mood": "Menor"},
    "melodic_minor": {"name": "Menor melódica (ascendente)", "intervals": [0, 2, 3, 5, 7, 9, 11], "mood": "Menor"},
    "dorian": {"name": "Dórico", "intervals": [0, 2, 3, 5, 7, 9, 10], "mood": "Menor"},
    "phrygian": {"name": "Frígio", "intervals": [0, 1, 3, 5, 7, 8, 10], "mood": "Menor"},
    "lydian": {"name": "Lídio", "intervals": [0, 2, 4, 6, 7, 9, 11], "mood": "Maior"},
    "mixolydian": {"name": "Mixolídio", "intervals": [0, 2, 4, 5, 7, 9, 10], "mood": "Maior"},
    "locrian": {"name": "Lócrio", "intervals": [0, 1, 3, 5, 6, 8, 10], "mood": "Menor"},
    "minor_pentatonic": {"name": "Pentatônica menor", "intervals": [0, 3, 5, 7, 10], "mood": "Menor"},
    "major_pentatonic": {"name": "Pentatônica maior", "intervals": [0, 2, 4, 7, 9], "mood": "Maior"},
    "blues_minor": {"name": "Blues menor", "intervals": [0, 3, 5, 6, 7, 10], "mood": "Blues"},
}

INTERVAL_NAMES = {
    0: "uníssono", 1: "segunda menor", 2: "segunda maior", 3: "terça menor",
    4: "terça maior", 5: "quarta justa", 6: "trítono", 7: "quinta justa",
    8: "sexta menor", 9: "sexta maior", 10: "sétima menor", 11: "sétima maior",
    12: "oitava justa", 13: "nona menor", 14: "nona maior", 15: "décima menor",
    16: "décima maior", 17: "décima primeira justa", 18: "décima primeira aumentada",
    19: "décima segunda justa", 20: "décima terceira menor", 21: "décima terceira maior",
    22: "décima quarta menor", 23: "décima quarta maior", 24: "duas oitavas",
}

# Intervalos em semitons a partir da fundamental. O motor admite estruturas comuns
# e algumas extensões; a identificação é uma hipótese, não uma verdade absoluta.
CHORD_TYPES = [
    ("maj9", "maj9", [0, 4, 7, 11, 14]),
    ("m9", "m9", [0, 3, 7, 10, 14]),
    ("9", "9", [0, 4, 7, 10, 14]),
    ("mMaj9", "m(maj9)", [0, 3, 7, 11, 14]),
    ("maj7", "maj7", [0, 4, 7, 11]),
    ("mMaj7", "m(maj7)", [0, 3, 7, 11]),
    ("7", "7", [0, 4, 7, 10]),
    ("m7", "m7", [0, 3, 7, 10]),
    ("m7b5", "m7(b5)", [0, 3, 6, 10]),
    ("dim7", "dim7", [0, 3, 6, 9]),
    ("maj6", "6", [0, 4, 7, 9]),
    ("m6", "m6", [0, 3, 7, 9]),
    ("add9", "add9", [0, 4, 7, 14]),
    ("madd9", "m(add9)", [0, 3, 7, 14]),
    ("sus2", "sus2", [0, 2, 7]),
    ("sus4", "sus4", [0, 5, 7]),
    ("dim", "dim", [0, 3, 6]),
    ("aug", "aug", [0, 4, 8]),
    ("minor", "m", [0, 3, 7]),
    ("major", "", [0, 4, 7]),
    ("power", "5", [0, 7]),
]

MOODS = ["Hipnótico", "Melancólico", "Sombrio", "Atmosférico", "Psicodélico", "Energético"]
MOOD_INTERVAL_WEIGHTS = {
    "Hipnótico": {0: 1.2, 2: 1.0, 3: 0.7, 5: 0.35, 7: 0.45, 10: 0.25},
    "Melancólico": {3: 1.4, 8: 1.2, 10: 0.5, 5: 0.35, 2: 0.2},
    "Sombrio": {1: 1.2, 3: 0.8, 6: 1.0, 8: 0.9, 11: 1.1},
    "Atmosférico": {2: 0.8, 5: 0.8, 7: 0.7, 9: 0.8, 11: 0.5},
    "Psicodélico": {1: 0.8, 2: 0.5, 6: 1.0, 8: 0.55, 10: 0.5, 11: 0.5},
    "Energético": {4: 0.7, 7: 0.9, 9: 0.6, 10: 0.55, 2: 0.35},
}


@dataclass(frozen=True)
class Note:
    text: str
    pitch_class: int
    octave: int
    midi: int


def parse_note(token: str) -> Note:
    token = token.strip()
    match = NOTE_RE.match(token)
    if not match:
        raise ValueError(f"Nota inválida: '{token}'. Use formatos como C5, D#5 ou Eb5.")
    letter, accidental, octave_text = match.groups()
    spelling = (letter + accidental).upper()
    if spelling not in NOTE_PC:
        raise ValueError(f"Nota inválida: '{token}'.")
    octave = int(octave_text)
    if not -1 <= octave <= 9:
        raise ValueError(f"A oitava de '{token}' está fora do intervalo aceito (-1 a 9).")
    pc = NOTE_PC[spelling]
    midi = octave * 12 + pc  # convenção FL Studio: C5 = MIDI 60
    return Note(text=token, pitch_class=pc, octave=octave, midi=midi)


def parse_notes(raw: str) -> tuple[list[Note], list[str]]:
    tokens = [part for part in re.split(r"[,;\s]+", raw.strip()) if part]
    if not tokens:
        raise ValueError("Digite pelo menos uma nota, por exemplo: C5, Eb5, G5.")
    notes: list[Note] = []
    for token in tokens:
        notes.append(parse_note(token))
    return notes, tokens


def note_name(pc: int, spelling: str = "#") -> str:
    names = SHARP_NAMES if spelling == "#" else FLAT_NAMES
    return names[pc % 12]


def midi_to_note(midi: int, spelling: str = "#") -> str:
    return f"{note_name(midi % 12, spelling)}{midi // 12}"


def interval_name(semitones: int) -> str:
    direction = "ascendente" if semitones >= 0 else "descendente"
    absolute = abs(semitones)
    base = INTERVAL_NAMES.get(absolute)
    if base is None:
        octaves, remainder = divmod(absolute, 12)
        base = INTERVAL_NAMES.get(remainder, f"{remainder} semitons")
        if octaves:
            base = f"{base} + {octaves} oitava(s)"
    if absolute == 0:
        return "mesma nota"
    return f"{base} {direction}"


def scale_pcs(root_pc: int, scale_key: str) -> set[int]:
    return {(root_pc + interval) % 12 for interval in SCALES[scale_key]["intervals"]}


def identify_chords(notes: list[Note], spelling: str = "#") -> list[dict]:
    pcs = {n.pitch_class for n in notes}
    if len(pcs) < 2:
        return []
    candidates = []
    for root_pc in pcs:
        for key, suffix, intervals in CHORD_TYPES:
            template = {(root_pc + i) % 12 for i in intervals}
            overlap = len(template & pcs)
            missing = len(template - pcs)
            extra = len(pcs - template)
            # Exact match first; otherwise allow limited omissions/additions.
            score = overlap * 3 - missing * 1.8 - extra * 1.2
            if overlap >= min(2, len(template)):
                root_name = note_name(root_pc, spelling)
                bass_pc = min(notes, key=lambda n: n.midi).pitch_class
                inversion = ""
                if bass_pc != root_pc and bass_pc in template:
                    chord_tones = [((root_pc + i) % 12) for i in intervals]
                    try:
                        inversion_idx = chord_tones.index(bass_pc)
                    except ValueError:
                        inversion_idx = 0
                    inversion = ["", " (1ª inversão)", " (2ª inversão)", " (3ª inversão)", " (4ª inversão)"][min(inversion_idx, 4)]
                candidates.append({
                    "name": f"{root_name}{suffix}{inversion}",
                    "root": root_name,
                    "root_pc": root_pc,
                    "type": key,
                    "intervals": intervals,
                    "exact": template == pcs,
                    "missing": sorted(template - pcs),
                    "extra": sorted(pcs - template),
                    "score": score + (4 if template == pcs else 0),
                })
    candidates.sort(key=lambda item: (item["exact"], item["score"]), reverse=True)
    # Remove repeated labels and return a compact shortlist.
    unique = []
    seen = set()
    for candidate in candidates:
        key = candidate["name"]
        if key not in seen:
            seen.add(key)
            unique.append(candidate)
        if len(unique) == 4:
            break
    return unique


def rank_scales(notes: list[Note], root_filter: str | None = None, scale_filter: str | None = None,
                spelling: str = "#") -> list[dict]:
    pitch_classes = {n.pitch_class for n in notes}
    roots = range(12) if root_filter in (None, "Auto") else [NOTE_PC[root_filter.upper()]]
    scale_keys = list(SCALES) if scale_filter in (None, "Auto", "auto") else [scale_filter]
    ranked = []
    for root_pc in roots:
        for key in scale_keys:
            compatible = scale_pcs(root_pc, key)
            matched = pitch_classes & compatible
            outside = pitch_classes - compatible
            ratio = len(matched) / max(1, len(pitch_classes))
            # Small preference for a scale containing its tonic in the input.
            tonic_bonus = 0.08 if root_pc in pitch_classes else 0.0
            score = ratio + tonic_bonus
            ranked.append({
                "root": note_name(root_pc, spelling),
                "root_pc": root_pc,
                "key": key,
                "name": SCALES[key]["name"],
                "matched": len(matched),
                "total": len(pitch_classes),
                "outside": sorted(outside),
                "matched_pcs": sorted(matched),
                "score": score,
                "ratio": ratio,
            })
    ranked.sort(key=lambda x: (x["score"], x["ratio"], x["root_pc"] in pitch_classes), reverse=True)
    return ranked


def degree_name(semitones: int) -> str:
    names = {
        0: "tônica (1º grau)", 1: "segunda menor (♭2)", 2: "segunda maior (2º grau)",
        3: "terça menor (♭3)", 4: "terça maior (3º grau)", 5: "quarta justa (4º grau)",
        6: "trítono (♭5/#4)", 7: "quinta justa (5º grau)", 8: "sexta menor (♭6)",
        9: "sexta maior (6º grau)", 10: "sétima menor (♭7)", 11: "sétima maior (7º grau/sensível)",
    }
    return names[semitones % 12]


def chord_role(pc: int, chord: dict | None) -> str | None:
    if not chord:
        return None
    relative = (pc - chord["root_pc"]) % 12
    if relative in chord["intervals"]:
        return "Nota do acorde"
    extension_labels = {1: "♭9", 2: "9ª", 5: "11ª", 6: "♯11ª/♭5", 8: "♭13ª", 9: "13ª", 10: "7ª menor", 11: "7ª maior"}
    if relative in extension_labels:
        return f"Extensão possível ({extension_labels[relative]})"
    return "Nota externa à estrutura identificada"


def mood_score(candidate_pc: int, tonic_pc: int, anchor_midi: int, candidate_midi: int,
               moods: list[str], in_scale: bool, in_chord: bool) -> float:
    score = 1.0 if in_scale else -1.0
    if in_chord:
        score += 0.6
    interval_from_tonic = (candidate_pc - tonic_pc) % 12
    movement = candidate_midi - anchor_midi
    for mood in moods:
        score += MOOD_INTERVAL_WEIGHTS.get(mood, {}).get(interval_from_tonic, 0.0)
        if mood == "Hipnótico" and abs(movement) <= 2:
            score += 0.45
        if mood == "Hipnótico" and movement == 0:
            score += 0.3
        if mood == "Melancólico" and movement < 0:
            score += 0.25
        if mood == "Sombrio" and interval_from_tonic in (1, 6, 8, 11):
            score += 0.25
        if mood == "Atmosférico" and abs(movement) >= 5:
            score += 0.2
        if mood == "Psicodélico" and abs(movement) in (1, 6):
            score += 0.15
        if mood == "Energético" and movement > 0:
            score += 0.1
    # Favor nearby motion without eliminating larger expressive leaps.
    score -= abs(movement) * 0.035
    return score


def explain_candidate(note_text: str, midi: int, anchor_midi: int, tonic_pc: int,
                      scale: dict, chord: dict | None, mode: str, spelling: str) -> tuple[str, str]:
    pc = midi % 12
    scale_intervals = SCALES[scale["key"]]["intervals"]
    in_scale = pc in scale_pcs(scale["root_pc"], scale["key"])
    is_chord_tone = bool(chord and pc in {(chord["root_pc"] + i) % 12 for i in chord["intervals"]})
    role = chord_role(pc, chord)
    degree = degree_name((pc - tonic_pc) % 12)
    movement = interval_name(midi - anchor_midi)
    if is_chord_tone:
        tag = "Nota do acorde"
        explanation = f"É uma nota da estrutura do acorde identificado. Em relação à tônica, funciona como {degree}. O movimento a partir da nota de referência é de {movement}."
    elif in_scale:
        tag = "Nota da escala"
        explanation = f"Pertence à escala selecionada, mas não necessariamente ao acorde atual. Em relação à tônica, funciona como {degree}; em relação à última nota, o movimento é de {movement}. Pode ampliar a melodia sem sair do contexto escalar."
    else:
        tag = "Nota cromática"
        explanation = f"Está fora da escala selecionada. Pode funcionar como aproximação ou tensão cromática, mas precisa ser avaliada pelo acorde e pela resolução. O movimento é de {movement}."
    if mode == "chord" and role:
        explanation = f"{role}. {explanation}"
    return tag, explanation


def build_suggestions(notes: list[Note], mode: str, scale: dict, chord: dict | None,
                      moods: list[str], spelling: str) -> list[dict]:
    tonic_pc = scale["root_pc"]
    scale_pitch_classes = scale_pcs(tonic_pc, scale["key"])
    chord_pitch_classes = ({(chord["root_pc"] + i) % 12 for i in chord["intervals"]} if chord else set())
    if mode == "melody":
        anchor = notes[-1]
        # Search nearby octaves but prioritize a usable register around the last note.
        candidate_midis = range(anchor.midi - 7, anchor.midi + 13)
        candidates = []
        for midi in candidate_midis:
            pc = midi % 12
            if pc not in scale_pitch_classes:
                continue
            if midi == anchor.midi and "Hipnótico" not in moods:
                continue
            score = mood_score(pc, tonic_pc, anchor.midi, midi, moods, True, pc in chord_pitch_classes)
            # In harmonic minor, the raised seventh is an especially useful
            # characteristic color; surface it more readily for dark/tense intents.
            if scale["key"] == "harmonic_minor" and pc == (tonic_pc - 1) % 12:
                score += 0.85
                if "Sombrio" in moods or "Psicodélico" in moods:
                    score += 0.35
            tag, explanation = explain_candidate(midi_to_note(midi, spelling), midi, anchor.midi,
                                                 tonic_pc, scale, chord, mode, spelling)
            candidates.append({"midi": midi, "note": midi_to_note(midi, spelling), "pitch_class": pc, "score": score,
                               "tag": tag, "explanation": explanation,
                               "interval": interval_name(midi - anchor.midi)})
        candidates.sort(key=lambda x: x["score"], reverse=True)
        # Avoid showing the same pitch class in multiple octaves as separate options.
        diverse = []
        used_pcs = set()
        for candidate in candidates:
            if candidate["pitch_class"] in used_pcs:
                continue
            used_pcs.add(candidate["pitch_class"])
            diverse.append(candidate)
        candidates = diverse
    else:
        # Suggest possible added chord tones/extensions above the current top note.
        anchor = max(notes, key=lambda n: n.midi)
        candidate_midis = range(anchor.midi + 1, anchor.midi + 16)
        candidates = []
        for midi in candidate_midis:
            pc = midi % 12
            if pc not in scale_pitch_classes or pc in {n.pitch_class for n in notes}:
                continue
            score = mood_score(pc, tonic_pc, anchor.midi, midi, moods, True, pc in chord_pitch_classes)
            tag, explanation = explain_candidate(midi_to_note(midi, spelling), midi, anchor.midi,
                                                 tonic_pc, scale, chord, mode, spelling)
            candidates.append({"midi": midi, "note": midi_to_note(midi, spelling), "pitch_class": pc, "score": score,
                               "tag": tag, "explanation": explanation,
                               "interval": interval_name(midi - anchor.midi)})
        candidates.sort(key=lambda x: x["score"], reverse=True)
        diverse = []
        used_pcs = set()
        for candidate in candidates:
            if candidate["pitch_class"] in used_pcs:
                continue
            used_pcs.add(candidate["pitch_class"])
            diverse.append(candidate)
        candidates = diverse
    return candidates[:6]


def get_selected_scale(notes: list[Note], root_choice: str, scale_choice: str,
                       spelling: str) -> tuple[dict, list[dict], bool, bool]:
    root_manual = root_choice != "Auto"
    scale_manual = scale_choice != "auto"
    ranked = rank_scales(notes, root_choice, scale_choice, spelling)
    chosen = ranked[0]
    # If a specific scale type is selected but root is Auto, the algorithm chooses
    # the root that best contains the submitted pitch classes.
    return chosen, ranked, root_manual, scale_manual


def analyze_music(raw_notes: str, mode: str, root_choice: str, scale_choice: str,
                  moods: list[str], spelling: str) -> dict:
    notes, _ = parse_notes(raw_notes)
    if mode == "chord" and len(notes) < 2:
        raise ValueError("Para analisar um acorde, informe pelo menos duas notas.")
    # A melody is sequential material: do not treat all its notes as a simultaneous chord.
    chord_candidates = identify_chords(notes, spelling) if mode == "chord" else []
    chord = chord_candidates[0] if chord_candidates else None
    scale, ranked_scales, root_manual, scale_manual = get_selected_scale(notes, root_choice, scale_choice, spelling)
    pcs = {n.pitch_class for n in notes}
    compatible = scale_pcs(scale["root_pc"], scale["key"])
    outside = pcs - compatible
    suggestions = build_suggestions(notes, mode, scale, chord, moods, spelling)
    intervals = []
    if mode == "melody":
        for previous, current in zip(notes, notes[1:]):
            delta = current.midi - previous.midi
            intervals.append({"from": previous.text, "to": current.text, "semitones": abs(delta),
                              "name": interval_name(delta)})
    else:
        reference_pc = chord["root_pc"] if chord else min(notes, key=lambda n: n.midi).pitch_class
        intervals = [{"note": n.text, "name": interval_name((n.pitch_class - reference_pc) % 12),
                      "semitones": (n.pitch_class - reference_pc) % 12} for n in notes]
    return {
        "notes": notes,
        "mode": mode,
        "chord_candidates": chord_candidates,
        "chord": chord,
        "scale": scale,
        "ranked_scales": ranked_scales[:5],
        "root_manual": root_manual,
        "scale_manual": scale_manual,
        "outside": sorted(outside),
        "compatible_count": len(pcs & compatible),
        "unique_count": len(pcs),
        "intervals": intervals,
        "suggestions": suggestions,
        "moods": moods,
        "spelling": spelling,
    }
