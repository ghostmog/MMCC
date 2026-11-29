#!/bin/bash
# Start the desktop app in development mode: Ctrl+R reloads it, Ctrl+Shift+R restarts it cold, and the web
# inspector is available but closed (see neutralino.dev.config.json). The status bar shows "Development" while
# it's on.
#  --load-dir-res  read the app's files from this folder straight away, instead of first looking for a packed
#                  resources.neu bundle (there isn't one), which logs an error on every start
#  vblank_mode     this system turns vsync off for everything (/etc/environment), so the graphics driver prints
#                  a notice each time the window starts drawing; the app doesn't need it off, so it's cleared for
#                  the app only (it then also draws its animations in step with the screen)
#
# Everything the app prints is also saved to dev.log in this folder (git-ignored), each start under a dated
# header. Started from a terminal, it still shows there too; started by a cold restart (Ctrl+Shift+R, which runs
# this script again), it only goes to the log. Once dev.log passes 1 MB it's moved to dev.log.1 and a new one begun.
cd "$(dirname "$0")" || exit 1
LOG=dev.log
if [ -f "$LOG" ] && [ "$(stat -c %s "$LOG")" -gt 1048576 ]; then mv -f "$LOG" "$LOG.1"; fi
printf '\n===== %s  ./dev.sh %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"
if [ -t 1 ]; then exec > >(tee -a "$LOG") 2>&1; else exec >> "$LOG" 2>&1; fi
unset vblank_mode
exec ./MMCC --load-dir-res --config-file=/neutralino.dev.config.json "$@"
