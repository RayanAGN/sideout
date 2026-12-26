# runs only the allow3 step of tests/regression.py against a repo (argv[1]), to see it fail on the base and pass on the fix
import asyncio, json, sys, re, pathlib, importlib.util
repo = pathlib.Path(sys.argv[1]); src = pathlib.Path('/home/user/sideout-rest/tests/regression.py').read_text()
spec = importlib.util.spec_from_file_location('reg', '/home/user/sideout-rest/tests/regression.py'); reg = importlib.util.module_from_spec(spec); spec.loader.exec_module(reg)
reg.ROOT = repo
js = re.search(r"out\['allow3'\] = await pg.evaluate\(\"\"\"(.*?)\"\"\"\)", src, re.S).group(1)
if len(sys.argv) > 2: js = js.replace('generate(ev)', 'buildEvent(ev)')
async def main():
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        b, pg, errs = await reg.page_for(pw)
        try: r = await pg.evaluate(js)
        except Exception as e: r = {'threw': str(e)[:300]}
        print(json.dumps(r), errs[:3]); await b.close()
asyncio.run(main())
