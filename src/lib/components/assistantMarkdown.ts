import { Lexer } from 'marked'

// Never render marked's HTML. Unknown tokens stay escaped text in Svelte.
export function assistantTokens(text: string) {
  try {
    return Lexer.lex(text)
  } catch {
    return undefined
  }
}
