const { load, tournament } = require('/home/user/sideout-rest/tests/unit/load.js');
for (const f of ['js/tournament.js','js/views.js','js/organizer.js','js/justify.js','js/actions.js']) { try { const app = load(f); console.log(f, 'ok', typeof app.probeWith); } catch (e) { console.log(f, 'FAIL', String(e).slice(0,200)); } }
