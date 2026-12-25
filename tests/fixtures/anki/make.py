"""Makes the Anki files beside this one, with Anki's own library (pip install anki). Made with Anki 26.11, 25 Dec 2026.

    python3 make.py

today.apkg and older.apkg hold the same cards, exported for today's Anki and for older ones; whole.colpkg is a whole
collection, with a second deck of capitals; without-history.apkg leaves out how well the cards are known.
"""
import os
import tempfile

from anki.collection import Collection, DeckIdLimit, ExportAnkiPackageOptions

HERE = os.path.dirname(os.path.abspath(__file__))
# English, Spanish, and the days until Anki shows the card again (None: never studied).
CARDS = [
    ("the house", "la <b>casa</b>", 90),
    ("to run", "correr [sound:run.mp3]", 21),
    ("the dog", "el perro", 20),
    ("water", "agua", 1),
    ("window", "ventana", None),
    ("Where is it?", "¿Dónde está?", 30),
]
CAPITALS = [("Norway", "Oslo"), ("Japan", "Tokyo"), ("Peru", "Lima"), ("Kenya", "Nairobi")]


def add_kind(collection, name, fields):
    kind = collection.models.new(name)
    for field in fields:
        collection.models.add_field(kind, collection.models.new_field(field))
    template = collection.models.new_template("Card 1")
    template["qfmt"], template["afmt"] = "{{%s}}" % fields[0], "{{%s}}" % fields[1]
    collection.models.add_template(kind, template)
    collection.models.add(kind)
    return collection.models.by_name(name)


def add_deck(collection, name, kind, rows):
    deck = collection.decks.id(name)
    for front, back, days in rows:
        note = collection.new_note(kind)
        note.fields[0], note.fields[1] = front, back
        collection.add_note(note, deck)
        if days is not None:
            collection.sched.set_due_date([note.cards()[0].id], f"{days}!")
            # Due long after today, or the tests would find the cards long overdue one day.
            collection.db.execute("update cards set due = due + 100000 where nid = ?", note.id)
    return deck


def export(collection, name, deck, **options):
    chosen = {"with_scheduling": True, "with_deck_configs": False, "with_media": False, "legacy": False, **options}
    collection.export_anki_package(out_path=os.path.join(HERE, name), options=ExportAnkiPackageOptions(**chosen), limit=DeckIdLimit(deck))


with tempfile.TemporaryDirectory() as folder:
    collection = Collection(os.path.join(folder, "collection.anki2"))
    spanish = add_deck(collection, "Spanish::Words", add_kind(collection, "My Spanish", ["English", "Spanish"]), CARDS)
    add_deck(collection, "Capitals", add_kind(collection, "Capitals", ["Country", "Capital"]), [(country, city, None) for country, city in CAPITALS])
    export(collection, "today.apkg", spanish)
    export(collection, "older.apkg", spanish, legacy=True)
    export(collection, "without-history.apkg", spanish, with_scheduling=False)
    collection.export_collection_package(os.path.join(HERE, "whole.colpkg"), include_media=False, legacy=False)
