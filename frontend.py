"""Sumi for Classic: install Sumi into a custom T3 Code frontend folder and keep it there.

    python frontend.py                 install or update Sumi in the frontend (default: Classic)
    python frontend.py status          is Sumi in the frontend? is the watcher set to start?
    python frontend.py restore         remove Sumi from the frontend
    python frontend.py ensure          install only if an update removed it
    python frontend.py watch           stay running; put Sumi back after every frontend download
    python frontend.py autostart on    start the watcher at sign-in and now (Windows, no admin)
    python frontend.py autostart off   stop starting it at sign-in
    python frontend.py update          download the latest Classic build, then put Sumi back

Add a folder path at the end of any command to use another frontend folder (the one you picked in
View > Use Custom Frontend...). T3 Code reloads by itself after each install.

A custom frontend replaces the interface inside server.asar, so install.py does not reach it. This
appends the same stylesheet and scene engine to the folder's main stylesheet and main script.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import install

DEFAULT_DIR = Path.home() / '.local' / 'share' / 'classic-frontend'
JS_MARKER = b'/* T3 Sumi engine. */'
END_CSS = b'\n' + install.MARKER
END_JS = b'\n' + JS_MARKER
STARTUP = Path(os.environ.get('APPDATA', Path.home())) / 'Microsoft' / 'Windows' / 'Start Menu' / 'Programs' / 'Startup'
LAUNCHER = STARTUP / 'Sumi for Classic.vbs'
LOG = install.STATE / 'classic-watch.log'


def log(message):
    print(message)
    try:
        install.STATE.mkdir(parents=True, exist_ok=True)
        with LOG.open('a', encoding='utf-8') as f:
            f.write(time.strftime('%Y-%m-%d %H:%M:%S ') + message + '\n')
    except OSError:
        pass


# --- finding the files --------------------------------------------------------------------
def find_targets(root):
    assets = root / 'assets'
    js = list(assets.glob('main-*.js'))
    if len(js) != 1:
        raise SystemExit(f'No single main-*.js in {assets}; not a T3 Code frontend. No changes made.')
    js = js[0]
    css = list(assets.glob('main-*.css'))
    if len(css) == 1:
        return css[0], js
    if css:
        raise SystemExit('Unrecognized asset layout; no changes made.')
    index = (root / 'index.html').read_text(encoding='utf-8')
    boot = re.findall(r'<script[^>]*type="module"[^>]*src="/assets/([^"/]+\.js)"', index)
    candidates = set()
    for script in [assets / b for b in boot] + [js]:
        if script.exists():
            deps = re.search(r'__vite__mapDeps=.*?\[(.*?)\]', script.read_text(encoding='utf-8', errors='replace'), re.S)
            if deps and js.name in deps.group(1):
                candidates.update(assets / c for c in re.findall(r'"assets/([^"/]+\.css)"', deps.group(1)))
    base = [c for c in candidates if c.exists() and 'data-slot' in c.read_text(encoding='utf-8', errors='replace')]
    if not base:
        raise SystemExit('Unrecognized asset layout; no changes made.')
    return max(base, key=lambda c: c.stat().st_size), js


def strip(data, end):
    i = data.find(end)
    return data if i < 0 else data[:i]


def is_installed(root):
    css_path, js_path = find_targets(root)
    return install.MARKER in css_path.read_bytes() and JS_MARKER in js_path.read_bytes()


def reload_app(root):
    """T3 Code reloads a custom frontend when its index.html changes."""
    os.utime(root / 'index.html')


# --- install / remove -----------------------------------------------------------------------
def apply(root):
    css_path, js_path = find_targets(root)
    theme, engine = install.build()
    css_out = strip(css_path.read_bytes(), END_CSS) + b'\n' + theme
    js_out = strip(js_path.read_bytes(), END_JS) + END_JS + b'\n' + engine
    for path, data in ((css_path, css_out), (js_path, js_out)):
        temp = path.with_name(path.name + '.sumi-tmp')
        temp.write_bytes(data)
        temp.replace(path)
    install.MENU.parent.mkdir(parents=True, exist_ok=True)
    if not install.MENU.exists():
        shutil.copyfile(install.ROOT / 'sumi' / 'menu-entry.json', install.MENU)
    reload_app(root)
    log(f'Sumi installed in {root}.')


def restore(root):
    css_path, js_path = find_targets(root)
    css, js = css_path.read_bytes(), js_path.read_bytes()
    if install.MARKER not in css and JS_MARKER not in js:
        print('Sumi is not installed there; no changes made.')
        return
    css_path.write_bytes(strip(css, END_CSS))
    js_path.write_bytes(strip(js, END_JS))
    reload_app(root)
    print(f'Sumi removed from {root}.')


def ensure(root):
    if not (root / 'index.html').exists():
        return False
    if is_installed(root):
        return False
    apply(root)
    return True


# --- keeping it installed -------------------------------------------------------------------
def build_stamp(root):
    """Changes whenever the Classic updater writes a new build or rolls back."""
    stamp = []
    for p in (root / '.classic' / 'current.json', root / 'index.html'):
        try:
            st = p.stat()
            stamp.append((st.st_mtime_ns, st.st_size))
        except OSError:
            stamp.append(None)
    return stamp


def watch(root):
    lock = install.STATE / 'classic-watch.pid'
    install.STATE.mkdir(parents=True, exist_ok=True)
    if lock.exists():
        try:
            pid = int(lock.read_text())
            out = subprocess.run(['tasklist', '/FI', f'PID eq {pid}', '/NH'], capture_output=True, text=True).stdout
            if str(pid) in out and 'python' in out.lower():
                print(f'Already watching (process {pid}).')
                return
        except (ValueError, OSError):
            pass
    lock.write_text(str(os.getpid()))
    log(f'Watching {root} for frontend downloads.')
    last = None
    while True:
        try:
            stamp = build_stamp(root)
            if stamp != last:
                # let an update finish writing before checking
                time.sleep(3)
                if build_stamp(root) == stamp:
                    try:
                        ensure(root)
                    except SystemExit as e:
                        log(f'Could not install Sumi: {e}')
                    last = build_stamp(root)
        except Exception as e:  # never die quietly in the background
            log(f'Watcher error: {e!r}')
        time.sleep(5)


def pythonw():
    exe = Path(sys.executable)
    candidate = exe.with_name('pythonw.exe')
    return candidate if candidate.exists() else exe


def autostart(state, root):
    if os.name != 'nt':
        raise SystemExit('autostart is for Windows. On macOS or Linux, run "python frontend.py watch" at login instead.')
    if state == 'off':
        LAUNCHER.unlink(missing_ok=True)
        print('The watcher no longer starts at sign-in. A running watcher stops at sign-out, or end it in Task Manager.')
        return
    script = Path(__file__).resolve()
    cmd = f'"{pythonw()}" "{script}" watch "{root}"'
    LAUNCHER.parent.mkdir(parents=True, exist_ok=True)
    LAUNCHER.write_text('CreateObject("WScript.Shell").Run "' + cmd.replace('"', '""') + '", 0, False\n', encoding='utf-8')
    subprocess.Popen([str(pythonw()), str(script), 'watch', str(root)], creationflags=0x08000000, close_fds=True)
    print(f'The watcher now starts at sign-in ({LAUNCHER}) and is running. Log: {LOG}')


# --- updating Classic (Windows) -------------------------------------------------------------
# Git Bash's curl is a native Windows program: it cannot write to the /c/... paths the Classic
# updater puts in its download list. This wrapper rewrites them to C:/... before calling curl.
CURL_WRAPPER = r'''#!/usr/bin/env bash
args=(); next=0
for a in "$@"; do
  if [ $next = 1 ]; then
    sed -E 's#^output = "(/[^"]*)"#echo "output = \\"$(cygpath -m "\1")\\""#e' "$a" > "$a.win" && a="$a.win"; next=0
  elif [ "$a" = -K ]; then next=1; fi
  args+=("$a")
done
exec /mingw64/bin/curl "${args[@]}"
'''


def git_bash():
    for p in (Path(os.environ.get('ProgramFiles', r'C:\Program Files')) / 'Git' / 'bin' / 'bash.exe',
              Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'Git' / 'bin' / 'bash.exe'):
        if p.exists():
            return p
    raise SystemExit('Git Bash not found. Install Git for Windows, or run the Classic updater yourself.')


def update(root):
    updater = root / '.classic' / 'update.sh'
    if not updater.exists():
        raise SystemExit(f'No Classic updater at {updater}.')
    bash = git_bash()
    with tempfile.TemporaryDirectory(prefix='sumi-classic-') as tmp:
        wrapper = Path(tmp) / 'curl'
        wrapper.write_text(CURL_WRAPPER, encoding='utf-8', newline='\n')
        to_posix = lambda p: subprocess.run([str(bash), '-c', 'cygpath -u "$1"', '_', str(p)], capture_output=True, text=True).stdout.strip()
        script = f'chmod +x "{to_posix(wrapper)}"; PATH="{to_posix(tmp)}:$PATH" CLASSIC_FRONTEND_DIR="{to_posix(root)}" bash "{to_posix(updater)}"'
        result = subprocess.run([str(bash), '-c', script])
    if result.returncode != 0:
        raise SystemExit('The Classic updater failed; see its message above.')
    apply(root)


def main():
    args = sys.argv[1:]
    commands = ('apply', 'status', 'restore', 'ensure', 'watch', 'autostart', 'update')
    action = args.pop(0) if args and args[0] in commands else 'apply'
    state = None
    if action == 'autostart':
        state = args.pop(0) if args and args[0] in ('on', 'off') else None
        if state is None:
            raise SystemExit('Use "autostart on" or "autostart off".')
    root = Path(args[0]).expanduser().resolve() if args else DEFAULT_DIR
    if action not in ('watch', 'autostart') and not (root / 'index.html').exists():
        raise SystemExit(f'No frontend at {root}. Pass the folder you chose in View > Use Custom Frontend.')

    if action == 'status':
        print(json.dumps({'installed': is_installed(root), 'frontend': str(root),
                          'autostart': LAUNCHER.exists(), 'log': str(LOG)}))
    elif action == 'restore':
        restore(root)
    elif action == 'ensure':
        print('Sumi was missing; installed it again.' if ensure(root) else 'Sumi is already installed.')
    elif action == 'watch':
        watch(root)
    elif action == 'autostart':
        autostart(state, root)
    elif action == 'update':
        update(root)
    else:
        apply(root)


if __name__ == '__main__':
    main()
