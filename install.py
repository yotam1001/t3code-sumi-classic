"""Install, update or remove the Sumi theme for T3 Code (Windows and macOS).

    python install.py            # build and install (quit T3 Code first)
    python install.py check      # build and verify the patch without writing anything
    python install.py status     # is it installed?
    python install.py restore    # put the original app archive back

What it does
  * Builds one stylesheet and one script from sumi/ and engine/.
  * Appends them to T3 Code's own main stylesheet and main script inside resources/server.asar,
    updates the integrity hashes of those two files, and verifies that every other file in the
    archive is byte-for-byte unchanged before writing.
  * Keeps a verified backup of the original archive, so `restore` is exact.
  * Adds "Sumi" to T3 Code's theme menu (~/.t3/userdata/themes/sumi.json). Pick it there.

An app update replaces the archive and removes the theme; run this again afterwards.
Set T3CODE_ASAR to point at a different archive if your install lives elsewhere
(server.asar on Windows, T3 Code.app/Contents/Resources/app.asar on macOS).
"""
import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
THEME_ID = 'sumi'
THEMES = ('sumi', 'jacquard')   # each has theme.css, scene.js and menu-entry.json in its own folder
MAC = sys.platform == 'darwin'


def default_archive():
    if not MAC:
        return LOCAL / 'Programs' / 't3code' / 'resources' / 'server.asar'
    # macOS: the app bundle carries the interface in Contents/Resources/app.asar
    for app in ('T3 Code.app', 'T3 Code (Beta).app'):
        for apps in (Path('/Applications'), Path.home() / 'Applications'):
            candidate = apps / app / 'Contents' / 'Resources' / 'app.asar'
            if candidate.exists():
                return candidate
    return Path('/Applications/T3 Code.app/Contents/Resources/app.asar')


LOCAL = Path.home() / 'Library' / 'Application Support' if MAC else \
    Path(os.environ.get('LOCALAPPDATA', Path.home() / 'AppData' / 'Local'))
ARCHIVE = Path(os.environ.get('T3CODE_ASAR') or default_archive())
STATE = LOCAL / 't3code-sumi'
MANIFEST = STATE / 'installed.json'
MENU = Path.home() / '.t3' / 'userdata' / 'themes' / f'{THEME_ID}.json'
MARKER = b'/* T3 Sumi theme.'
ASSETS = '/apps/server/dist/client/assets/'


# --- build ------------------------------------------------------------------------------
def blocks(text):
    """Yield (prelude, body) for each top-level CSS rule; body is None for `@x ...;` statements."""
    i, n = 0, len(text)
    while i < n:
        while i < n and text[i].isspace():
            i += 1
        if text.startswith('/*', i):
            i = text.index('*/', i) + 2
            continue
        if i >= n:
            break
        start, depth, quote = i, 0, None
        while i < n:
            c = text[i]
            if quote:
                if c == '\\':
                    i += 1
                elif c == quote:
                    quote = None
            elif c in '"\'':
                quote = c
            elif text.startswith('/*', i):
                i = text.index('*/', i) + 1
            elif c == '(':
                depth += 1
            elif c == ')':
                depth -= 1
            elif depth == 0 and c in '{;':
                break
            i += 1
        prelude = text[start:i].strip()
        if i >= n or text[i] == ';':
            yield prelude, None
            i += 1
            continue
        body_start, depth, quote = i + 1, 1, None
        i += 1
        while i < n and depth:
            c = text[i]
            if quote:
                if c == '\\':
                    i += 1
                elif c == quote:
                    quote = None
            elif c in '"\'':
                quote = c
            elif text.startswith('/*', i):
                i = text.index('*/', i) + 1
            elif c == '{':
                depth += 1
            elif c == '}':
                depth -= 1
            i += 1
        yield prelude, text[body_start:i - 1]


def split_selectors(prelude):
    out, depth, cur = [], 0, ''
    for c in prelude:
        depth += c in '(['
        depth -= c in ')]'
        if c == ',' and depth == 0:
            out.append(cur.strip())
            cur = ''
        else:
            cur += c
    out.append(cur.strip())
    return [s for s in out if s]


def scope_css(css, theme_id):
    """Scope every rule to <html data-theme-id="sumi">, so the theme is only active when picked."""
    scope = f'html[data-theme-id="{theme_id}"]'
    out = []

    def scoped(sel):
        if sel.startswith(':root'):
            return scope + sel[5:]
        if re.match(r'html(?![\w-])', sel):
            return scope + sel[4:]
        return f'{scope} {sel}'

    def walk(text):
        for prelude, body in blocks(text):
            if body is None:
                out.append(prelude + ';')
            elif prelude.startswith(('@media', '@supports')):
                out.append(prelude + '{')
                walk(body)
                out.append('}')
            elif prelude.startswith('@'):
                out.append(f'{prelude}{{{body}}}')
            else:
                out.append(','.join(scoped(s) for s in split_selectors(prelude)) + f'{{{body.strip()}}}')
    walk(css)
    return '\n'.join(out)


def build():
    """One stylesheet and one script holding every theme; each is active only while it is picked."""
    read = lambda *parts: ROOT.joinpath(*parts).read_text(encoding='utf-8')
    theme = MARKER.decode() + ' https://github.com/yotam1001/t3code-sumi */\n'
    engine = '\n'.join(read('engine', f) for f in ('scene-host.js', 'route-view.js', 'ambient.js'))
    for theme_id in THEMES:
        theme += scope_css(read(theme_id, 'theme.css'), theme_id) + '\n'
        engine += '\ntry {\n' + read(theme_id, 'scene.js') + f'\n}} catch (e) {{ console.warn("{theme_id} scene", e); }}\n'
    theme += '/* End T3 Sumi theme */\n'
    return theme.encode('utf-8'), engine.encode('utf-8')


def add_menu_entries(overwrite=True):
    """Themes show up in T3 Code's theme menu through a small colors-only file each."""
    MENU.parent.mkdir(parents=True, exist_ok=True)
    for theme_id in THEMES:
        target = MENU.with_name(theme_id + '.json')
        if overwrite or not target.exists():
            shutil.copyfile(ROOT / theme_id / 'menu-entry.json', target)


# --- archive ----------------------------------------------------------------------------
def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_archive(data):
    _, header_size, _, json_size = struct.unpack('<4I', data[:16])
    return json.loads(data[16:16 + json_size]), data[8 + header_size:]


def entries(tree, prefix=''):
    for name, value in tree['files'].items():
        path = prefix + '/' + name
        if 'files' in value:
            yield from entries(value, path)
        else:
            yield path, value


def encode_header(tree):
    data = json.dumps(tree, separators=(',', ':'), ensure_ascii=False).encode()
    padded = (len(data) + 3) // 4 * 4
    return struct.pack('<4I', 4, padded + 8, padded + 4, len(data)) + data + bytes(padded - len(data))


def find_targets(tree, payload):
    """The app's base stylesheet and main script (main-*.css, or the largest stylesheet that
    the boot script preloads together with main-*.js)."""
    table = dict(entries(tree))

    def read(name):
        e = table[name]
        return payload[int(e['offset']):int(e['offset']) + e['size']].decode('utf-8', 'replace')

    def named(pattern):
        return [n for n in table if re.fullmatch(ASSETS + pattern, n)]
    js_names = named(r'main-[^/]+\.js')
    if len(js_names) != 1:
        raise SystemExit('Unrecognized T3 Code script layout; no changes made.')
    js_path = js_names[0]
    css_names = named(r'main-[^/]+\.css')
    if len(css_names) == 1:
        return css_names[0], js_path
    if css_names:
        raise SystemExit('Unrecognized T3 Code asset layout; no changes made.')
    index = read('/apps/server/dist/client/index.html')
    boot = re.findall(r'<script[^>]*type="module"[^>]*src="/assets/([^"/]+\.js)"', index)
    candidates = set()
    for script in [ASSETS + b for b in boot] + [js_path]:
        if script in table:
            deps = re.search(r'__vite__mapDeps=.*?\[(.*?)\]', read(script), re.S)
            if deps and js_path.rsplit('/', 1)[1] in deps.group(1):
                candidates.update(ASSETS + c for c in re.findall(r'"assets/([^"/]+\.css)"', deps.group(1)))
    base = [c for c in candidates if c in table and 'data-slot' in read(c)]
    if not base:
        raise SystemExit('Unrecognized T3 Code asset layout; no changes made.')
    return max(base, key=lambda c: table[c]['size']), js_path


def t3_running():
    if MAC:
        # replacing the archive is safe while the app runs (it keeps the old file open);
        # the new theme takes effect on the next launch
        return False
    if os.name != 'nt':
        return False
    out = subprocess.run(['tasklist', '/FO', 'CSV', '/NH'], capture_output=True, text=True).stdout.lower()
    return '"t3 code' in out


def main():
    action = sys.argv[1] if len(sys.argv) > 1 else 'apply'
    if action not in ('apply', 'check', 'status', 'restore'):
        raise SystemExit(__doc__)
    if not ARCHIVE.exists():
        raise SystemExit(f'T3 Code archive not found at {ARCHIVE}. Set T3CODE_ASAR to its server.asar.')
    original = ARCHIVE.read_bytes()
    tree, payload = read_archive(original)
    css_path, js_path = find_targets(tree, payload)
    table = dict(entries(tree))
    css_entry = table[css_path]
    css = payload[int(css_entry['offset']):int(css_entry['offset']) + css_entry['size']]
    patched = MARKER in css

    if action == 'status':
        print(json.dumps({'installed': patched, 'archive': str(ARCHIVE)}))
        return
    if action == 'restore':
        if not patched:
            print('Sumi is not installed; no changes made.')
            return
        manifest = json.loads(MANIFEST.read_text())
        if digest(original) != manifest['patchedSha256']:
            raise SystemExit('T3 Code changed since Sumi was installed (probably an update); nothing to restore.')
        backup = Path(manifest['backup'])
        if digest(backup.read_bytes()) != manifest['originalSha256']:
            raise SystemExit('Backup verification failed; no changes made.')
        if t3_running():
            raise SystemExit('Quit T3 Code first, then run restore again.')
        shutil.copyfile(backup, ARCHIVE)
        for theme_id in THEMES:
            MENU.with_name(theme_id + '.json').unlink(missing_ok=True)
        print('Original T3 Code restored and Sumi removed from the theme menu.')
        return

    theme, engine = build()
    revision = digest(theme + engine)
    if patched:
        manifest = json.loads(MANIFEST.read_text())
        if digest(original) != manifest['patchedSha256']:
            raise SystemExit('The installed archive changed unexpectedly; no changes made.')
        if manifest.get('themeSha256') == revision and action == 'apply':
            print('This version of Sumi is already installed.')
            return
        original = Path(manifest['backup']).read_bytes()
        if digest(original) != manifest['originalSha256']:
            raise SystemExit('Backup verification failed; no changes made.')
        tree, payload = read_archive(original)
        table = dict(entries(tree))
        css_entry = table[css_path]
        css = payload[int(css_entry['offset']):int(css_entry['offset']) + css_entry['size']]

    js_entry = table[js_path]
    js = payload[int(js_entry['offset']):int(js_entry['offset']) + js_entry['size']]
    changes = {css_path: (css_entry, css + b'\n' + theme), js_path: (js_entry, js + b'\n' + engine)}

    # Append the two modified files; every other file keeps its bytes and offset.
    tail = b''
    for entry, modified in changes.values():
        entry['offset'] = str(len(payload) + len(tail))
        entry['size'] = len(modified)
        if 'integrity' in entry:
            block = entry['integrity'].get('blockSize', 4194304)
            entry['integrity'] = {'algorithm': 'SHA256', 'hash': digest(modified), 'blockSize': block,
                                  'blocks': [digest(modified[i:i + block]) for i in range(0, len(modified), block)]}
        tail += modified
    result = encode_header(tree) + payload + tail

    new_tree, new_payload = read_archive(result)
    old_tree, old_payload = read_archive(original)
    new_entries = dict(entries(new_tree))
    for name, old in entries(old_tree):
        new = new_entries[name]
        if 'offset' not in old:
            assert new == old, name
            continue
        expected = changes[name][1] if name in changes else old_payload[int(old['offset']):int(old['offset']) + old['size']]
        assert new_payload[int(new['offset']):int(new['offset']) + new['size']] == expected, name
    if action == 'check':
        print(f'Verified: {len(new_entries)} archive entries checked; only {", ".join(changes)} change.')
        return

    if t3_running():
        raise SystemExit('Quit T3 Code first (it locks its files), then run install.py again.')
    STATE.mkdir(parents=True, exist_ok=True)
    backup = STATE / ('server-' + digest(original)[:16] + '.asar.bak')
    if not backup.exists():
        backup.write_bytes(original)
    if digest(backup.read_bytes()) != digest(original):
        raise SystemExit('Backup verification failed; no changes made.')
    temp = ARCHIVE.with_suffix('.asar.sumi-tmp')
    temp.write_bytes(result)
    try:
        os.replace(temp, ARCHIVE)
    except PermissionError:
        temp.unlink(missing_ok=True)
        raise SystemExit('T3 Code has its files locked. Quit it fully and run install.py again; nothing was changed.')
    MANIFEST.write_text(json.dumps({'backup': str(backup), 'originalSha256': digest(original),
                                    'patchedSha256': digest(result), 'themeSha256': revision}, indent=2))
    add_menu_entries()
    print('Sumi installed. ' + ('Restart' if MAC else 'Open') + ' T3 Code and pick "Sumi" in its theme menu.')


if __name__ == '__main__':
    main()
