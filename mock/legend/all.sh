#!/bin/bash
# every screenshot of the legend mock-ups (about 6 minutes)
cd "$(dirname "$0")" && export TZ=America/Toronto
node shots.js --legend 1,2,3
node shots.js --legend 1,2,3 --dark --only why
node shots.js --legend 1,2,3 --cats 6 --courts 12 --only why,grid,desk --tag 12terrains-6categories
node shots.js --legend 1,2,3 --cats 6 --courts 12 --only grid --zoom m --tag 12terrains-6categories-moyenne
node shots.js --legend 3 --only grid --tapcat 1 --tag touche-mixte
node shots.js --legend 1 --only grid --view list --tag liste
node shots.js --legend 1,2,3 --only whydesk --tick --tag avec-vos-choix
