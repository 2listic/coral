<script lang="ts">
  import type { Token, MarkedToken } from 'marked'
  import { assistantTokens } from './assistantMarkdown'
  import { webUrl } from '../execution/webUrl'
  import { openWebLink } from '../execution/openWebLink'

  let { text }: { text: string } = $props()
  const tokens = $derived(assistantTokens(text))
</script>

{#snippet content(items: Token[])}
  {#each items as item, i (i)}
    {@const token = item as MarkedToken}
    {#if token.type === 'paragraph'}
      <p>{@render content(token.tokens)}</p>
    {:else if token.type === 'strong'}
      <strong>{@render content(token.tokens)}</strong>
    {:else if token.type === 'em'}
      <em>{@render content(token.tokens)}</em>
    {:else if token.type === 'del'}
      <del>{@render content(token.tokens)}</del>
    {:else if token.type === 'heading'}
      <p><strong>{@render content(token.tokens)}</strong></p>
    {:else if token.type === 'blockquote'}
      <blockquote>{@render content(token.tokens)}</blockquote>
    {:else if token.type === 'codespan'}
      <code>{token.text}</code>
    {:else if token.type === 'code'}
      <pre><code>{token.text}</code></pre>
    {:else if token.type === 'br'}
      <br />
    {:else if token.type === 'hr'}
      <hr />
    {:else if token.type === 'list'}
      <svelte:element
        this={token.ordered ? 'ol' : 'ul'}
        start={typeof token.start === 'number' ? token.start : undefined}
      >
        {#each token.items as entry, j (j)}
          <li>{@render content(entry.tokens)}</li>
        {/each}
      </svelte:element>
    {:else if token.type === 'table'}
      <div class="table-wrap">
        <table>
          <thead
            ><tr>
              {#each token.header as cell, j (j)}
                <th scope="col">{@render content(cell.tokens)}</th>
              {/each}
            </tr></thead
          >
          <tbody>
            {#each token.rows as row, j (j)}
              <tr>
                {#each row as cell, k (k)}
                  <td>{@render content(cell.tokens)}</td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else if token.type === 'link'}
      {@const url = webUrl(token.href)}
      {#if url}
        <a
          href={url.href}
          title={url.href}
          target="_blank"
          rel="noopener noreferrer"
          onclick={(event) => openWebLink(event, url.href)}
          ><bdi>{@render content(token.tokens)}</bdi>
          <bdi class="origin" dir="ltr">({url.origin})</bdi></a
        >
      {:else}
        {@render content(token.tokens)}
      {/if}
    {:else if token.type === 'text' && token.tokens}
      {@render content(token.tokens)}
    {:else if token.type === 'escape' || token.type === 'text'}
      {token.text}
    {:else if token.type !== 'space' && token.type !== 'def'}
      {token.raw}
    {/if}
  {/each}
{/snippet}

{#if tokens}
  {@render content(tokens)}
{:else}
  <p>{text}</p>
{/if}

<style>
  p,
  pre,
  blockquote,
  ul,
  ol,
  .table-wrap {
    margin: 0.3rem 0;
  }
  ul,
  ol {
    padding-inline-start: 1.3rem;
  }
  blockquote {
    padding-inline-start: 0.5rem;
    border-inline-start: 2px solid currentColor;
  }
  pre,
  .table-wrap {
    overflow-x: auto;
  }
  pre {
    padding: 0.35rem;
    background: var(--primary-color);
  }
  table {
    border-collapse: collapse;
  }
  th,
  td {
    border: 1px solid var(--border-color);
    padding: 0.25rem 0.4rem;
    text-align: start;
    overflow-wrap: normal;
  }
  .origin {
    font-size: 0.9em;
    overflow-wrap: anywhere;
  }
  a {
    color: inherit;
    text-decoration: underline;
  }
</style>
