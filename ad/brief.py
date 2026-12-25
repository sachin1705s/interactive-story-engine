"""Ten Minutes: what is in the ad. Words and pictures only; make.py does the making.

Swap the clothes freely, but keep each option easy to tell apart at a glance.
The face is made up (build order step 2). The licensed actor replaces ACTOR later.
"""
AD = "ten-minutes"
LABEL = "Saat Rasta"  # invented label, so no brand rights to clear

ACTOR = ("an Indian woman of thirty-one with short curly black hair cut above the jaw, a small gold nose stud in her left nostril, "
         "thick eyebrows, a slight gap between her front teeth, warm brown skin, no heavy make-up")

ROOM = ("a lived-in Mumbai apartment bedroom at dusk: one brass table lamp with a warm glow, a tall mirror with a dark wooden frame leaning on a "
        "pale green wall, a black metal clothes rail beside it, a window with an iron grille and deep blue evening sky behind")

LOOK = "Photograph, natural skin texture, 35mm lens, soft warm lamp light against blue dusk, vertical frame, handheld but steady."

VOICE_STYLE = "warm, quick, a little amused, Indian English"

# key, name shown on the page, how it is drawn, demo price in rupees
TOPS = [
    ("red-jacket", "Red jacket", "a bright tomato-red cropped boxy jacket with a stand collar, worn open over a plain white t-shirt", 4200),
    ("black-blazer", "Black blazer", "a black single-breasted tailored blazer with one button done up, over a plain white t-shirt", 5600),
    ("cream-knit", "Cream knit", "a chunky cream cable-knit round-neck jumper", 3400),
]
BOTTOMS = [
    ("dark-jeans", "Dark jeans", "straight-leg dark indigo jeans", 2900),
    ("tailored-trousers", "Tailored trousers", "charcoal grey tailored trousers with a sharp pressed crease", 3800),
    ("wide-cream", "Wide-leg cream", "flowing wide-leg cream trousers", 3600),
]
SHOES = [
    ("white-sneakers", "White sneakers", "plain white leather low-top sneakers", 3200),
    ("black-boots", "Black boots", "black leather ankle boots with a side zip and a low block heel", 6400),
    ("loafers", "Loafers", "tan brown leather penny loafers", 4800),
]
STEPS = [("top", "Which top should I wear?", TOPS), ("bottoms", "Which pants should I wear?", BOTTOMS), ("shoes", "Which shoes should I wear?", SHOES)]

# Each item clip shows only the item being picked, or it stops working for the other outfits.
# The story: her boyfriend is picking her up for a date in ten minutes and she is in a bathrobe. She asks the viewer to dress her, fast.
# Each clip ends on her question for the next pick; the page holds the last frame and shows the three options. By the ending he is there.
CLIPS = {
    "opening": dict(secs=13, on_camera=True, line="My boyfriend is picking me up for our date in ten minutes, and I'm still in a bathrobe! Help me get dressed, fast. Which top should I wear?",
                    frame="Medium shot from the knees up. She wears a plain white towelling bathrobe tied at the waist and stands beside the clothes rail, holding her phone up in one hand and staring at its screen, startled, mouth closed.",
                    action="The phone in her hand lights up and she glances at it; her eyes go wide. At once she looks straight into the camera and speaks fast and breathless, "
                           "waving a hand at her bathrobe when she mentions it. On the question she turns a palm up and waits for an answer, eyebrows raised."),
    "red-jacket": dict(secs=8, on_camera=True, line="Red! He loves me in red. Okay, now, which pants should I wear?", action="She tugs the jacket collar straight with both hands and speaks to the camera, pleased and in a hurry. On the question she looks down at herself and back up at the camera, waiting."),
    "black-blazer": dict(secs=8, on_camera=True, line="A blazer. He'll think I came straight from work. Now, which pants should I wear?", action="She smooths the blazer lapel, nods once at the camera and speaks, amused and in a hurry. On the question she looks down at herself and back up at the camera, waiting."),
    "cream-knit": dict(secs=8, on_camera=True, line="Oh, that's soft. He's going to steal this from me. Now, which pants should I wear?", action="She pulls the jumper sleeves down over her hands, hugs herself, and speaks to the camera with a grin, in a hurry. On the question she looks down at herself and back up at the camera, waiting."),
    "dark-jeans": dict(secs=6, on_camera=False, line="Jeans. Perfect. Like I didn't try at all. Now, which shoes should I wear?", action="She turns a quarter to one side and back to the front, then shifts her weight onto one leg. The jeans stay full length the whole time."),
    "tailored-trousers": dict(secs=6, on_camera=False, line="Pressed trousers. So he knows I tried. Now, which shoes should I wear?",
                             action="She shifts her weight from one leg to the other and bends one knee forward so the pressed crease catches the lamp light."),
    "wide-cream": dict(secs=6, on_camera=False, line="Ooh. If he takes me dancing, I'm ready. Now, which shoes should I wear?", action="She sways gently from side to side so the wide legs swing."),
    "white-sneakers": dict(secs=6, on_camera=False, line="Sneakers. Good. He walks too fast anyway.", action="She rocks from heel to toe and bounces lightly."),
    "black-boots": dict(secs=6, on_camera=False, line="Boots. He'll hear me coming.",
                        action="One boot lifts at the toe and taps the floor twice, then the heel of the other clicks down. Only the two feet move; no hands, arms or sleeves ever enter the frame."),
    "loafers": dict(secs=6, on_camera=False, line="Loafers. My mother would approve.", action="One foot lifts at the heel and turns left and right, showing the shoe."),
}
# In a legs clip the trousers must run off the top edge. If the waistband is in frame the model has to invent what is above it, and leaves it empty.
LEGS_RULE = (" The trousers fill the frame from the top edge to the bottom edge: the waistband, the waist and anything above the hips are never seen, "
             "and no hands or arms ever enter the frame. The camera does not tilt or move up.")
ENDING = "{name}, he's here. Thank you! If you wanna get the look, tap the link up there."  # short on purpose: it is made live, and a 6-second clip is ready in time
BACKUP = "He's here. Thank you so much! If you wanna get the look, tap the link up there."
SAMPLE_NAME = "Nour"

# A real actor will say the name, so it is checked. Add to this list freely.
BLOCKED = """fuck shit bitch cunt dick cock pussy asshole bastard slut whore nigger nigga faggot fag retard rape rapist nazi hitler
porn sex penis vagina anus boob boobs tits wank piss crap damn bollocks twat prick dildo cum jizz kike chink paki spic
chutiya chutiye bhosdi bhosdike madarchod behenchod bhenchod gaand gandu lund lauda randi harami kutta kamina saala
sharmouta kuss zib khara puta puto mierda pendejo cabron coño joder verga polla zorra""".split()


def frame_prompt(key):
    """The still a clip starts from."""
    for kind, _, items in STEPS:
        for k, _, desc, _ in items:
            if k == key:
                if kind == "top":
                    return (f"{LOOK} Waist-up portrait of the same woman as in the first picture, {ACTOR}, wearing {desc}, exactly the garment in the second picture. "
                            f"She stands in {ROOM}. Framed from the waist to just above the head; nothing below the waist is visible. She faces the camera, mouth closed, relaxed.")
                if kind == "bottoms":
                    return (f"{LOOK} Close shot of a standing woman's legs only, wearing {desc}, exactly the garment in the picture, full length. "
                            "The picture is cut across the hips below the waistband at the top, so the trousers run off the top edge and no waistband is seen, and the legs run off the bottom edge at mid-shin, so no hem, ankle, foot or shoe is seen. "
                            "No bare skin anywhere: no belly, no midriff, no hands, no top, no jacket, no face. "
                            f"Behind her, out of focus, {ROOM}.")
                return (f"{LOOK} Close-up looking straight down from above at a standing woman's two feet side by side, toes pointing to the top of the picture, on a dark wooden floor, wearing {desc}, exactly the shoes in the picture. "
                        "The picture is cut at the ankle: no trouser hem, no legs above the ankle bone, just the two shoes and a little bare ankle. Warm lamp light from one side, the edge of a woven rug at one corner.")
    return f"{LOOK} {CLIPS[key]['frame']} She is {ACTOR}, the same woman as in the picture. The room: {ROOM}."


def clip_prompt(key, spoken=True):
    c = CLIPS[key]
    p = f"{LOOK} One continuous shot, the camera barely moves. {c['action']}"
    if key in [k for k, *_ in BOTTOMS]:
        p += LEGS_RULE
    if c["on_camera"] and spoken:
        p += f' She says, in English, in a {VOICE_STYLE} voice: "{c["line"]}" Then she stops speaking and holds a small smile. No other voice. No music.'
    else:
        p += " Nobody speaks. Her mouth is never seen. No music; only quiet room sound and the rustle of cloth."
    p += " Nothing else in the frame changes: same clothes, same room, same light."
    return p


def outfit_prompt(top, bottom, shoes):
    d = {k: desc for _, _, items in STEPS for k, _, desc, _ in items}
    return (f"{LOOK} Full-length photograph, head to toe, of the same woman as in the first picture, {ACTOR}, standing in front of the tall mirror in {ROOM}. "
            f"She wears {d[top]} (the second picture), {d[bottom]} (the third picture) and {d[shoes]} (the fourth picture). "
            "Her whole body is in frame with the floor under her shoes; she looks at the camera with one hand on her hip, pleased with the outfit.")


def ending_frame_prompt(top):
    d = {k: desc for k, _, desc, _ in TOPS}
    return (f"{LOOK} Waist-up portrait of the same woman as in the first picture, {ACTOR}, wearing {d[top]}, exactly the garment in the second picture. "
            f"She stands closer to the camera in {ROOM}, by the door with a small bag strap on one shoulder, ready to leave. Framed from the waist to just above the head. "
            "She looks straight into the camera, mouth closed, a warm smile.")


ENDING_ACTION = ("She speaks straight into the camera like to a friend, delighted and about to leave. On the last words she points one finger up towards the top of the frame, and smiles.")
