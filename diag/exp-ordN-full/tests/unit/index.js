/* `node --test tests/unit/` runs every unit test. Node 20 (the automatic check on GitHub) looks for the *.test.js files of the folder
   by itself; Node 22 and later load this file instead, which runs the same files. One file alone: node --test tests/unit/<file>.test.js */
'use strict';
const fs = require('fs'),
  path = require('path');
for (const f of fs.readdirSync(__dirname).sort()) if (f.endsWith('.test.js')) require(path.join(__dirname, f));
