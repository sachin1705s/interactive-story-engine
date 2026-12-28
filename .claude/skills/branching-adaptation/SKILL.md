---
name: branching-adaptation
description: Turn a finished linear story (a short story, a chapter, a plot summary, a manga synopsis) into a branching, illustrated story where the reader steers the protagonist. Use when adapting a source into branches, designing or reviewing choices, deciding where branches rejoin or end, pacing pages, writing scene and picture prompts, choosing a picture style, laying the story out as a book or as captioned frames, filming it as one video clip per scene, reviewing pictures and clips after they are made, writing the next scenes while the reader reads, taking a story from source to finished, or checking a branch graph. Built for the Inkfork engine but the rules apply to any choice-based adaptation.
---

# Branching adaptation

Adapt a linear source into a designed possibility space: the original plot is
the spine, the reader's choices bend it, and every path reaches an ending
worth reading. The author controls the space; the reader navigates it.

This skill combines three public skills, rewritten for one use case:
`interactive-fiction` from jwynia/agent-skills (MIT), `interactive-fiction`
and `adaptation` from danjdewhurst/story-skills (MIT), and `visual-novel` and
`dialogue-systems` from gamedev-skills/awesome-gamedev-agent-skills
(Apache-2.0).

The rules on what survives a merge, kinds of choice, tracked values and
earned endings draw on Sam Kabo Ashwell's standard patterns, Emily Short's
writing on choice structures, Dan Fabulich's "By the Numbers", Jon Ingold's
talks, Mawhorter et al. on choice poetics, and Fendt et al. (2012) on the
feeling of agency. Their thresholds are rules of thumb; none is a tested
number.

## 1. Read the source into a bible

1. **Spine.** Reduce the source to 5-10 beats in order, covering the whole
   plot including its ending. A beat is an event, not commentary: who does or
   decides what, and what changes.
2. **Decision points.** Build each beat around a moment where the protagonist
   chooses, because the reader will be offered that choice. A beat with no
   decision in it becomes a scene with a fake choice.
3. **Cast.** Two to six players, protagonist first. For each: role, what they
   want, and a drawable description (age, build, hair, face, clothing) that
   works without the name. Use the names the source uses; never the author's.
4. **Setting and tone**, one line each.
5. **Anchors.** Mark the source's turning points: what sets the story going,
   its crisis and its climax. They stay fixed in every reading and arrive from
   outside the protagonist (a letter, a knock, an army). The reader decides
   how the protagonist meets them and what it costs, not whether they happen.
6. **Two or three tracked values.** Name the story's central conflict as
   things that can be more or less true of this protagonist (trusted or
   feared; loyal to the family or to herself). Early choices set them, later
   scenes and the endings read them (section 4).

## 2. Pick the structure before writing

| Structure | Shape | Use it when |
|-----------|-------|-------------|
| Weave | The plot runs in a few strands side by side; paths cross between them and share scenes (section 6) | Default for anything read over more than a few scenes. Every scene can ask a real question and the count stays small |
| Branch and bottleneck | Paths leave the spine and rejoin at key beats, each path keeping its own copy of the scenes | When later scenes must quote what happened earlier on that exact path |
| One road that remembers | Every reader goes through the same scenes in the same order; what was chosen changes lines inside them and which ending plays (below) | Short pieces of 5 to 10 choices, and anything filmed, where each extra scene costs a clip. Needs an engine that can hold alternate lines inside a scene: Inkfork cannot yet, so build it as a single page |
| Gauntlet | A near-linear spine; departures end quickly | Short sources, or when the original must stay dominant |
| Sorting hat | An early choice picks one of a few long routes | Sources with distinct factions or points of view |
| Time cave | Every choice branches for good | Only very short pieces: 10 binary choices is 1,024 endings |

Count before committing. Three options per scene with no rejoining triples the
tree at every level: 13 levels is over a million scenes. Set a budget (scenes,
endings, longest reading) before writing.

Do not pay for a tree by writing its first levels in full and then following
one option per scene to an ending. It looks finished, but past the first forks
most scenes have one way on and the reader stops deciding: in the books closed
that way here, only an eighth to a quarter of the scenes that go on asked a
real question. If the
budget cannot hold the tree, weave.

### One road that remembers

The model is "Floor 14: Two Sugars": seven choices, seven scenes that every
reader sees, four endings. Nothing forks, and every choice is kept.

- **One question under all the choices.** There: is she straight with him?
  Each choice asks it again in a new form (admit she forgot him or pretend;
  read him his statement or hide it; tell him the truth about Sal or lie).
- **Two or three yes/no facts, each settable at more than one choice.** "She
  was straight with him at least once" can be earned at choice 1 or 3. One
  bad pick does not close the good ending, and no single pick buys it.
- **A rule the reader can say afterwards.** He names the right wire if she
  was straight with him once and he knows his friend is alive. Write the
  rule in one sentence before writing any scene. If it needs a table, it is
  too big.
- **The last choice asks the reader to judge the result of the rule.** He
  says blue: believe him? That gives a two-by-two of endings (truth or lie,
  believed or not), so even a reader who earned the truth can still lose
  by not trusting it.
- **Every scene after a choice has lines only that choice produces,** and
  the character says why when it matters ("You asked me if I remembered
  you. That was the time to lie to you.").
- **One choice may change nothing in the plot if it is paid back in people.**
  Floor seven or twenty-two decides who Reyes meets, who speaks on the radio
  at the wire and who is on the street at each ending: three returns.
- **No right and wrong answers, no clock.** The first draft of the same
  story had 20 choices marked right or wrong and a clock that decided the
  ending; few choices were remembered. Each rewrite cut choices (20, 9, 8,
  7) and moved the weight from solving the puzzle to how one person treats
  another.
- **One thing may move between readings** (the bomb's room), as long as a
  clue in the text moves with it, so a second reading is played and not
  recited.

Check it by listing every combination of choices (a few hundred at most):
each gets exactly one ending, every alternate line can be reached, and no
line states something its combination makes false.

## 3. Design every choice

A choice passes only if it is all four:

- **Meaningful:** each option leads to different content or a different way of
  being the protagonist. Two options that land in the same place unchanged are
  a false choice. Cut one. Fewer real choices beat many false ones.
- **Informed:** the scene has shown enough for the reader to guess what each
  option means. No blind options that punish.
- **Irreversible:** a decisive act. Looking, thinking, waiting and hesitating
  are not choices.
- **Acknowledged:** the next scene opens by showing the choice carried out.

Two more tests, each with a one-line check:

- **Not two tools for one job.** Options that reach the same goal by different
  means ("climb the wall" or "pick the lock") feel like no choice at all.
  Check: do the options name different goals, or the same goal twice?
- **It is about this story.** Check: can the choice be explained in one
  sentence that mentions the story's central conflict? If not, it is a
  detour.

Not every choice is a fork. Mark each one as it is planned:

- **Fork.** Changes what happens: a strand, a lasting fact, an ending.
- **Stance.** Changes who the protagonist is while the plot goes the same
  way: what she says to this person now, what she admits. It still sets a
  tracked value, and the next scene still answers it in its first lines.

At least half the choices in a story are forks. A stance that sets nothing
and is never answered is decoration; cut it.

The first choice comes in the opening scene. Keep it small and make the
story visibly remember it within two scenes. It teaches the reader that
choices here are kept. A choice staged as momentous is announced before it
arrives: let the reader hope to keep both things, then close the gap.

Then make it a dilemma:

- Options pull toward different values (duty or desire, safety or truth), so
  reasonable readers disagree. No obviously right or obviously foolish option.
- Options are things this protagonist would plausibly do. Constrain through the
  fiction (who she is, where she is, what time allows), not through arbitrary
  limits.
- Options are parallel in length and tone, so none reads as the "real" one.
- Write each as a short command starting with a verb, without the
  protagonist's name: "Sell the watch", "Follow the stranger into the fog".
- One option follows the source. Do not mark it, and do not always list it first.
- Two or three options. With three, a useful spread is accept, refuse, turn it
  aside.
- Cut any option that asks what the story has already answered.

## 4. Carry state down the path

- After each scene, record 0-2 lasting changes: an object sold or lost, a
  secret told, a trust broken, a change in how someone looks.
- Feed every later scene on that path the full list. A later scene must keep
  them true and should let at least one show. This is how an early choice
  pays off later.
- Pay off each important choice with at least one later line, image or option.
  A choice that is never mentioned again feels fake even when it was real.
- When a late result comes from an early choice, point back at the cause in
  the prose or the picture. A consequence the reader does not notice is not
  a consequence.
- **Needs as well as changes.** For each scene also record what it needs:
  the lasting facts its wording takes as already true (a title, a marriage,
  a death, who holds what). Every way into the scene must have made each of
  them true. This is what the route check in section 12 reads.
- **Every recorded change is a debt.** Something later must read it. A change
  nothing ever relies on was not worth recording, or its payoff is missing.
- **Set early, test late.** Most of the choices that set a tracked value sit
  in the first half; the second half and the endings read them.

## 5. Rejoining the spine

- A departed branch may rejoin only where the next original beat could still
  plausibly happen.
- Play the rejoined beat as it would happen now, with the path's changes
  intact. Never reset to the source as if nothing happened.
- If one scene is shared by several incoming paths, its prose must be true on
  every one of them. What differs by path stays out, or the paths do not
  merge there.
- **Something must survive every merge.** Test: delete the choice and take
  either branch; if no later scene differs, the choice was decoration. What
  can survive is the strand the reader is now in, a tracked value an ending
  reads, or a lasting change a later scene shows.
- Rejoin at a natural seam, on an event in the world (the same morning, the
  same knock at the door), not in the middle of one.
- Keep a side branch short and do not open another inside it.

## 6. Weaving: let branches meet

A woven story is a graph. Scenes are shared between readings instead of copied
for each path, so its size grows with stages times strands, not with the
number of paths.

- **Strands.** The original plot is one strand. Plan two more before writing
  any scene: other courses the same story takes because the protagonist chose
  otherwise. Each has a premise: one standing fact that is lastingly different
  (something known, lost, kept, broken; someone gone or won over), worded so
  it is true however the reader got there.
- **A strand changes the stakes; it never removes them.** The story's danger,
  temptation or want stays alive in every strand, in another form and at
  another price. A strand where the trouble never happens is not a story.
- **Stages keep one clock.** Write every strand stage by stage against the
  original: stage 5 of a strand is the same hour and occasion as the original
  stage 5 (the same morning, the same knock at the door), with a different
  thing done. Readers can then cross between any two stages. A strand that
  runs ahead of the clock cannot be crossed into.
- **Shared scenes.** Each strand has one scene per stage, reached by every
  reading that stands there. Its prose relies only on what is certain for all
  of them: the premise and the plot up to that stage. It does not mention how
  the reader arrived. It opens on the act every road into it ends with.
- **Turns.** A choice that leaves the strand gets a scene of its own, which
  shows it carried out and what it cost. That is where a choice is
  acknowledged. The turn then ends on a decision whose options are roads into
  the next stage of different strands, offered only where that strand's
  premise can now hold, or into an ending of its own.
- **So the lasting consequence of a choice is which strand the reader is in.**
  Small differences between paths do not survive a shared scene; do not
  promise that they do.
- **One decision per stage.** A stage that packs two decisions loses the first
  one: the reader picks it, and the next scene opens years later with its
  result never told. Give each stage one decision, tell the others as events,
  and open the next stage by showing what the last decision did.
- **A premise changes the vocabulary.** If a strand's premise removes a title,
  a marriage, a death or a possession, every later scene of that strand must
  stop using the words that depended on it. A strand where the crown was
  refused has no emperor, no empress and no abdication. List those words when
  you plan the strand.
- **A turn does not undo itself.** A turn whose only road is the option the
  reader just refused teaches them that choosing is pointless. If nothing
  else can follow, the departure was not a real option; cut it.
- **Count.** About three scenes per strand per stage: 9 stages and 3 strands is
  some 70 scenes, every one of them asking, with thousands of readings.

## 7. Endings

- Every path ends. No scene may stall with nothing to pick.
- Each ending pays off the choices on its own path and should feel earned by them.
- Endings are parallel, not ranked. A departure's ending is a valid outcome of
  what the reader valued, not a punishment or a failure state. It can be sad.
- Give endings comparable weight. If the source's ending is "the" ending,
  the others must still be worth reaching.
- **An ending is earned by more than the last click.** At least some endings
  are decided by the tracked values or by which strand the reader stands in.
  If every ending hangs on the final choice alone, the earlier choices were
  not kept.
- All endings answer the same question, the story's own. Fewer endings that
  each complete the arc beat many that scatter it: for 20 to 60 scenes, three
  to six.
- An early ending is foreshadowed in the scene before it and stays short.
- Put the best scenes where most readings pass. A scene one reading in fifty
  reaches is mostly unwritten for the reader.

## 8. Scenes, pages and pictures

- Most of the book is story. A scene runs over 5 pages (6 for the opening) and
  only the last page asks anything, so four pages in five are read, not
  answered. A reader who is asked on every page stops caring what is asked.
- A page holds little, as in a picture book: 30-50 words, present tense,
  concrete: what people do and say, what is seen and heard. One small step of
  the scene per page. The last page stays under 40, because it shares its
  page with the options.
- The first page shows the last choice carried out. The pages before the last
  set the scene up: the place and the hour, the things in the room, what
  people say, the small actions that show what the protagonist wants and what
  is in the way. Set up with events, objects and talk, not with feelings.
  Every page shows something new; none pads.
- The last page ends on the decision. The choice comes out of the dramatic
  moment; it does not interrupt it.
- Never list the options in the prose. Never summarise the plot ahead.
- Told as captions (section 10), a page is a frame: 20-38 words, one or two
  sentences, one paragraph, and under 30 on the last frame. A caption sits on
  the picture, so it cannot carry what a book page can.
- Real events are narrated, not staged: past tense, plain statements of who
  did what, where and when, with one fact of the period where it explains the
  moment. Keep to the record wherever the story follows it. Where the story
  leaves the record, narrate just as plainly and invent no quotations.
- Give each scene a 3-4 word title for maps and menus.
- Every page has one picture. One picture shows one moment, never a sequence.
- Describe who is visible by current appearance, not by name, including any
  change on this path (cropped hair, a missing ring).
- Vary framing: wide when the place is new, close on a face or hands at a
  decision. No two pages of one scene are framed the same way.

## 9. One picture style per book

- Choose the style from the source, not from habit: its period, its mood and
  who will read it. An engraved or etched plate suits a 1915 Kafka story; a
  watercolour suits a folk tale; manga or anime suits a story told that way.
- Lock the style in one opening phrase that begins every picture prompt of the
  book. The phrase must say
  "illustration" (or name the medium: etching, watercolour, ink). Without it
  the image model drifts into photographs, and one photograph among drawings
  breaks the book.
- Words that describe film push a small model into photographs: "cinematic",
  "backlight", "silhouette", "documentary still". Name a medium and a line
  instead: "flat colour ink illustration, bold black outlines, gouache".
- Add a period line after the style: at most 12 words naming the era and the
  two or three most recognisable items of dress or equipment ("1790s Hudson
  Valley, tricorn hats, knee breeches, candlelight"). Without it every picture
  drifts toward the model's default century. No names of people in it.
- A small image model reads only the first 75 or so tokens of a prompt. Style
  and period together stay under about 30, so the subject is not cut off.
- Seeds. Tall plates in a book share one seed, which keeps them alike. Wide
  frames each get their own seed: with one seed the model composes every
  frame the same way (a row of standing figures) whatever the caption says.
- Look at the first two or three pictures before drawing hundreds. If they do
  not match the story, change the style then; changing later means redrawing
  everything.
- Small image models ignore period and modesty unless told. Put the period's
  clothing in each character's drawable description in the bible.
- Know what the model cannot do. A one-billion-parameter model holds a style
  and a rough era; it does not keep one face across frames, and it gets
  particular hats, uniforms and objects wrong about one time in three. If
  the story depends on those, use a larger model or choose a looser style.

## 10. Lay it out: a book, or captioned frames

Two layouts. Frames are the default for new stories; the book suits a story
whose pages were written long.

**Frames.** One wide picture fills the window and its words sit on it.

- The caption runs along the bottom over a shade that rises from the foot of
  the picture: a display serif in small capitals, centred, balanced lines.
- The decision sits under the last caption of a scene: a ruled heading, then
  one framed plate per option, side by side, each with its number. Number
  keys take them.
- The picture is the control: its left third goes back, the rest goes on.
  Arrow keys and a swipe do the same. A row of small marks shows where you
  are in the scene.
- The title card shows the title and one word to begin. The scene's number
  and name sit small in a corner; nothing else is on the picture.
- Pictures dissolve into each other and drift slowly while they are up. Turn
  both off for readers who ask for reduced motion.
- An older story can be shown this way without redrawing: a plate drawn tall
  is shown whole over a blurred copy of itself, and a passage written for a
  book page is set smaller. Do not crop a tall plate to fit.

**The book.** The reader should feel they are holding a book, not using an app.

- The closed book shows its title and nothing else: no blurb, no button.

- One spread per screen: a picture on one page, words on the other. The page
  that asks always has its words on the right-hand page.
- A scene opens like a chapter: a numeral, the choice that led there as its
  title, a drop cap, the first words in small capitals, starting about a third
  of the way down. Other pages start at the top.
- Pictures are printed plates: a thin rule, a plate mark, a small italic
  caption. No tape, tilt or photo frames.
- Typeset the text: a face made for long reading, curled quotes and
  apostrophes, real dashes, old-style numerals for page numbers. Straight
  quotes are the fastest tell that text was not typeset. Do not let the
  browser hyphenate; it breaks words badly.
- A page with few words is set larger, so the page is not mostly empty.
- Options are lines of the book (numbered, italic), not app buttons. A scene
  with one way on is a page turn, never a one-option "choice".
- Few ways to turn a page: the page corner, the arrow keys, a swipe. Nothing
  inside the book is set in capitals or monospace like a product label.
- Controls that are not the book stay out of sight while reading. Nothing
  sits on the desk unless it is plainly what it is.
- The reader can turn back past a choice and choose again, and can see the
  choices already made.

## 11. From source to finished book

Every story takes the same road. Do the steps in order and do not skip the
looks.

1. **Source.** Text you may adapt (section "Inkfork specifics"). Check the
   title that was read from it: a chapter numeral is not a title.
2. **Bible** (section 1). Read the beats before going on: they must cover the
   whole plot and each must hold a decision.
3. **Style** (section 9). Chosen for this story.
4. **Opening.** Write the first scene and read its pages aloud: 30-50 words
   each, each one new, the last one ending on a real dilemma. Look at its
   pictures. Fix the bible or the style now if either is off.
5. **Strands** (section 6), for a woven story. Read them against the original
   stage by stage before any scene is written: same clock, stakes alive,
   three different endings. Re-plan if not; scenes inherit every flaw here.
6. **Write it.** A woven story is written whole: every choice of every scene.
   A tree is written to its first one or two levels in full, then every open
   choice through to an ending, then sealed (a choice that was never written
   is removed). Read two readings end to end. After this nothing waits on a
   model.
7. **Check** (section 12). Fix what it reports.
8. **Render everything.** Draw the picture for every page of every scene, then
   count pictures against pages and redraw any that are missing. A story is
   not finished while any page can still ask a GPU for its picture.
9. **Read it as a reader** on a laptop-height window and on a phone: no page
   overflows, no options cut off, no blank plates.
10. **Publish** only after 6 to 9.

A story already written in an older format is brought forward by retelling
its scenes as pages, keeping its choices and its graph; do not mix page
formats inside one book.

## 12. Check the graph

Before calling a story finished:

- Every scene is reachable from the opening.
- Every choice leads to a written scene, or the choice is removed.
- Every path reaches an ending; count endings by kind (source ending, new ending).
- Shortest and longest reading are both acceptable lengths.
- No duplicate options in a scene.

In Inkfork: `node scripts/check.mjs <storyId> <base>`. Open choices are reported
as problems until the story is closed.

The check proves the graph is whole and nothing more. Two more checks measure
what it cannot see. Both read a story file and change nothing
(`story-ft/route_check/`):

- **Shape** (`graph.py`, code only, from 20,000 readings with choices picked
  at random). Look at: the share of the story one reading sees (under about
  a third, most of what was written goes unread; over about 85%, the choices
  barely branch); the scene of the first choice; the longest stretch with
  nothing to decide; choices whose options lead to identical futures; how
  often each ending is reached (an ending under about 5% is nearly
  unreachable); how many endings hang on the last choice alone. The bands
  are rules of thumb, not tested numbers: report them and judge.
- **Routes** (`facts.py`, one model call per scene). It carries each scene's
  changes along every edge and works out, for every scene, what is true on
  every way in and what is true on only some. A scene that needs a fact true
  on only some ways in is a continuity risk, reported with a route that
  arrives without it. Its findings are candidates: read each one against the
  prose before changing anything.

Then read:

- The original strand end to end. For real events, check every date, name,
  place and number against a source.
- Every shared scene once for each road into it: does it fit a reader who
  came that way? Look for a title or fact the strand's premise removed.
- Every turn's roads: can that strand's premise hold after what just happened?
- Every ending: is it earned by the last two choices?
- A sheet of thirty pictures taken from across the story, not the first ten.

## 13. Writing while the reader reads

A sealed story offers only what was written in advance. To let a story keep
going, write the next scenes while the current one is being read.

- Know the budget. Measured on one small setup: a caption takes 8-10 seconds
  to read, a wide picture 4-6 seconds to draw on a warm GPU (25 seconds on a
  cold one), a scene of five captions about 30 seconds to write. So pictures
  keep pace page by page; a scene written on the click does not.
- Write ahead. The moment the reader arrives at a scene, start writing every
  scene its choices lead to, side by side, and draw the opening picture of
  each as soon as its text exists. A scene takes 45-60 seconds to read, so
  the reader's pick is ready before they reach the decision.
- Share the work. A click on a choice that is already being written waits
  for that same request; it never starts a second one.
- Weave. In a tree, two of every three scenes written ahead are never read.
  In a woven story they are shared scenes and turns that other roads lead
  into, so little is wasted.
- Spend only your own model on it. Never write ahead on a visitor's API key:
  they would pay for scenes they may never see.
- Keep the plan. Writing live is where continuity breaks, because scenes are
  written minutes apart with no one reading between. The strands, the
  one-clock rule and the list of what is certain do the remembering.
- What is still missing is the picture model: one that draws what the caption
  says, in the five seconds this one takes.


## 14. Filming it: one clip per scene

A filmed story is the same graph with a video clip where the pictures were.
The sound is the scene itself: what is said and heard there, not a page read
aloud.

- **Chapters.** Group scenes into chapters of three to five. Inside a chapter
  each clip cuts straight to the next; only the last scene of a chapter asks
  the viewer anything. A film that stops to ask after every clip is a quiz.
- **Open on context, not on a face.** The first clip sets where and when: a
  map, a coast, a city from above. So does the first clip of each chapter.
  Characters come second.
- **Maps are drawn, not generated.** A video model cannot letter a map or
  keep a coastline true. Draw it from real map data, set the names in type,
  and give it a little motion: a slow push, a route inked on, a ring on the
  town the scene is about. Keep the narrator's voice from a filmed take.
  Make it a political map: the country the story is about washed in its own
  colour with a firm border and its provinces lined inside, neighbours in
  theirs. Today's borders can stand in only where they match the period.
- **Who is in the crowd.** Say what the people in a scene are and are not:
  "townspeople in civilian coats, no uniforms". A period line about an army
  puts every extra in uniform, and a street crowd becomes a regiment.
- **Words land on the action.** Write the line into the action ("he speaks as
  his arm comes up") and keep a clip with one short line short. For narration
  that names an event ("He fired"), put the event in the first second.
- **Words over the picture.** Each scene that moves in place or time opens
  with a caption at the top: the place, then the date. It costs nothing, it
  is always spelled right, and it frees the narrator from saying dates.
- **A narrator for what is on record.** Real events are narrated in the past
  tense and nobody is given lines the record does not hold (section 8). A
  narrated clip says so: nobody on screen speaks.
- **The picture keeps moving under a choice.** Never freeze the frame while
  the options are up: action and sound run on beneath them.
- **Not choosing is a path too.** Decide which option plays if the viewer
  does nothing, and watch the whole film that way once. It must be a
  complete story.
- **Length follows content.** Speech sets the floor (a little under three
  words a second, plus a breath either side); each separate thing seen to
  happen needs about three seconds; a clip that carries a decision needs ten,
  so the options have time on screen. Take the shortest length the model
  offers that holds all three. Clips of one length feel like a slideshow.
- **One thing happens per clip.** A scripted action with four steps comes
  back with one of them. Write one visible action, and put the person it is
  about near the camera and facing it; a figure seen small or from behind
  cannot be matched to anyone.
- **Reference stills hold one person.** A still of a general "in uniform"
  comes back with a row of soldiers behind him, and every later clip copies
  the wrong man. Say one person, a bare wall, nobody else, and look at each
  still before filming anything.

What the video model needs told, every time:

- The language. "says in English"; without it lines drift into French,
  Japanese or sounds that are no language, more so when the names are
  foreign.
- Years in words. "1793" is read aloud a different wrong way each take;
  "seventeen ninety-three" is not.
- When speech stops. A short line in a long clip is followed by invented
  talk. Say the line is spoken once and after it only the scene is heard. If
  nobody speaks, say there are no voices at all.
- When narration starts. Given an earlier clip's sound so the narrator keeps
  one voice, the model tends to babble for some seconds before the scripted
  words. Say the narrator starts in the first second and says only this.
  It still happens; the review below catches it.

## 15. Review what was made

A model's output is a take, not a result. Nothing made by a picture or video
model goes into the story unchecked, and the check is a step of its own that
runs after generation, against the script, without spending anything.

- **Hear.** Transcribe every clip on your own machine with word timings.
  Lay the heard words against the scripted ones. This gives: how much of the
  script was said; the language it was said in; and every stretch of speech
  nobody wrote (before the narration, after a short line, slipped between two
  sentences).
- **Look.** Send a handful of frames in time order (or the page's picture)
  with the scene as written to a model that reads images. Ask whether the
  scripted people are there and match their descriptions, whether anyone is
  there twice, whether the place and period are right, whether the action
  visibly happens. Ask for a score, the problems in plain words, and one
  sentence to add to the prompt next time.
- **Decide.** Three verdicts. *Keep.* *Mend*: the picture is right and the
  fault can be removed without the model; unscripted speech is faded out and
  the picture left alone. *Take again*: the picture or the words are wrong;
  the scene goes back with a new seed and the reviewer's sentence in its
  prompt, and the failed take is kept, not deleted.
- **Trim.** A narrated clip whose opening was silenced now runs for seconds
  before the narrator speaks, and the words trail the picture. Cut the clip
  to start just before the first scripted word.
- **The narrator is not the video model's job.** Asked to narrate, it
  babbles before the words, garbles names and dates and drifts out of
  English, and no prompt wording stops it. Film narrated scenes with no
  speech at all, speak the narration once with a speech model in one voice,
  and lay it over the clip's own sound with the model's speech faded out.
  Do not run the unscripted-speech check on a narrator you added yourself:
  what the listening model mishears there ("Niemen", "Aboukir") is not
  babble, and silencing it cuts real words.
- **Clip by the words.** To shorten a clip, hear it first and move every cut
  point outward to the nearest gap between words, leaving a quarter second
  of air. Never cut on a timestamp alone.
- **Know when to stop.** A scene that fails twice the same way is a script
  problem: the model cannot do that action. Rewrite the scene simpler
  (section 14) before paying for a third take.
- Do not flag a stretch you have already silenced: on silence the listening
  model sometimes writes down words that are not there. A short line misheard
  by one word ("Toulon" as "too long") is not a failed take.

## Diagnosing a story that is not working

| Symptom | Cause | Fix |
|---------|-------|-----|
| Goes flat after the first forks | A tree closed one line per choice: most later scenes have one way on | Weave it (section 6) |
| A shared scene contradicts how the reader got there | It was written from one path's history | Write it only from the strand's premise and the plot so far |
| Readers cannot cross between strands | Strands run on different clocks | Re-plan stage by stage against the original |
| "It doesn't matter what I pick" | Options converge with no trace | Record a lasting change and show it later; cut false options |
| Too many scenes to write | Time-cave growth | Rejoin at beats; force departures to end within a few scenes |
| Reads like a menu | Choices interrupt scenes, or come on every page | End scenes on the dilemma; give each scene pages that only set it up |
| Departures feel like wrong turns | Endings ranked against the source | Rewrite endings as outcomes of a value, not failures |
| The protagonist feels like nobody | Options she would never take | Constrain options to her character |
| A returning branch ignores what happened | Rejoin reset to the source | Replay the beat with the path's changes |
| Feels like a quiz, not a story | Too few pages between choices, too many words on each | Five short pages a scene, one small step each, choice only on the last |
| Pages look empty | Short text set small, or text floating mid-page | Set short pages larger; top-align; open scenes like chapters |
| Pictures do not belong together | No locked style, or the style does not say "illustration" | One opening phrase and one seed per book; check the first pictures |
| Feels like an app | Product chrome, buttons, capitals, taped photos | Section 10 |
| Every picture is composed the same way | One seed for a whole story of wide frames | A seed per picture |
| Pictures show the wrong century | No period line, or the subject was cut off by a long prompt | A 12-word period line after the style; keep both short |
| Pictures look like film stills | Film words in the style line | Name a medium and a line; drop "cinematic" and "backlight" |
| A choice is made and its result is never shown | Two decisions packed into one stage | One decision per stage; open the next stage on its result |
| A shared scene uses a title or fact its strand abolished | The premise was not carried into the vocabulary | List the words the premise kills when planning the strand |
| A turn offers only the option just refused | The departure had nowhere to go | Cut the departure, or give the turn a second road |
| A choice changes nothing after the branches meet | Nothing survived the merge | Let it set a tracked value an ending reads, or cut it (section 5) |
| Both options feel the same | Two tools for one job | Give the options different goals (section 3) |
| A shared scene assumes something only some readers saw | A need that is true on only some ways in | Run the route check (section 12); move the fact out, or do not merge there |
| The early choices do not matter by the end | Every ending hangs on the last choice | Let tracked values or the strand decide some endings (section 7) |
| Most of the story is never read | One reading sees too small a share | Fewer endings, more rejoining; best scenes on the common road |
| Half a minute of nothing after a choice | Scenes written on the click | Write ahead (section 13) |
| Pictures appear late while reading | Pages left to be drawn on first view | Render everything before calling it finished |

## Inkfork specifics

- Engine: `lib/engine.ts`. The scene prompt there implements sections 3-8; the
  bible prompt implements section 1. Change this skill and those prompts together.
- Structure: a story created with `"weave": true` (in the `POST /api/stories`
  body) is woven: `planStrands`, `writeWoven` and `joinShared` in the engine,
  strands kept in the bible. Without it the story is a branch-and-bottleneck
  tree, where `MAX_DRIFT` (3) is how many scenes a departure may run before
  it must end.
- Layout: a new story is shown as captioned frames (`format: "documentary"`,
  reader in `app/story/[id]/film.tsx`); send `"format": "book"` for the book
  (`reader.tsx`, cover in `cover.tsx`). `"narration": "history"` selects the
  narrator's voice of section 8; without it the story is told as fiction.
- The period line is `bible.period`, written with the bible and joined into
  every picture prompt in `lib/images.ts`. `PATCH /api/stories/<id>` takes
  `period`, `format`, `narration`, and `redraw: true` to throw the pictures
  away and draw them again.
- Writing ahead (section 13) is in `reader.tsx`: it runs for unsealed stories
  when no visitor key is set.
- `scripts/close.mjs` writes a woven story whole; for a tree it follows one
  option per scene from each open choice, which leaves the flat tail above.
- `scripts/check.mjs` counts readings, the scenes where branches meet, and how
  many scenes ask a real question.
- Section 11 in commands, against a running app at `<base>`:
  create the story (form or `POST /api/stories`), then
  `node scripts/explore.mjs <id> 1 <base>` (first forks),
  `node scripts/close.mjs <id> <base>` (every line to an ending, pictures, seal),
  `node scripts/check.mjs <id> <base>` (section 12),
  `node scripts/expand.mjs <id> <base> --draw` (draws any picture still missing;
  also retells scenes of an older one-passage story as pages),
  `node scripts/publish.mjs <id>` (bundle for the hosted build).
- Picture styles live in `lib/types.ts` (`STYLES`); pages and their picture
  keys (`<sceneId>` for the last page, `<sceneId>-p<n>` before it) in
  `lib/panel.ts`. The book layout of section 10 is `app/story/[id]/reader.tsx`
  and the reader block of `app/globals.css`.
- Hosting on Vercel: deploy with `--archive=tgz` (thousands of pictures exceed
  the daily file-upload limit otherwise), and keep `public/` and `data/` in
  `outputFileTracingExcludes`, or every route bundles the pictures.
- Changing `next.config.ts` while a script runs restarts the dev server and
  kills the script; stop and start the server cleanly afterwards.
- Sources: use text you have the right to adapt, or write a plot summary in
  your own words. Do not paste a copyrighted book's text.

### Inkfork Video (the filmed engine)

- A separate project with the same story file plus `shot` on each scene
  (`place`, `action`, `camera`, `lines`, `narration`, `sound`, `music`, `cast`,
  `seconds`, `caption`, `map`). `Choice.cut` joins scenes into chapters.
  `clipSeconds()` and `scenePrompt()` are in `lib/shot.ts`; `spoken()` there
  puts years into words.
- Order of work, against a running app at `<base>`:
  `node scripts/render.mjs <id> <base> --prompts` (read every prompt, free),
  `--cast --go` (reference stills; look at them), `--go` (film; this spends),
  `uv run --with faster-whisper python3 scripts/review.py <id>` (section 15),
  `python3 scripts/mend.py <id>` (silence unscripted speech),
  `python3 scripts/trim.py <id>` (cut the silenced openings off),
  `uv run --with faster-whisper python3 scripts/narrate.py <id>` (one narrator
  voice over every narrated scene; `bible.narratorAdded` makes the prompts
  ask for no speech; voice files in `data/voices/<id>/<scene>.mp3`),
  `uv run --with faster-whisper python3 scripts/clip.py <id> --fit` (take off
  dead time around speech) or `... <scene> --from a --to b` (a cut that is
  moved off any word it would clip),
  `python3 scripts/mapclip.py <id> <sceneId>` (draw a map scene from
  `shot.map`, keeping the filmed take's sound; `realms` there make it a
  political map from the files in `data/geo`),
  `scripts/review.py <id> --retake` then `render.mjs ... --go` (film the
  failures again with a new seed and `shot.fix`).
- Reviews are in `data/reviews/<id>/review.json` and show in the canvas
  drawer; replaced takes are in `data/takes/<id>/`.
- The download (`/api/stories/<id>/bundle`) is an NCP document with an
  `inkfork-film:` payload, the clips and a page that plays them offline;
  `/api/stories/<id>/cut?path=a,b,c` joins one viewer's path into one MP4.

### Reviewing pictures in Inkfork

- `python3 scripts/review.py <id> [--limit N]` runs the look half of section
  15 on every page picture and checks the caption's language and form;
  `--redraw` deletes the failures so `expand.mjs --draw` draws them again
  (that starts the GPU).
