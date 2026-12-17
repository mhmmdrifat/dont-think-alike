import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {prompts} from './catalog.js'

const binary=fileURLToPath(new URL('./.runs/relevance-judge',import.meta.url))
const english=question=>prompts.get(question)?.en??question

// Bound work on the host Mac. Never hold up a room indefinitely or log answers.
export function localJudge(enabled){
  if(!enabled||!existsSync(binary))return null
  let busy=false
  async function run(question,pairs,task){
    if(busy)throw Error('Judge busy')
    // Two control pairs catch reversed labels, shifts and an all-true response.
    const input=task==='relevance'
      ? [...pairs,['Name a fruit','motorcycle'],['Name a fruit','banana']]
      : [...pairs,['sepatu','tahu'],['HP','handphone']]
    busy=true
    try{
      return await new Promise((resolve,reject)=>{
        const proc=execFile(binary,[],{timeout:4200,maxBuffer:1024,killSignal:'SIGKILL'},(err,stdout)=>{
          if(err)return reject(Error('Local judge unavailable'))
          try{
            const result=JSON.parse(stdout)
            if(!Array.isArray(result)||result.length!==input.length||result.at(-2)!==false||result.at(-1)!==true){
              throw Error('Control answers failed')
            }
            resolve(result.slice(0,-2))
          }catch{reject(Error('Invalid output'))}
        })
        proc.stdin.on('error',()=>{})
        proc.stdin.end(JSON.stringify({task,question:english(question),pairs:input}))
      })
    }finally{busy=false}
  }
  const compare=(question,pairs)=>run(question,pairs,'duplicates')
  compare.relevance=(question,answers)=>run(question,answers.map(answer=>[english(question),answer]),'relevance')
  return compare
}
