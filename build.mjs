import app from './worker/index.js'
import {mkdirSync,writeFileSync} from 'node:fs'
mkdirSync('public',{recursive:true})
const page=await app.fetch(new Request('https://localhost/'),{LLM_KEY:!!process.env.LLM_KEY})
writeFileSync('public/index.html',await page.text())
