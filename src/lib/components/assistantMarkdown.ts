import { decodeHTMLStrict } from 'entities'
import { Lexer, walkTokens } from 'marked'

// Never render marked's HTML. Unknown tokens stay escaped text in Svelte.
export function assistantTokens(text: string) {
  try {
    const tokens = Lexer.lex(text)
    // Decode once, before webUrl validates destinations. Leave code and raw
    // HTML literal, and require a semicolon so query keys like &copy survive.
    walkTokens(tokens, (token) => {
      if (token.type === 'text') token.text = decodeHTMLStrict(token.text)
      if (token.type === 'link') token.href = decodeHTMLStrict(token.href)
    })
    return tokens
  } catch {
    return undefined
  }
}
