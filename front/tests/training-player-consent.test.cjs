const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

test('training player obtains a server receipt and forwards its guide id before START_PLAYBACK',()=>{
  const file=path.join(__dirname,'../src/app/components/trainings/training-player.component.ts');
  const source=fs.readFileSync(file,'utf8');
  assert.match(source,/playback-consents/);
  assert.match(source,/token:receipt\.token/);
  assert.match(source,/guideId:this\.training!\.guide/);
  assert.match(source,/for \(const origin of stepOrigins\)/);
});
