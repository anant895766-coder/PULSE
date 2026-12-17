// Use a modern runtime without changing the user's global Node installation.
const {spawnSync}=require('child_process')
const native=Number(process.versions.node.split('.')[0])>=24
const file=process.argv[2]==='test'?'test.mjs':'local.mjs'
const cmd=native?process.execPath:'npx'
if(!native)console.log('Using Node 24 through npx. First launch needs npm registry access.')
const run=spawnSync(cmd,[...(native?[]:['--yes','node@24']),file,...process.argv.slice(3)],{stdio:'inherit',cwd:__dirname})
if(run.error||run.status!==0){
 if(!native)console.error('Could not run Pulse. Install Node 24 and run npm start again.')
 process.exit(run.status||1)
}
