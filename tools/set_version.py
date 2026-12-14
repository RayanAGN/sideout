#!/usr/bin/env python3
"""Set the app version everywhere it lives.   python3 tools/set_version.py 18.41
Updates js/version.js (number and date), the meta tag of index.html and the ?v= of every script (so phones fetch the new files)."""
import datetime, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
def main():
    if len(sys.argv) != 2 or not re.fullmatch(r"\d+\.\d+(\.\d+)?", sys.argv[1]): sys.exit(__doc__)
    v, today = sys.argv[1], datetime.date.today().isoformat()
    f = ROOT / "js" / "version.js"; t, n = re.subn(r"APP_VERSION = '[^']+', APP_DATE = '[^']+'", f"APP_VERSION = '{v}', APP_DATE = '{today}'", f.read_text(encoding="utf-8")); assert n == 1; f.write_text(t, encoding="utf-8")
    f = ROOT / "index.html"; t = f.read_text(encoding="utf-8")
    t, n1 = re.subn(r'(<meta name="sideout-version" content=")[^"]+(")', rf"\g<1>{v}\g<2>", t); t, n2 = re.subn(r'(<script src="js/[a-z\-/]+\.js\?v=)[^"]+(")', rf"\g<1>{v}\g<2>", t)
    assert n1 == 1 and n2 == t.count("<script src=\"js/") and n2 >= 20, (n1, n2); f.write_text(t, encoding="utf-8"); print("version", v, "·", n2, "scripts")
if __name__ == "__main__": main()
