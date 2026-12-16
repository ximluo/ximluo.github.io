/** A YouTube video's two addresses: its watch page, for a plain link, and a player that sets no cookies
    and starts at once, for the page to put in place of the poster when pressed. */
export function youtube(embed: string): { watch: string; player: string } {
  const id = new URL(embed).pathname.split("/").at(-1)
  if (!id) throw new Error(`No video id in ${embed}`)
  return {
    watch: `https://www.youtube.com/watch?v=${id}`,
    player: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`,
  }
}
