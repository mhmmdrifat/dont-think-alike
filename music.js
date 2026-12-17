import {synthesize} from './sound.js'

const samples=synthesize('menu')
self.postMessage(samples,[samples.buffer])
