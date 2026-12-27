#!/bin/sh
# all birds with a painted skin: relief_all.sh <folder with the flat models>
cd "$(dirname "$0")/../.."
for a in stork:.07:.45 macaw:.09:0 crane:.08:.3 flamingo:.09:.22 swallowkite:.08:.06 snowgoose:.08:.16 greyalbatross:.08:.17 albatross:.08:.1 eagle:.11:.1 amurfalcon:.08:.12 peregrine:.08:.12 quetzal:.1:-.2 goose:.09:.3 arctictern:.08:.06 tropicbird:.08:0 beeeater:.09:.06 starling:.09:.12 sootyshearwater:.08:.14 swift:.07:.08 shorttailshearwater:.08:.14 dunlin:.08:.32 redknot:.08:.32 godwit:.08:.32 pectoral:.08:.32 greatsnipe:.08:.32 wheatear:.09:.28 quelea:.09:.28 siberiancrane:.08:.3; do
  n=${a%%:*}; r=${a#*:}; f=$n; [ $n = stork ] && f=stork_meshy; echo "$f ${r%%:*} ${r#*:}"
done | xargs -P 2 -L 1 sh -c 'python3 tools/birds/relief.py '"$1"'/$0.gltf.json public/data/birds/$0.gltf.json $1 $2'
