/**
 * The "Hi" mark (SP4) as the sign for home (R21 D): on the Start page row of the reader's menu and on the shelf's
 * Start page tile. Drawn from an attribute, so that the row's text stays its name ("Start page").
 */
export function HiMark({ class: className }: { class?: string }) {
  return <span class={className ? `hi-mark hi-mark-small ${className}` : 'hi-mark hi-mark-small'} data-mark="Hi" aria-hidden="true" />;
}
