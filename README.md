# Sumi for Classic

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/yotam1001)

A fork of [Sumi](https://github.com/yotam1001/t3code-sumi) for T3 Code's **custom frontends**, such as the unofficial "Classic" frontend (View > Use Custom Frontend…). A custom frontend replaces the interface that Sumi's `install.py` patches, so plain Sumi shows only its colors there. This fork installs the full theme into the frontend folder and puts it back after every frontend update.

## Install on a custom frontend (Windows)

You need Python 3.9 or newer, and Git for Windows for `update`.

```
git clone https://github.com/yotam1001/t3code-sumi-classic
cd t3code-sumi-classic
python frontend.py                 # install Sumi into the Classic frontend folder
python frontend.py autostart on    # put Sumi back automatically after every Classic update
```

This installs two themes, **Sumi** and **Jacquard**. Pick either one in T3 Code's theme menu. T3 Code reloads by itself whenever the theme is installed.

| Command | What it does |
| --- | --- |
| `python frontend.py` | Install or update Sumi in the frontend |
| `python frontend.py autostart on` / `off` | Start, or stop starting, a small background watcher at sign-in. It puts Sumi back seconds after the frontend downloads a new build. |
| `python frontend.py update` | Download the latest Classic build (with a fix for Git Bash's curl on Windows), then put Sumi back |
| `python frontend.py status` | Is Sumi installed? Is the watcher set to start? |
| `python frontend.py restore` | Remove Sumi from the frontend |

The default folder is `~/.local/share/classic-frontend`. Add another folder path at the end of any command to use a different frontend.

What this fork changes, compared with Sumi:

- Pages that an agent renders into the chat sit on a sheet of paper, not on the bare painting.
- The send button is a vermilion seal that reads as the action to take.
- The "Activity" toggle is a small paper tab, not a full-width empty strip.
- Lists and settings (issues, pull requests, usage, workflows, settings, projects) are written on a sheet of paper over a faint wash of the painting, so every row reads. Conversations keep the full scene.
- Menus, popovers, dialogs, alerts, the details card and the background-task tray are solid slips of paper instead of see-through glass.
- The sidebar is an unrolled handscroll: warm ivory paper hung on the painting's wall, rolled up at both ends into amber paper cylinders, with a Gemini-painted plum branch at its foot, ink-drawn icons, a brush stroke under each section name, and a short vermilion mark on the selected thread.
- Three Gemini-painted fishing boats drift slowly across the open water of the main painting, carried by the same wind as the mist and the pine.
- Questions from an agent and the background-task tray open on solid paper above the composer.
- The painting's empty lower-left corner is signed with a brushed inscription, 松風入夢 ("wind in the pines enters the dream"), and a vermilion seal.
- Section names have their own pigment: vermilion for "Needs you", indigo for "Working", pine for "Idle", ochre for "Pinned", wisteria for "Snoozed".
- The sun follows your clock: after dark it becomes a full moon, its seas washed on in ink from NASA's public-domain map of the real Moon, with brushed cloud drifting across.
- Music. Turn on Settings > Appearance > "Sync minimap to system audio" and the painting listens: a song's swell is a breeze through the pine and the mist, the bass sends rings out over the water from the boats and rocks them, and plum petals fall from the branch on the scroll on the beat.
- Quiet motion, all left out when Windows asks for reduced motion: a message that arrives while you watch soaks into the paper like wet ink, plum petals drift down the scroll now and then, section underlines are brushed in, the selected thread's mark bleeds down, the inscription is written top to bottom and the seal pressed when a conversation opens, and the send button presses like a seal.

## Jacquard

A dark theme in which every conversation is a cloth on a loom. The first punched cards controlled Jacquard looms, so your messages are punched cards too.

![Jacquard in T3 Code](media/jacquard.png)

- Each thread weaves its own cloth: one of five dye palettes and nine geometric motifs, with the thread's title woven in as lettering.
- While the agent works, the shuttle flies and the cloth grows. When it stops, the loom rests.
- Your messages are manila cards. The holes are the message's real bytes. Each one you send is also woven into the cloth.
- With "Sync minimap to system audio" on, the bare warp threads vibrate like strings, bass on one side and treble on the other.
- Replies, menus, dialogs and settings sit on solid felt. With animations off, the cloth stays still.

There are no pictures in it: the pattern is computed one thread at a time (`jacquard/scene.js`).

Everything below is the original Sumi README; `install.py` still installs Sumi into T3 Code's built-in interface.

---

An ink-wash landscape on brown paper that reacts to the agent. Mist drifts through the valley, geese cross the sky, and a pine on the cliff sways in the wind. While the agent works, the wind picks up. Every message you send is written out in your bubble with a gold pen nib.

![Sumi in T3 Code](media/screenshot.png)

**[Watch the 16-second demo](media/demo.mp4)**

## What you get

- **A live background.** A full-screen WebGL scene, not a video: the painting is composited from ink-density layers, with moving mist, wind strokes, loose pine needles and a wedge of geese.
- **It follows the agent.** The wind rises while a turn is running and settles when it ends.
- **A pen on send.** When your message lands in the chat, it is written out line by line, with a short shimmer of fresh ink.
- **Paper for every piece of text.** Replies sit on soft-edged sheets of paper with a dry-brush mark. Your messages are indigo cloth. Code, work rows and status lines are toned paper with a vermilion edge.
- **Quiet on the GPU.** The scene runs at 30 fps at reduced resolution, pauses when the window is hidden, and stops if animations are turned off (Windows "Show animations", macOS "Reduce motion").

## Install (Windows and macOS)

You need [T3 Code](https://github.com/pingdotgg/t3code) and Python 3.9 or newer.

1. Quit T3 Code completely (on macOS you can also install while it runs and restart it afterwards).
2. Run:
   ```
   git clone https://github.com/yotam1001/t3code-sumi
   cd t3code-sumi
   python install.py
   ```
3. Open T3 Code and pick **Sumi** in its theme menu.

An app update replaces T3 Code's files and removes the theme. Run `python install.py` again after updating.

| Command | What it does |
| --- | --- |
| `python install.py` | Build and install (or update) the theme |
| `python install.py check` | Build and verify the patch without writing anything |
| `python install.py status` | Show whether Sumi is installed |
| `python install.py restore` | Put the original T3 Code files back |

On macOS the installer finds `T3 Code.app` or `T3 Code (Beta).app` in Applications and keeps its backup in `~/Library/Application Support/t3code-sumi`. If T3 Code is installed somewhere else, set `T3CODE_ASAR` to the path of its `resources\server.asar` (Windows) or `T3 Code.app/Contents/Resources/app.asar` (macOS).

## How it works

T3 Code serves its interface from `resources\server.asar`. The installer:

1. Appends the theme's stylesheet to T3 Code's main stylesheet and the scene engine to its main script. Every rule is scoped to `html[data-theme-id="sumi"]`, so nothing changes unless you pick Sumi.
2. Updates the integrity hashes of those two files and checks that every other file in the archive is byte-for-byte unchanged before writing.
3. Keeps a verified backup of the original archive in `%LOCALAPPDATA%\t3code-sumi`, so `restore` is exact.
4. Adds a small colors-only entry to `~\.t3\userdata\themes`, which is how Sumi shows up in the theme menu.

The updater, the executable, your settings and your conversations are never touched.

| Path | Contents |
| --- | --- |
| `sumi/theme.css` | Paper, ink and indigo styling for the interface |
| `sumi/scene.js` | The WebGL scene, the wind and the pen (ink layers embedded) |
| `engine/scene-host.js` | Runs the scene and reads what the agent is doing (working, typing, message sent) |
| `art/` | The ink-density layers before embedding |

## Art

The landscape, pine and geese were painted with an image model on white paper, then converted to ink density (0 = bare paper, 1 = full ink) so the shader can lay them onto the brown paper and move parts of them. The composition follows Southern Song "one-corner" landscapes: one heavy corner, wide empty mist, and a single path for the eye from the near cliff to the far peaks.

## Notes

This is an unofficial community theme; it is not made by or affiliated with the T3 Code team. It patches the app locally, so a future T3 Code release could change its layout. The installer refuses to write if it does not recognize the app's files.

## License

MIT
