import {prompts} from './catalog.js'
import {checkGuess} from './round.js'

export function checkEntry(question,text,hasJudge=false){
  return checkGuess(prompts.get(question),text,hasJudge)
}
