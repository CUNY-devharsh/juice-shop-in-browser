# Printed at the top of each new terminal. Keep it short.
case "$-" in *i*) ;; *) return 0 2>/dev/null || exit 0 ;; esac
[ -t 1 ] || return 0 2>/dev/null
[ -n "${_lab_banner_done:-}" ] && return 0 2>/dev/null
_lab_banner_done=1
printf '\n  OWASP Juice Shop, running on a small Linux inside this browser tab\n'
printf '  lab-info      what this machine is and how to reach the shop\n'
printf '  The shop listens on port 3000. Open it with the lab browser or from a Kali tab.\n'
printf '  This machine has no internet. Closing the tab erases every change.\n\n'
